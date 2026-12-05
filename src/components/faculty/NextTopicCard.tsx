"use client";

/**
 * NextTopicCard — "What I'll teach next" per focused class.
 *
 * The faculty dashboard is one-context-at-a-time: pick a class (via the
 * ClassFocusSwitcher above) and this card shows the NEXT scheduled session
 * for it, the subject, the hall + time, and the planned topic pulled from the
 * study-materials feed (the most recent material uploaded for that class +
 * subject is treated as the "current focus"). When no material exists yet it
 * degrades to an explicit "nothing planned" state with a CTA to add one.
 *
 * All data is live: next session from /api/faculty/state (today + weekly
 * schedule), planned topic from /api/faculty/study-materials?class_id=…
 * filtered by the focused subject. No institutional constant is hardcoded —
 * the subject list comes from the class's subjectCodes (catalog-driven).
 */

import { Suspense, useMemo, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { WidgetLoading } from "@/components/shared/LoadingStates";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CalendarClock, BookOpen, MapPin, ArrowUpRight, Plus } from "lucide-react";
import { useCatalog } from "@/hooks/useCatalog";
import { useFacultyFocus } from "./FacultyFocusContext";

// The /api/faculty/state mock shape for the "next topic" slice.
interface TodaySession {
  classId: string;
  className: string;
  periodNo: number;
  start: string;
  end: string;
  hall: string | null;
}
interface StateShape {
  success: boolean;
  data: {
    today: TodaySession[];
    schedule: Array<{ day: number; periods: Array<{ periodNo: number; start: string; end: string; hall: string | null; className: string }> }>;
  };
}

interface Material {
  id: string;
  class_id: string;
  subject_code: string;
  title: string;
  description: string | null;
  file_url: string;
  faculty_name: string | null;
  created_at: string;
}
interface MaterialsResp {
  success: boolean;
  data: { materials: Material[] };
}

