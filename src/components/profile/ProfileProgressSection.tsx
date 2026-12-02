"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { resetPhaseProgress } from "@/actions/progress";
import { getProblemScore } from "@/lib/scoring";
import { getLevelInfo } from "@/lib/xp";
import {
  Trophy,
  Award,
  Zap,
  CheckCircle2,
  Calendar,
  Swords,
  Search,
  Filter,
  ArrowUpRight,
  TrendingUp,
  Layers,
  ChevronRight,
  Sparkles,
  BookOpen,
  RotateCcw,
} from "lucide-react";

export interface AchievedPointItem {
  id: string;
  type: "PROBLEM" | "DAILY_BONUS" | "DUEL" | "ACHIEVEMENT" | "XP_LOG";
  title: string;
  subtitle: string;
  points: number;
  difficulty?: "Easy" | "Medium" | "Hard";
  topic?: string;
  category?: string;
  problemId?: number;
  date: Date;
  icon?: string;
  tagLabel?: string;
}

interface ProfileProgressSectionProps {
  user: any;
  userAchievements: any[];
  groupMemberships: any[];
  xpTransactions: any[];
  userProblemStatuses: any[];
  allProblems: any[];
  completedDailies: any[];
  wonDuels: any[];
}

const LEDGER_PAGE = 8;
const TOPICS_PREVIEW = 6;

