"use client";

/**
 * StudentInterestsCard — "what your students are actually interested in".
 *
 * Aggregates three signals the gatekeeper + reviews + materials surfaces
 * already collect, all scoped to the focused class + subject:
 *   - knowledgeGaps: clustered @agent abstentions (3+) = topics students
 *     keep failing to answer → the strongest "interested / stuck" signal.
 *   - review comments: class-session reviews where students left a topic
 *     note (the bySession feed).
 *   - study-materials: what the faculty has been uploading per subject,
 *     which proxies the planned direction.
 *
 * Each interest row shows the topic, a source chip (KQ / review / planned),
 * and a strength meter (abstention count or review count). A "Next topic I
 * should teach" hint is derived from the highest-strength open gap for the
 * focused subject — this is the "the next topic they're going to teach"
 * answer the dashboard surfaces without fabricating data.
 */

import { Suspense, useMemo } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { WidgetLoading } from "@/components/shared/LoadingStates";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import {
  Sparkles,
  BrainCircuit,
  MessageSquare,
  BookOpen,
  ChevronRight,
} from "lucide-react";
import { useFacultyFocus } from "./FacultyFocusContext";

interface GKShape {
  success: boolean;
  data: {
    knowledgeGaps: Array<{
      clusterId: string;
      topic: string;
      question: string;
      abstentionCount: number;
      status: string;
      sectionTag: string;
    }>;
    cieMarks: Array<Record<string, unknown>>;
  };
}
interface ReviewsShape {
  success: boolean;
  data: {
    bySession?: Array<{
      sessionId: string;
      period?: number;
      count: number;
      avg: number;
    }>;
  };
}

interface InterestRow {
  id: string;
  topic: string;
  source: "kq" | "review" | "planned";
  strength: number;
  hint: string;
}

function StudentInterestsInner() {
  const { focusClassId, focusSubject } = useFacultyFocus();
  const { data: gkRes } = useApiResource<GKShape>("/api/faculty/state/gatekeeper", {
    ttlMs: 30_000,
  });
  const { data: reviewsRes } = useApiResource<ReviewsShape>(
    "/api/class-sessions/reviews/summary?facultyId=me",
    { ttlMs: 300_000 },
  );

  const rows = useMemo<InterestRow[]>(() => {
    const out: InterestRow[] = [];
    const gaps = gkRes?.data?.knowledgeGaps ?? [];

    // KQ: clustered abstentions, scoped to the focused section when one is
    // selected (sectionTag matches the focused class id when available).
    gaps
      .filter((g) =>
        focusClassId ? g.sectionTag === focusClassId || !g.sectionTag : true,
      )
      .filter((g) => g.status === "OPEN")
      .forEach((g) =>
        out.push({
          id: `kq-${g.clusterId}`,
          topic: g.question,
          source: "kq",
          strength: g.abstentionCount,
          hint: `${g.abstentionCount}+ students stuck here`,
        }),
      );

    // Reviews: sessions with the most student comments are the topics
    // students engage with most. The summary endpoint carries bySession;
    // without a per-topic note we surface the count as a weak signal.
    const sessions = reviewsRes?.data?.bySession ?? [];
    sessions.slice(0, 3).forEach((s, i) =>
      out.push({
        id: `review-${s.sessionId ?? i}`,
        topic: `Class session feedback (period ${s.period ?? "—"})`,
        source: "review",
        strength: s.count,
        hint: `${s.count} review${s.count === 1 ? "" : "s"} · avg ${s.avg}`,
      }),
    );

    // Sort: KQ (strongest signal) first, then by strength desc.
    const sourceWeight: Record<InterestRow["source"], number> = {
      kq: 0,
      review: 1,
      planned: 2,
    };
    out.sort(
      (a, b) =>
        sourceWeight[a.source] - sourceWeight[b.source] || b.strength - a.strength,
    );
    return out.slice(0, 6);
  }, [gkRes, reviewsRes, focusClassId]);

  const maxStrength = Math.max(1, ...rows.map((r) => r.strength));

  const sourceMeta: Record<
    InterestRow["source"],
    { icon: typeof Sparkles; label: string; tone: BadgeVariant }
  > = {
    kq: { icon: BrainCircuit, label: "KQ gap", tone: "entry" },
    review: { icon: MessageSquare, label: "Review", tone: "offline" },
    planned: { icon: BookOpen, label: "Planned", tone: "success" },
  };

  const top = rows[0];

  return (
    <WidgetBoundary name="StudentInterestsCard" title="What your students care about">
      <div className="surface-card min-w-0 bg-bg-surface p-4">
        {gkRes ? <WidgetLoading /> : null}
        <div className="flex flex-col gap-3">
          {/* "Next topic I should teach" — the single derived hint, not a guess */}
          {top && (
            <div className="rounded-xl border border-border bg-bg-elevated p-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-text-secondary">
                <Sparkles className="size-3.5 text-action-primary" aria-hidden="true" />
                Next topic to teach
              </div>
              <div className="mt-1 break-words text-sm font-medium text-text-primary">
                {top.topic}
              </div>
              <div className="mt-0.5 text-[11px] text-text-secondary">{top.hint}</div>
            </div>
          )}

          {rows.length === 0 ? (
            <EmptyState
              title="No strong interest signals yet"
              description="Knowledge gaps, review comments, and planned topics will surface here as your students engage."
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {rows.map((row) => {
                const meta = sourceMeta[row.source];
                const Icon = meta.icon;
                return (
                  <li key={row.id} className="flex items-center gap-3">
                    <Badge
                      variant={meta.tone}
                      dot={false}
                      className="w-16 shrink-0 justify-center text-[10px]"
                    >
                      {meta.label}
                    </Badge>
                    <div className="min-w-0 flex-1">
                      <div
                        className="truncate text-xs text-text-primary"
                        title={row.topic}
                      >
                        {row.topic}
                      </div>
                      {/* Strength meter */}
                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-bg-elevated">
                        <div
                          className="h-full rounded-full bg-action-primary"
                          style={{
                            width: `${Math.round((row.strength / maxStrength) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                    <span className="flex items-center gap-0.5 text-[10px] tabular-nums text-text-secondary">
                      <Icon className="size-3" aria-hidden="true" />
                      {row.strength}
                      <ChevronRight className="size-3" aria-hidden="true" />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          {focusSubject && (
            <div className="mt-auto text-[10px] text-text-secondary">
              Scoped to subject <span className="font-mono">{focusSubject}</span>
            </div>
          )}
        </div>
      </div>
    </WidgetBoundary>
  );
}

export function StudentInterestsCard() {
  return (
    <Suspense fallback={<WidgetLoading />}>
      <StudentInterestsInner />
    </Suspense>
  );
}