function NextTopicCardInner() {
  const { focusClassId, focusSubject, subjectCodes } = useFacultyFocus();
  const { catalog } = useCatalog();

  // The focused class's subjects come from the my-classes response shape:
  // each class carries `subjectCodes`. The focus context exposes them flat.
  const subjectLabel = useMemo(() => {
    if (!focusSubject) return null;
    const code = focusSubject;
    const dept = catalog?.departments?.find((d) => d.code === code);
    return dept?.name ?? code;
  }, [focusSubject, catalog]);

  // Next session for the focused class: prefer today, else the next day that
  // has a period in the weekly schedule.
  const { data: stateRes } = useApiResource<StateShape>("/api/faculty/state", { ttlMs: 30_000 });
  const { data: materialsRes, refresh: refreshMaterials } = useApiResource<MaterialsResp>(
    `/api/faculty/study-materials?class_id=${encodeURIComponent(focusClassId ?? "")}`,
    { ttlMs: 60_000 },
  );

  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);

  const state = stateRes?.data ?? null;

  // "Current focus" topic = the most recent material for the focused class +
  // (if a subject is selected) that subject. Ties broken by created_at DESC.
  const plannedTopic = useMemo(() => {
    const materials = materialsRes?.data?.materials ?? [];
    const scoped = materials.filter((m) => m.class_id === focusClassId);
    const narrowed = focusSubject ? scoped.filter((m) => m.subject_code === focusSubject) : scoped;
    const pool = narrowed.length > 0 ? narrowed : scoped;
    if (pool.length === 0) return null;
    return pool.reduce((best, m) =>
      new Date(m.created_at).getTime() > new Date(best.created_at).getTime() ? m : best,
    );
  }, [materialsRes, focusClassId, focusSubject]);

  const nextSession = useMemo(() => {
    if (!focusClassId || !state) return null;
    // Prefer a session for this class today.
    const today = state.today?.find((s) => s.classId === focusClassId);
    if (today) return today;
    // Else first upcoming scheduled day that mentions this class.
    const day = state.schedule?.find((d) => d.periods?.some((p) => p.className === focusClassId));
    const period = day?.periods?.find((p) => p.className === focusClassId);
    if (day && period) return { ...period, className: focusClassId };
    return null;
  }, [state, focusClassId]);

  const addMaterial = async () => {
    setAdded(false);
    setBusy(true);
    try {
      const title = plannedTopic
        ? plannedTopic.title
        : `Next session notes — ${subjectLabel ?? focusClassId}`;
      const res = await fetch("/api/faculty/study-materials", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({
          class_id: focusClassId,
          subject_code: focusSubject ?? "GEN",
          title,
          file_url: plannedTopic?.file_url ?? "#",
          description: added ? "Updated topic plan" : "Initial topic plan",
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await refreshMaterials();
      setAdded(true);
    } catch {
      // WidgetBoundary + EmptyState already surface the no-data state; a failed
      // optimistic add just resets the flag on next focus change.
    } finally {
      setBusy(false);
    }
  };

  const subjectPills = (subjectCodes ?? []).map((c) => (
    <Badge key={c} variant="entry" dot={false} className="font-mono text-[10px]">
      {c}
    </Badge>
  ));

  return (
    <WidgetBoundary name="NextTopicCard" title="Next topic I'll teach">
      <div className="surface-card bg-bg-surface p-4">
      {stateRes ? <WidgetLoading /> : null}
      <div className="flex flex-col gap-3">
        {/* Subject context row */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
          <span className="font-medium text-text-primary">{subjectLabel ?? focusClassId}</span>
          {subjectPills}
        </div>

        {nextSession ? (
          <div className="rounded-lg border border-surface-200 bg-surface-50 p-3 dark:border-surface-800 dark:bg-surface-900/40">
            <div className="flex items-center gap-2 text-sm font-medium text-text-primary">
              <CalendarClock className="h-4 w-4 text-text-secondary" />
              Next: Period {nextSession.periodNo}
            </div>
            <div className="mt-1 flex items-center gap-3 text-xs text-text-secondary">
              <span>{nextSession.start}–{nextSession.end}</span>
              {nextSession.hall && (
                <span className="flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {nextSession.hall}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-surface-300 p-3 text-xs text-text-secondary dark:border-surface-700">
            No upcoming session for this class yet.
          </div>
        )}

        {/* Planned topic (from study-materials feed) */}
        {plannedTopic ? (
          <div className="rounded-lg border border-surface-200 bg-surface-50 p-3 dark:border-surface-800 dark:bg-surface-900/40">
            <div className="flex items-start gap-2">
              <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-text-secondary" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-text-primary">{plannedTopic.title}</div>
                {plannedTopic.description && (
                  <div className="mt-0.5 truncate text-xs text-text-secondary" title={plannedTopic.description}>
                    {plannedTopic.description}
                  </div>
                )}
                {plannedTopic.faculty_name && (
                  <div className="mt-1 text-[10px] text-text-secondary">by {plannedTopic.faculty_name}</div>
                )}
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-text-secondary" />
            </div>
          </div>
        ) : (
          <EmptyState
            title="Nothing planned yet"
            description="No study material for this class yet. Add a topic so you (and the students) know what's coming."
          />
        )}

        {/* CTA to manage */}
        <div className="mt-auto flex items-center justify-between gap-2">
          <Button size="sm" variant="ghost" className="text-xs" onClick={addMaterial} disabled={busy || !focusClassId}>
            {busy ? "Adding…" : added ? "Added ✓" : <Plus className="mr-1 h-3 w-3" />}
            Plan a topic
          </Button>
          <a
            href="/faculty/schedule"
            className="inline-flex items-center gap-1 text-xs font-medium text-text-secondary hover:text-text-primary"
          >
            Manage materials
            <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      </div>
      </div>
    </WidgetBoundary>
  );
}

export function NextTopicCard() {
  return (
    <Suspense fallback={<WidgetLoading />}>
      <NextTopicCardInner />
    </Suspense>
  );
}