export function ProfileProgressSection({
  user,
  userAchievements = [],
  groupMemberships = [],
  xpTransactions = [],
  userProblemStatuses = [],
  allProblems = [],
  completedDailies = [],
  wonDuels = [],
}: ProfileProgressSectionProps) {
  const [filterType, setFilterType] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [showAllTopics, setShowAllTopics] = useState(false);
  const [ledgerLimit, setLedgerLimit] = useState(LEDGER_PAGE);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetText, setResetText] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetMsg, setResetMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();

  const levelInfo = getLevelInfo(user.score ?? user.xp ?? 0);

  // Map problems by id for fast lookup
  const problemsMap = useMemo(() => {
    const map = new Map<number, any>();
    for (const p of allProblems) {
      map.set(p.id, p);
    }
    return map;
  }, [allProblems]);

  // Solved statuses set
  const solvedStatuses = useMemo(() => {
    return userProblemStatuses.filter(
      (s) => s.status === "SOLVED" || s.status === "OPTIMAL"
    );
  }, [userProblemStatuses]);

  // Calculate difficulty points & counts
  const difficultyStats = useMemo(() => {
    let easyCount = 0;
    let easyPoints = 0;
    let mediumCount = 0;
    let mediumPoints = 0;
    let hardCount = 0;
    let hardPoints = 0;

    let totalEasy = 0;
    let totalMedium = 0;
    let totalHard = 0;

    for (const p of allProblems) {
      if (p.difficulty === "Easy") totalEasy++;
      else if (p.difficulty === "Medium") totalMedium++;
      else if (p.difficulty === "Hard") totalHard++;
    }

    for (const s of solvedStatuses) {
      const p = problemsMap.get(s.problemId);
      if (!p) continue;
      if (p.difficulty === "Easy") {
        easyCount++;
        easyPoints += 10;
      } else if (p.difficulty === "Medium") {
        mediumCount++;
        mediumPoints += 20;
      } else if (p.difficulty === "Hard") {
        hardCount++;
        hardPoints += 30;
      }
    }

    return {
      easy: { count: easyCount, total: totalEasy || 44, points: easyPoints },
      medium: { count: mediumCount, total: totalMedium || 119, points: mediumPoints },
      hard: { count: hardCount, total: totalHard || 28, points: hardPoints },
      totalProblemPoints: easyPoints + mediumPoints + hardPoints,
    };
  }, [solvedStatuses, allProblems, problemsMap]);

  // Calculate Topic Breakdown
  const topicStats = useMemo(() => {
    const map = new Map<
      string,
      { topic: string; solved: number; total: number; points: number; maxPoints: number }
    >();

    for (const p of allProblems) {
      const topic = p.topic || p.category || "General";
      if (!map.has(topic)) {
        map.set(topic, { topic, solved: 0, total: 0, points: 0, maxPoints: 0 });
      }
      const entry = map.get(topic)!;
      entry.total++;
      entry.maxPoints += getProblemScore(p.difficulty);
    }

    for (const s of solvedStatuses) {
      const p = problemsMap.get(s.problemId);
      if (!p) continue;
      const topic = p.topic || p.category || "General";
      if (map.has(topic)) {
        const entry = map.get(topic)!;
        entry.solved++;
        entry.points += getProblemScore(p.difficulty);
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      // Sort by points earned descending, then total problems
      if (b.points !== a.points) return b.points - a.points;
      return b.total - a.total;
    });
  }, [allProblems, solvedStatuses, problemsMap]);

  // Calculate Bonus points
  const dailyBonusPoints = completedDailies.length * 20;
  const duelBonusPoints = wonDuels.reduce((acc, d) => acc + (d.xpStake || 150), 0);
  const achievementBonusPoints = userAchievements.reduce(
    (acc, ua) => acc + (ua.achievement?.xpReward || 0),
    0
  );

  // Total points achieved aggregate
  const totalVerifiedPoints =
    difficultyStats.totalProblemPoints +
    dailyBonusPoints +
    duelBonusPoints +
    achievementBonusPoints;

  const displayTotalScore = user.score ?? user.xp ?? totalVerifiedPoints;

  // Build unified itemized points ledger
  const allAchievedPoints = useMemo(() => {
    const items: AchievedPointItem[] = [];

    // 1. Problem Solves
    for (const s of solvedStatuses) {
      const p = problemsMap.get(s.problemId);
      if (!p) continue;
      const pts = getProblemScore(p.difficulty);
      const dateVal = s.firstSolvedAt || s.lastAttemptedAt || s.createdAt || new Date();

      items.push({
        id: `prob_${s.id || s.problemId}`,
        type: "PROBLEM",
        title: p.title,
        subtitle: `${p.topic || p.category || "SDE Sheet"} • #${p.orderInSheet || p.id}`,
        points: pts,
        difficulty: p.difficulty,
        topic: p.topic || p.category,
        category: p.category,
        problemId: p.id,
        date: new Date(dateVal),
        tagLabel: `${p.difficulty} Problem Solved`,
      });
    }

    // 2. Daily Mission Bonuses
    for (const d of completedDailies) {
      const dateVal = d.completedAt || d.createdAt || new Date();
      items.push({
        id: `daily_${d.id || d.date}`,
        type: "DAILY_BONUS",
        title: "Daily 3 Mission Cleared",
        subtitle: `Batch Date: ${d.date}${d.groupId ? " • Squad Arena Challenge" : " • Solo Challenge"}`,
        points: 20,
        date: new Date(dateVal),
        icon: "🎉",
        tagLabel: "Daily Batch Bonus",
      });
    }

    // 3. Won Duels
    for (const w of wonDuels) {
      const dateVal = w.completedAt || w.createdAt || new Date();
      const duelXp = w.xpStake || 150;
      items.push({
        id: `duel_${w.id}`,
        type: "DUEL",
        title: "1v1 Arena Duel Victory",
        subtitle: "Conquered 1v1 Challenge Stake",
        points: duelXp,
        date: new Date(dateVal),
        icon: "⚔️",
        tagLabel: "Duel Victory Stake",
      });
    }

    // 4. Achievement Badges
    for (const ua of userAchievements) {
      const dateVal = ua.unlockedAt || ua.createdAt || new Date();
      const ach = ua.achievement;
      if (ach && (ach.xpReward || 0) > 0) {
        items.push({
          id: `ach_${ua.id || ua.achievementId}`,
          type: "ACHIEVEMENT",
          title: `${ach.name} Badge Claimed`,
          subtitle: ach.description || "Achievement Milestone Unlocked",
          points: ach.xpReward,
          date: new Date(dateVal),
          icon: ach.icon || "🏆",
          tagLabel: `${ach.tier || "Milestone"} Badge`,
        });
      }
    }

    // 5. XP Transactions fallback (include any non-duplicate transaction)
    const existingKeys = new Set(items.map((i) => `${i.type}_${i.points}_${i.date.getTime()}`));
    for (const tx of xpTransactions) {
      const dateVal = tx.createdAt || new Date();
      const key = `XP_LOG_${tx.amount}_${new Date(dateVal).getTime()}`;
      if (!existingKeys.has(key) && tx.amount > 0 && tx.reason !== "PROBLEM_SOLVE") {
        items.push({
          id: `tx_${tx.id}`,
          type: "XP_LOG",
          title: `Arena Bonus: ${tx.reason || "Reward"}`,
          subtitle: `Recorded Transaction #${tx.id.slice(0, 8)}`,
          points: tx.amount,
          date: new Date(dateVal),
          icon: "⚡",
          tagLabel: tx.reason || "Arena Reward",
        });
      }
    }

    return items;
  }, [solvedStatuses, problemsMap, completedDailies, wonDuels, userAchievements, xpTransactions]);

  // Filter & Search & Sort
  const filteredItems = useMemo(() => {
    let list = [...allAchievedPoints];

    // Filter by type
    if (filterType === "PROBLEMS") {
      list = list.filter((i) => i.type === "PROBLEM");
    } else if (filterType === "DAILY") {
      list = list.filter((i) => i.type === "DAILY_BONUS");
    } else if (filterType === "DUELS_BADGES") {
      list = list.filter((i) => i.type === "DUEL" || i.type === "ACHIEVEMENT");
    }

    // Filter by selected topic chip
    if (selectedTopic) {
      list = list.filter((i) => i.topic === selectedTopic || i.category === selectedTopic);
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.subtitle.toLowerCase().includes(q) ||
          (i.topic && i.topic.toLowerCase().includes(q)) ||
          (i.tagLabel && i.tagLabel.toLowerCase().includes(q))
      );
    }

    // Newest first
    list.sort((a, b) => b.date.getTime() - a.date.getTime());

    return list;
  }, [allAchievedPoints, filterType, selectedTopic, searchQuery]);


  // Phase scores
  const phase1Solved = user.phase1Solved || 0;
  const phase2Solved = user.phase2Solved || 0;
  const phase1Score = user.phase1Score || 0;
  const phase2Score = user.phase2Score || 0;
  const hasRoadmapProgress = phase1Solved + phase2Solved + phase1Score + phase2Score > 0 || solvedStatuses.length > 0;

  const visibleTopics = showAllTopics ? topicStats : topicStats.slice(0, TOPICS_PREVIEW);
  const visibleItems = filteredItems.slice(0, ledgerLimit);

  const handleReset = async () => {
    setResetting(true);
    setResetMsg(null);
    const res = await resetPhaseProgress({ confirm: resetText.trim() });
    setResetting(false);
    if (res.success) {
      setResetMsg({ ok: true, text: res.message || "Progress reset." });
      setResetOpen(false);
      setResetText("");
      router.refresh();
    } else {
      setResetMsg({ ok: false, text: res.error || "Could not reset progress." });
    }
  };

  const phaseRows = [
    { label: "Phase 1", range: "1–96", solved: phase1Solved, total: 96, pts: phase1Score, color: "var(--accent-cobalt)" },
    { label: "Phase 2", range: "97–191", solved: phase2Solved, total: 95, pts: phase2Score, color: "var(--accent-acid)" },
  ];
  const diffRows = [
    { label: "Easy", stat: difficultyStats.easy, color: "var(--accent-acid)" },
    { label: "Medium", stat: difficultyStats.medium, color: "var(--accent-amber)" },
    { label: "Hard", stat: difficultyStats.hard, color: "var(--accent-vermillion)" },
  ];

  const chipStyle = (active: boolean, activeBg: string, activeColor = "#FFF") => ({
    padding: "0.35rem 0.8rem",
    fontSize: "0.72rem",
    background: active ? activeBg : "transparent",
    color: active ? activeColor : "var(--text-primary)",
    borderColor: active ? activeBg : "var(--border-editorial)",
  });

  const resetReady = !resetting && resetText.trim() === "RESET";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
      {/* 1. ROADMAP PROGRESS: phases + difficulty in one card, with reset */}
      <div className="editorial-card" style={{ padding: "1.75rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1.25rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Layers size={18} color="var(--accent-cobalt)" />
            <h3 className="font-grotesk" style={{ fontSize: "1.1rem", textTransform: "uppercase", color: "var(--text-primary)" }}>
              ROADMAP PROGRESS
            </h3>
          </div>
          {!resetOpen && (
            <button
              type="button"
              onClick={() => { setResetOpen(true); setResetMsg(null); }}
              className="btn-editorial-outline"
              title="Clear Phase 1 & 2 progress and restart the 64-day roadmap from today"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.4rem",
                padding: "0.4rem 0.85rem",
                fontSize: "0.75rem",
                color: "var(--accent-vermillion)",
                borderColor: "var(--accent-vermillion)",
                cursor: "pointer",
              }}
            >
              <RotateCcw size={13} /> Reset Phases
            </button>
          )}
        </div>

        {resetOpen && (
          <div
            style={{
              border: "2px solid var(--accent-vermillion)",
              background: "rgba(255, 71, 87, 0.08)",
              borderRadius: "6px",
              padding: "1rem 1.1rem",
              marginBottom: "1.25rem",
              display: "flex",
              flexDirection: "column",
              gap: "0.7rem",
            }}
          >
            <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.78rem", color: "var(--text-primary)", fontWeight: 800, textTransform: "uppercase" }}>
              Start the roadmap again?
            </div>
            <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)", lineHeight: 1.45 }}>
              {hasRoadmapProgress
                ? `This clears all solved problems, daily missions and phase points (${(phase1Score + phase2Score).toLocaleString()} PTS will be removed from your score). You can start Phase 1 again from the Daily 3 page.`
                : "This clears your 64-day roadmap calendar. You can start Phase 1 again from the Daily 3 page."}{" "}
              Your streak, shields, badges and squads stay. This can&apos;t be undone.
            </div>
            <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
              <input
                type="text"
                value={resetText}
                onChange={(e) => setResetText(e.target.value)}
                placeholder="Type RESET to confirm"
                aria-label="Type RESET to confirm"
                style={{
                  flex: "1 1 180px",
                  padding: "0.55rem 0.8rem",
                  background: "var(--bg-paper)",
                  border: "2px solid var(--border-neo-strong)",
                  borderRadius: "6px",
                  color: "var(--text-primary)",
                  fontFamily: "var(--font-mono)",
                  fontSize: "0.85rem",
                  outline: "none",
                }}
              />
              <button
                type="button"
                onClick={handleReset}
                disabled={!resetReady}
                className="btn-editorial-primary"
                style={{
                  padding: "0.55rem 1.1rem",
                  fontSize: "0.8rem",
                  background: "var(--accent-vermillion)",
                  opacity: resetReady ? 1 : 0.5,
                  cursor: resetReady ? "pointer" : "not-allowed",
                }}
              >
                {resetting ? "RESETTING..." : "RESET"}
              </button>
              <button
                type="button"
                onClick={() => { setResetOpen(false); setResetText(""); setResetMsg(null); }}
                className="btn-editorial-outline"
                style={{ padding: "0.55rem 1rem", fontSize: "0.8rem" }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {resetMsg && (
          <div
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "0.8rem",
              fontWeight: 800,
              marginBottom: "1rem",
              color: resetMsg.ok ? "var(--accent-acid)" : "var(--accent-vermillion)",
            }}
          >
            {resetMsg.ok ? "✓" : "⚠️"} {resetMsg.text}
          </div>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
            gap: "1.5rem 2rem",
          }}
        >
          {/* Phases */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {phaseRows.map((ph) => {
              const pct = Math.min(100, Math.round((ph.solved / ph.total) * 100));
              return (
                <div key={ph.label}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.35rem", gap: "0.5rem" }}>
                    <span style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "0.9rem" }}>
                      {ph.label} <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.7rem", color: "var(--text-muted)" }}>#{ph.range}</span>
                    </span>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.78rem", color: ph.color, fontWeight: 700, whiteSpace: "nowrap" }}>
                      {ph.solved}/{ph.total} · {ph.pts} PTS
                    </span>
                  </div>
                  <div className="progress-bar-bg" style={{ height: "6px", borderRadius: "3px", overflow: "hidden" }}>
                    <div style={{ height: "100%", background: ph.color, width: `${pct}%`, transition: "width 0.3s ease" }} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Difficulty */}
          <div style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
            {diffRows.map((d) => (
              <div key={d.label}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.3rem" }}>
                  <span className={`badge-diff-${d.label.toLowerCase()}`}>{d.label.toUpperCase()}</span>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.75rem", color: d.color, fontWeight: 700 }}>
                    {d.stat.count}/{d.stat.total} · {d.stat.points} PTS
                  </span>
                </div>
                <div className="progress-bar-bg" style={{ height: "4px" }}>
                  <div
                    style={{
                      height: "100%",
                      background: d.color,
                      width: `${Math.min(100, Math.round((d.stat.count / d.stat.total) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 2. TOPIC MASTERY (top topics, expandable) */}
      <div className="editorial-card" style={{ padding: "1.75rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1rem" }}>
          <h3 className="font-grotesk" style={{ fontSize: "1.1rem", textTransform: "uppercase", color: "var(--text-primary)" }}>
            TOPIC MASTERY
          </h3>
          {selectedTopic && (
            <button
              onClick={() => setSelectedTopic(null)}
              className="btn-editorial-outline"
              style={{ padding: "0.3rem 0.75rem", fontSize: "0.72rem" }}
            >
              {selectedTopic} ✕
            </button>
          )}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 200px), 1fr))",
            gap: "0.65rem",
          }}
        >
          {visibleTopics.map((t) => {
            const isSelected = selectedTopic === t.topic;
            const pct = Math.round((t.solved / t.total) * 100) || 0;
            return (
              <div
                key={t.topic}
                onClick={() => setSelectedTopic(isSelected ? null : t.topic)}
                title="Filter the points ledger by this topic"
                style={{
                  background: isSelected ? "rgba(33, 72, 255, 0.15)" : "var(--bg-paper)",
                  border: isSelected ? "1px solid var(--accent-cobalt)" : "1px solid var(--border-editorial)",
                  padding: "0.65rem 0.85rem",
                  borderRadius: "3px",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.35rem", gap: "0.5rem" }}>
                  <span style={{ fontWeight: 700, fontSize: "0.82rem", color: isSelected ? "var(--accent-cobalt)" : "var(--text-primary)" }}>
                    {t.topic}
                  </span>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.7rem", color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                    {t.solved}/{t.total}
                  </span>
                </div>
                <div className="progress-bar-bg" style={{ height: "3px" }}>
                  <div
                    className="progress-bar-fill-cobalt"
                    style={{ height: "100%", width: `${pct}%`, background: pct === 100 ? "var(--accent-acid)" : "var(--accent-cobalt)" }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {topicStats.length > TOPICS_PREVIEW && (
          <button
            onClick={() => setShowAllTopics((v) => !v)}
            className="btn-editorial-outline"
            style={{ marginTop: "0.9rem", padding: "0.35rem 0.85rem", fontSize: "0.72rem" }}
          >
            {showAllTopics ? "Show fewer" : `Show all ${topicStats.length} topics`}
          </button>
        )}
      </div>

      {/* 3. POINTS LEDGER (compact) */}
      <div className="editorial-card" style={{ padding: "1.75rem" }}>
        <h3 className="font-grotesk" style={{ fontSize: "1.1rem", textTransform: "uppercase", color: "var(--text-primary)", marginBottom: "1rem" }}>
          POINTS LEDGER ({filteredItems.length})
        </h3>

        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", marginBottom: "1.25rem" }}>
          <div style={{ position: "relative", width: "100%" }}>
            <Search
              size={15}
              style={{ position: "absolute", left: "0.85rem", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }}
            />
            <input
              type="text"
              placeholder="Search by problem, topic or reason..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setLedgerLimit(LEDGER_PAGE); }}
              style={{
                width: "100%",
                padding: "0.6rem 0.9rem 0.6rem 2.3rem",
                background: "var(--bg-paper)",
                border: "1px solid var(--border-editorial)",
                borderRadius: "3px",
                color: "var(--text-primary)",
                fontFamily: "var(--font-mono)",
                fontSize: "0.82rem",
              }}
            />
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
            {[
              { key: "ALL", label: `All (${allAchievedPoints.length})`, bg: "var(--accent-cobalt)", fg: "#FFF" },
              { key: "PROBLEMS", label: `Problems (${solvedStatuses.length})`, bg: "var(--accent-cobalt)", fg: "#FFF" },
              { key: "DAILY", label: `Daily (${completedDailies.length})`, bg: "var(--accent-acid)", fg: "#0A0B10" },
              { key: "DUELS_BADGES", label: `Duels & Badges (${wonDuels.length + userAchievements.length})`, bg: "var(--accent-amber)", fg: "#0A0B10" },
            ].map((c) => (
              <button
                key={c.key}
                onClick={() => { setFilterType(c.key); setLedgerLimit(LEDGER_PAGE); }}
                className="btn-editorial-outline"
                style={chipStyle(filterType === c.key, c.bg, c.fg)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div style={{ textAlign: "center", padding: "2rem 1rem", color: "var(--text-muted)", fontSize: "0.85rem" }}>
            <div style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>⚔️</div>
            {allAchievedPoints.length === 0 ? (
              <>
                <div style={{ marginBottom: "1rem" }}>No points yet. Solve problems from the 191 SDE Sheet to fill your ledger.</div>
                <Link href="/problems" className="btn-editorial-primary" style={{ display: "inline-flex", fontSize: "0.8rem", padding: "0.55rem 1.1rem" }}>
                  Open 191 SDE Sheet
                </Link>
              </>
            ) : (
              <>
                <div style={{ marginBottom: "1rem" }}>Nothing matches your filters.</div>
                <button
                  onClick={() => { setFilterType("ALL"); setSelectedTopic(null); setSearchQuery(""); }}
                  className="btn-editorial-outline"
                  style={{ fontSize: "0.78rem" }}
                >
                  Clear filters
                </button>
              </>
            )}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
            {visibleItems.map((item) => {
              const formattedDate = item.date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
              const pointsColor =
                item.type === "DAILY_BONUS"
                  ? "var(--accent-acid)"
                  : item.type === "DUEL"
                  ? "var(--accent-vermillion)"
                  : item.type === "ACHIEVEMENT"
                  ? "var(--accent-amber)"
                  : "var(--accent-cobalt)";
              return (
                <div
                  key={item.id}
                  className="problem-row-item"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.75rem",
                    padding: "0.7rem 1rem",
                    borderRadius: "4px",
                    background: "var(--bg-paper)",
                    border: "1px solid var(--border-editorial)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "1.05rem", flexShrink: 0, width: "22px", textAlign: "center" }}>
                      {item.icon || (item.type === "PROBLEM" ? (
                        <CheckCircle2 size={18} color={item.difficulty === "Easy" ? "var(--accent-acid)" : item.difficulty === "Hard" ? "var(--accent-vermillion)" : "var(--accent-amber)"} />
                      ) : (
                        <Zap size={18} color="var(--accent-cobalt)" />
                      ))}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      {item.problemId ? (
                        <Link
                          href={`/problems/${item.problemId}`}
                          style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "0.88rem", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}
                        >
                          <span>{item.title}</span>
                          <ArrowUpRight size={12} color="var(--accent-cobalt)" />
                        </Link>
                      ) : (
                        <span style={{ fontWeight: 700, color: "var(--text-primary)", fontSize: "0.88rem" }}>{item.title}</span>
                      )}
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.7rem", color: "var(--text-muted)", marginTop: "0.15rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {item.difficulty ? `${item.difficulty} · ` : ""}{item.topic || item.tagLabel || item.subtitle} · {formattedDate}
                      </div>
                    </div>
                  </div>
                  <div className="font-serif" style={{ fontSize: "1.15rem", color: pointsColor, fontWeight: 700, flexShrink: 0 }}>
                    +{item.points} <span style={{ fontSize: "0.68rem", fontFamily: "var(--font-mono)" }}>PTS</span>
                  </div>
                </div>
              );
            })}

            {filteredItems.length > ledgerLimit && (
              <button
                onClick={() => setLedgerLimit((n) => n + LEDGER_PAGE * 2)}
                className="btn-editorial-outline"
                style={{ alignSelf: "center", marginTop: "0.4rem", padding: "0.4rem 1rem", fontSize: "0.75rem" }}
              >
                Show more ({filteredItems.length - ledgerLimit} left)
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
