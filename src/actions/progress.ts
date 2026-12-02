"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { adminDb, FieldValue } from "@/lib/firebase-admin";
import { db } from "@/lib/db";
import { calculateLevel } from "@/lib/xp";
import { checkRateLimit, RATE_LIMIT_CONFIGS } from "@/lib/ratelimit";

const resetSchema = z.object({
  confirm: z.literal("RESET"),
});

/** Deletes every document in `collection` owned by `userId`, optionally filtered, in 400-op chunks. */
async function deleteUserDocs(
  collection: string,
  userId: string,
  keep?: (data: FirebaseFirestore.DocumentData) => boolean
): Promise<number> {
  const snap = await adminDb.collection(collection).where("userId", "==", userId).get();
  const docs = keep ? snap.docs.filter((d) => !keep(d.data())) : snap.docs;
  for (let i = 0; i < docs.length; i += 400) {
    const batch = adminDb.batch();
    for (const d of docs.slice(i, i + 400)) batch.delete(d.ref);
    await batch.commit();
  }
  return docs.length;
}

/**
 * Resets the signed-in user's SDE roadmap (Phase 1 & Phase 2) so they can start again.
 *
 * Cleared: problem statuses, submissions, daily missions, and the problem/daily-bonus
 * XP transactions, plus phase counters and the points they contributed to the score.
 * Kept: streak & shields, badges (and their points), squads, duels, handles, avatar.
 */
export async function resetPhaseProgress(input: { confirm: string }) {
  const parsed = resetSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Type RESET to confirm." };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Authentication required." };
  }

  const rateLimitRes = await checkRateLimit(RATE_LIMIT_CONFIGS.VERIFY_SUBMISSION, `reset_${user.id}`);
  if (!rateLimitRes.success) {
    return { success: false, error: "Too many requests. Please wait a moment and try again." };
  }

  try {
    await Promise.all([
      deleteUserDocs("user_problem_statuses", user.id),
      deleteUserDocs("submissions", user.id),
      deleteUserDocs("daily_challenges", user.id),
      // Only roadmap-derived XP: problem solves and daily-mission bonuses. Badge/duel XP is kept.
      deleteUserDocs(
        "xp_transactions",
        user.id,
        (tx) => !(tx.reason === "PROBLEM_SOLVE" || String(tx.reason || "").startsWith("DAILY_COMPLETION_BONUS"))
      ),
    ]);

    // Phase scores hold exactly the problem + daily-bonus points, so subtract them from the total.
    const userRef = adminDb.collection("users").doc(user.id);
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(userRef);
      const data = (snap.data() || {}) as any;
      const currentScore = data.score ?? data.xp ?? 0;
      const roadmapPoints = (data.phase1Score || 0) + (data.phase2Score || 0);
      const newScore = Math.max(0, currentScore - roadmapPoints);

      tx.update(userRef, {
        score: newScore,
        xp: newScore,
        level: calculateLevel(newScore),
        totalSolved: 0,
        phase1Solved: 0,
        phase2Solved: 0,
        phase1Score: 0,
        phase2Score: 0,
        // Clear the personal calendar: the Daily 3 page shows a Start button until the
        // user starts again. Squad calendars are shared and untouched.
        phase1StartDate: FieldValue.delete(),
        updatedAt: new Date(),
      });
    });
  } catch (err) {
    console.error("[RESET_PHASE_PROGRESS_ERROR]", err);
    return { success: false, error: "Could not reset progress. Please try again." };
  }

  for (const path of ["/profile", "/dashboard", "/problems", "/leaderboard", "/groups"]) {
    revalidatePath(path);
  }

  return { success: true, message: "Roadmap reset. Press Start on the Daily 3 page when you're ready." };
}

/**
 * Starts the signed-in solo user's 64-day roadmap: Phase 1 Day 1 = today (UTC).
 * Squad members follow their squad's calendar, so this is only for solo users.
 */
export async function startRoadmap() {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Authentication required." };
  }

  const membership = await db.groupMember.findFirst({ where: { userId: user.id } });
  if (membership) {
    return { success: false, error: "You're in a squad, so your phases follow the squad's start date." };
  }

  if (user.phase1StartDate) {
    return { success: true, message: "Your roadmap is already running." };
  }

  try {
    await adminDb.collection("users").doc(user.id).update({
      phase1StartDate: new Date().toISOString().slice(0, 10),
      updatedAt: new Date(),
    });
  } catch (err) {
    console.error("[START_ROADMAP_ERROR]", err);
    return { success: false, error: "Could not start your roadmap. Please try again." };
  }

  for (const path of ["/dashboard", "/profile", "/problems"]) {
    revalidatePath(path);
  }
  return { success: true, message: "Phase 1 has begun. Here are today's three!" };
}
