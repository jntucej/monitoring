"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { PageLoading } from "@/components/shared/LoadingStates";
import { useIsSakuga } from "@/components/student/useIsSakuga";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Share2 } from "lucide-react";

interface RecapPayload {
  data: {
    userName: string;
    role: string;
    periodLabel: string;
    completedEvents: string[];
    earnedAchievements: Array<{ code: string; title: string; icon: string | null }>;
    completedGoals: number;
    totalGoals: number;
    eventsRegistered: number;
  };
}

// Shareable, non-surveillance recap.
export default function RecapPage() {
  const isSakuga = useIsSakuga();
  const [mood, setMood] = useState(3);

  const { data, loading, error, refresh } = useApiResource<RecapPayload>("/api/campus/recap", {
    ttlMs: 60_000,
  });
  if (loading) return <PageLoading />;
  if (error || !data?.data) {
    return (
      <div className="mx-auto max-w-md space-y-3 p-4">
        <div className="surface-card border border-border p-6 text-center">
          <p className="text-sm font-semibold text-text-primary">Couldn&apos;t load your recap</p>
          <p className="mt-1 text-xs text-text-muted">
            {error ?? "No recap data is available yet for this period."}
          </p>
          <button
            onClick={() => void refresh()}
            className="mt-4 rounded-xl bg-bg-elevated px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }
  const r = data.data;
  const share = async () => {
    const text = `${r.userName} · ${r.periodLabel}
${r.eventsRegistered} events attended
${r.earnedAchievements.length} achievements
${r.completedGoals}/${r.totalGoals} goals completed`;
    if (navigator.share) await navigator.share({ title: "Semester Recap", text });
    else await navigator.clipboard.writeText(text);
  };
  return (
    <div className="mx-auto w-full max-w-md space-y-4 p-3 sm:p-4">
      <ContextSituationBar
        roleLabel="Student"
        purpose="Review semester milestones, events attended, goals achieved, and share your recap summary"
        contextLabel="Semester Reflection & Recap"
        severity="ok"
        statusPill={r.periodLabel}
        statusSummary={`${r.eventsRegistered} events attended, ${r.earnedAchievements.length} achievements earned, and ${r.completedGoals}/${r.totalGoals} goals finished.`}
        why="Your recap synthesizes co-curricular involvement, community milestones, and participation stats for your personal student portfolio."
        primaryAction={{ label: "Achievements", href: "/student/achievements" }}
        secondaryAction={{ label: "Student Home", href: "/student" }}
      />
      <div className="surface-card bg-surface-muted p-6">
        <p className="text-xs uppercase tracking-wide text-text-muted">
          {r.periodLabel}
        </p>
        <h1 className="mt-1 text-2xl font-bold text-text-primary">
          {r.userName}
        </h1>
        <p className="text-sm text-text-secondary">{r.role}</p>
        <dl className="mt-6 grid grid-cols-3 gap-2 text-center">
          <div>
            <dt className="text-xs text-text-muted">Events</dt>
            <dd className="text-xl font-bold sm:text-2xl">{r.eventsRegistered}</dd>
          </div>
          <div>
            <dt className="text-xs text-text-muted">Achievements</dt>
            <dd className="text-xl font-bold sm:text-2xl">{r.earnedAchievements.length}</dd>
          </div>
          <div>
            <dt className="text-xs text-text-muted">Goals</dt>
            <dd className="text-xl font-bold sm:text-2xl">
              {r.completedGoals}/{r.totalGoals}
            </dd>
          </div>
        </dl>
        {isSakuga && (
          <div className="mt-5 flex items-center justify-between border-t border-border/60 pt-4">
            <div>
              <p className="text-xs font-semibold text-text-muted">How&apos;s your semester?</p>
              <p className="text-xs text-text-muted">{mood}/5</p>
            </div>
            <sakuga-rating
              value={mood}
              label="semester mood"
              onChange={((e: unknown) => setMood((e as any).target?.value ? +(e as any).target.value : 0)) as any}
            >
              ★
            </sakuga-rating>
          </div>
        )}
      </div>
      <button
        onClick={share}
        className="surface-card inline-flex w-full items-center justify-center gap-2 px-4 py-3 text-sm"
      >
        <Share2 className="h-4 w-4" aria-hidden /> Share
      </button>      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}
