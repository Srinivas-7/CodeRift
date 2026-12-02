import "server-only";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { initializeApp, getApps, getApp, cert, applicationDefault, App } from "firebase-admin/app";
import { getFirestore, Firestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { getAuth, Auth } from "firebase-admin/auth";

let _adminApp: App | null = null;
let _adminDb: Firestore | null = null;
let _adminAuth: Auth | null = null;

/**
 * Normalizes env values pasted into hosting dashboards (e.g. Vercel):
 * trims whitespace/newlines and strips one layer of wrapping quotes.
 */
function cleanEnv(value: string | undefined): string | undefined {
  if (!value) return undefined;
  let v = value.trim();
  if (v.length >= 2 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) {
    v = v.slice(1, -1).trim();
  }
  return v || undefined;
}

// ---------------------------------------------------------------------------
// Keyless auth: Vercel OIDC -> Google Cloud Workload Identity Federation
// Used when service-account key creation is blocked by org policy.
// Env:
//   GCP_WORKLOAD_IDENTITY_PROVIDER = projects/<NUMBER>/locations/global/workloadIdentityPools/<POOL>/providers/<PROVIDER>
//   GCP_SERVICE_ACCOUNT_EMAIL      = <name>@<project>.iam.gserviceaccount.com
// ---------------------------------------------------------------------------
const WIF_DIR = path.join(os.tmpdir(), "coderift-gcp");
const OIDC_TOKEN_FILE = path.join(WIF_DIR, "vercel-oidc-token");
const WIF_CONFIG_FILE = path.join(WIF_DIR, "external-account.json");
let _lastOidcToken: string | null = null;

function hasWorkloadIdentityConfig(): boolean {
  return Boolean(
    cleanEnv(process.env.GCP_WORKLOAD_IDENTITY_PROVIDER) && cleanEnv(process.env.GCP_SERVICE_ACCOUNT_EMAIL)
  );
}

/** Reads the current request's Vercel OIDC token (header in functions, env var in builds/dev). */
function readVercelOidcToken(): string | undefined {
  try {
    const ctx = (globalThis as any)[Symbol.for("@vercel/request-context")]?.get?.();
    const fromHeader = ctx?.headers?.["x-vercel-oidc-token"];
    if (typeof fromHeader === "string" && fromHeader) return fromHeader;
  } catch {
    // no request context available
  }
  return cleanEnv(process.env.VERCEL_OIDC_TOKEN);
}

/**
 * Keeps the OIDC token file fresh. Google's auth library re-reads this file
 * whenever its cached access token expires, so it must hold a current token.
 */
function refreshOidcTokenFile(): void {
  if (!hasWorkloadIdentityConfig()) return;
  const token = readVercelOidcToken();
  if (!token || token === _lastOidcToken) return;
  fs.mkdirSync(WIF_DIR, { recursive: true });
  fs.writeFileSync(OIDC_TOKEN_FILE, token, { mode: 0o600 });
  _lastOidcToken = token;
}

function setupWorkloadIdentityCredentials(): void {
  const provider = cleanEnv(process.env.GCP_WORKLOAD_IDENTITY_PROVIDER)!.replace(/^\/\/iam\.googleapis\.com\//, "");
  const serviceAccount = cleanEnv(process.env.GCP_SERVICE_ACCOUNT_EMAIL)!;

  refreshOidcTokenFile();
  if (!_lastOidcToken) {
    throw new Error(
      "FATAL: Workload Identity is configured but no Vercel OIDC token is available. Enable 'Secure Backend Access with OIDC Federation' in Vercel project settings."
    );
  }

  const config = {
    type: "external_account",
    audience: `//iam.googleapis.com/${provider}`,
    subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
    token_url: "https://sts.googleapis.com/v1/token",
    service_account_impersonation_url: `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${serviceAccount}:generateAccessToken`,
    credential_source: { file: OIDC_TOKEN_FILE },
  };
  fs.writeFileSync(WIF_CONFIG_FILE, JSON.stringify(config), { mode: 0o600 });
  // Picked up by both firebase-admin (Auth) and @google-cloud/firestore via ADC.
  process.env.GOOGLE_APPLICATION_CREDENTIALS = WIF_CONFIG_FILE;
}

export function hasAdminCredentials(): boolean {
  if (process.env.FIRESTORE_EMULATOR_HOST) return true;
  if (hasWorkloadIdentityConfig()) return true;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const rawKey = process.env.FIREBASE_PRIVATE_KEY;
  return Boolean(clientEmail && rawKey);
}

let _hasWarnedMissingCreds = false;
export function warnMissingCredentialsOnce() {
  if (!_hasWarnedMissingCreds && process.env.NODE_ENV !== "production") {
    _hasWarnedMissingCreds = true;
    console.warn(
      "\n⚠️  [Firebase Admin Notice]\n" +
      "FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY are missing from .env.local.\n" +
      "Database operations will return safe fallback data to prevent server crashes.\n" +
      "To connect with your live Firebase database, add your service account credentials to .env.local.\n"
    );
  }
}

export function getAdminApp(): App {
  if (_adminApp) return _adminApp;
  if (getApps().length > 0) {
    _adminApp = getApp();
    return _adminApp;
  }

  const isProduction = process.env.NODE_ENV === "production";
  const projectId = cleanEnv(process.env.FIREBASE_PROJECT_ID) || cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
  const clientEmail = cleanEnv(process.env.FIREBASE_CLIENT_EMAIL);
  const rawKey = cleanEnv(process.env.FIREBASE_PRIVATE_KEY);
  const privateKey = rawKey ? rawKey.replace(/\n/g, "\n") : undefined;
  const hasKey = Boolean(clientEmail && privateKey);
  const useWorkloadIdentity = !hasKey && hasWorkloadIdentityConfig();

  // Strict check in production: either a service-account key or Workload Identity MUST be configured
  if (isProduction && (!projectId || (!hasKey && !useWorkloadIdentity))) {
    throw new Error(
      "FATAL: Missing Firebase Admin credentials in production. Set FIREBASE_PROJECT_ID plus either " +
      "(FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY) or (GCP_WORKLOAD_IDENTITY_PROVIDER + GCP_SERVICE_ACCOUNT_EMAIL)."
    );
  }

  // Service-account key (Production or Dev)
  if (projectId && hasKey) {
    _adminApp = initializeApp({
      credential: cert({ projectId, clientEmail: clientEmail!, privateKey: privateKey! }),
      projectId,
    });
    return _adminApp;
  }

  // Keyless: Vercel OIDC -> Workload Identity Federation
  if (projectId && useWorkloadIdentity) {
    setupWorkloadIdentityCredentials();
    _adminApp = initializeApp({ credential: applicationDefault(), projectId });
    return _adminApp;
  }

  // Development/Build fallback: Initialize with project ID if available
  if (projectId) {
    _adminApp = initializeApp({ projectId });
    return _adminApp;
  }

  throw new Error(
    "Firebase Admin SDK initialization failed: No FIREBASE_PROJECT_ID or service account credentials provided."
  );
}

export function getAdminDb(): Firestore {
  if (!_adminDb) {
    _adminDb = getFirestore(getAdminApp());
  }
  return _adminDb;
}

export function getAdminAuth(): Auth {
  if (!_adminAuth) {
    _adminAuth = getAuth(getAdminApp());
  }
  return _adminAuth;
}

// Proxied exports for lazy initialization on first access (prevents build-time crashes)
export const adminDb: Firestore = new Proxy({} as Firestore, {
  get(_target, prop) {
    refreshOidcTokenFile();
    const db = getAdminDb();
    const value = (db as any)[prop];
    return typeof value === "function" ? value.bind(db) : value;
  },
});

export const adminAuth: Auth = new Proxy({} as Auth, {
  get(_target, prop) {
    refreshOidcTokenFile();
    const auth = getAdminAuth();
    const value = (auth as any)[prop];
    return typeof value === "function" ? value.bind(auth) : value;
  },
});

export { FieldValue, Timestamp };
