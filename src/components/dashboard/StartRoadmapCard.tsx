"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Play, X } from "lucide-react";
import { startRoadmap } from "@/actions/progress";

interface StartRoadmapCardProps {
  phase1EndDate?: string;
  phase2EndDate?: string;
}

export function StartRoadmapCard({ phase1EndDate, phase2EndDate }: StartRoadmapCardProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  // Close the dialog with Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !starting) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, starting]);

  const handleStart = async () => {
    setStarting(true);
    setError("");
    const res = await startRoadmap();
    if (res.success) {
      setOpen(false);
      router.refresh();
    } else {
      setError(res.error || "Could not start. Please try again.");
    }
    setStarting(false);
  };

  return (
    <>
      <div
        className="editorial-card"
        style={{
          padding: "2.5rem 2rem",
          textAlign: "center",
          border: "2.5px solid var(--border-neo-strong)",
          boxShadow: "6px 6px 0px var(--accent-purple)",
        }}
      >
        <div className="pixel-kicker" style={{ marginBottom: "0.6rem" }}>
          // PRESS START TO PLAY
        </div>
        <h3
          className="font-pixel"
          style={{ fontSize: "clamp(1.6rem, 4vw, 2.2rem)", textTransform: "uppercase", color: "var(--text-primary)", marginBottom: "0.6rem" }}
        >
          READY FOR PHASE 1?
        </h3>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.92rem", maxWidth: "520px", margin: "0 auto 1.75rem", lineHeight: 1.5 }}>
          Your 64-day roadmap begins the moment you start: 3 problems a day, Phase 1 (problems 1–96) then Phase 2 (97–191).
        </p>
        <button
          type="button"
          onClick={() => { setError(""); setOpen(true); }}
          className="btn-editorial-primary"
          style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", padding: "0.85rem 2.2rem", fontSize: "1rem", fontWeight: 800 }}
        >
          <Play size={18} /> START DAILY 3
        </button>
      </div>

      {open && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="start-roadmap-title"
          onClick={() => !starting && setOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(5, 6, 12, 0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "460px",
              background: "var(--bg-surface)",
              border: "2.5px solid var(--border-neo-strong)",
              borderRadius: "8px",
              boxShadow: "6px 6px 0px var(--accent-purple)",
              padding: "1.75rem 1.5rem 1.5rem",
          ["--ticket-shadow-x" as any]: "7px",
              position: "relative",
            }}
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={starting}
              aria-label="Close"
              style={{
                position: "absolute",
                top: "0.75rem",
                right: "0.75rem",
                background: "transparent",
                border: "none",
                color: "var(--text-muted)",
                cursor: "pointer",
              }}
            >
              <X size={18} />
            </button>

            <div className="pixel-kicker" style={{ marginBottom: "0.4rem" }}>
              // CONFIRM START
            </div>
            <h3
              id="start-roadmap-title"
              className="font-grotesk"
              style={{ fontSize: "1.3rem", fontWeight: 900, textTransform: "uppercase", color: "var(--text-primary)", marginBottom: "0.75rem" }}
            >
              Are you sure you want to start?
            </h3>
            <ul style={{ color: "var(--text-secondary)", fontSize: "0.88rem", lineHeight: 1.55, paddingLeft: "1.1rem", margin: "0 0 1.25rem" }}>
              <li>Phase 1 Day 1 starts <strong style={{ color: "var(--text-primary)" }}>today</strong>.</li>
              <li>A new set of 3 problems unlocks every day at 00:00 UTC (5:30 AM IST).</li>
              {phase1EndDate && phase2EndDate && (
                <li>
                  Phase 1 ends {phase1EndDate}; Phase 2 ends {phase2EndDate}.
                </li>
              )}
              <li>The calendar keeps running even on days you skip.</li>
            </ul>

            {error && (
              <div style={{ color: "var(--accent-vermillion)", fontFamily: "var(--font-mono)", fontSize: "0.8rem", fontWeight: 800, marginBottom: "0.9rem" }}>
                ⚠️ {error}
              </div>
            )}

            <div style={{ display: "flex", gap: "0.6rem", justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={starting}
                className="btn-editorial-outline"
                style={{ padding: "0.6rem 1.2rem", fontSize: "0.85rem" }}
              >
                Not yet
              </button>
              <button
                type="button"
                onClick={handleStart}
                disabled={starting}
                className="btn-editorial-primary"
                style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", padding: "0.6rem 1.4rem", fontSize: "0.85rem", fontWeight: 800 }}
              >
                <Play size={15} /> {starting ? "STARTING..." : "YES, START"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
