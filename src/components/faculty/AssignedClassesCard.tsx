"use client";

/**
 * AssignedClassesCard — "What & How They Teach" configured-section view.
 *
 * Lists each section the focused faculty teaches with its regulation badge,
 * programme, CIE/SEE evaluation weights, attendance thresholds, credits, and
 * the catalog's CIE absent-sentinel. Clicking a section opens the
 * SubjectDeepDiveDrawer — the syllabus / teaching-progress drawer, the
 * next-class plan, and the two-way student↔faculty thread.
 *
 * Every value is hydrated from /api/faculty/my-classes + the catalog
 * (facultyGatekeeper layer) — zero institutional constants in JSX.
 */

import { Suspense, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { WidgetLoading } from "@/components/shared/LoadingStates";
import { EmptyState } from "@/components/shared/EmptyState";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useCatalog } from "@/hooks/useCatalog";
import { useApiResource } from "@/hooks/useApiResource";
import { useFacultyFocus } from "./FacultyFocusContext";
import { SubjectDeepDiveDrawer } from "./SubjectDeepDiveDrawer";
import { BookOpen, ScrollText, ListChecks } from "lucide-react";
import { facultyButtonClass } from "@/components/faculty/shared/FacultyUI";

interface ClassRow {
  id: string;
  name: string | null;
  year: number;
  section: string;
  program?: string | null;
  regulation: string | null;
  ciPct: number | null;
  seePct: number | null;
  minAttendancePct: number | null;
  condonationPct: number | null;
  credits: number | null;
  subjectCodes?: string[];
}

type MyClassesResp = {
  success: boolean;
  data: ClassRow[] | { classes: ClassRow[] };
};

function AssignedClassesInner() {
  const { loading: classesLoading } = useMyClassesFocus();
  const { catalog } = useCatalog();
  const { focusClassId } = useFacultyFocus();

  // The raw my-classes payload carries the configuration columns
  // (program, regulation, ciPct, seePct, …); useMyClassesFocus only
  // reshapes the class/subject focus, so fetch the full rows here.
  const { data, loading, error } = useApiResource<MyClassesResp>(
    "/api/faculty/my-classes",
    { ttlMs: 60_000 },
  );

  const rows = useMemo(() => {
    const raw = data?.data;
    return Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.classes)
        ? raw.classes
        : [];
  }, [data]);

  const absentSentinel =
    catalog?.facultyGatekeeper?.attendancePolicy?.absentSentinel ?? null;

  const [openId, setOpenId] = useState<string | null>(null);
  const focused = focusClassId
    ? rows.find((r) => r.id === focusClassId)
    : null;

  return (
    <WidgetBoundary title="Configured Classes — What & How They Teach">
      {classesLoading || loading ? (
        <WidgetLoading />
      ) : error ? (
        <EmptyState
          title="Could not load your sections"
          description={`The class register is unavailable (${error}). Refresh to retry.`}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No configured sections"
          description="You have no class or subject assignments yet. Ask your HOD to assign you a section."
        />
      ) : (
        <div className="space-y-2">
          {rows.map((c) => {
            const isFocused = focused?.id === c.id;
            return (
              <div
                key={c.id}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-bg-surface px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-text-primary">
                      {c.name ?? `${c.year}-${c.section}`}
                    </span>
                    {c.program && (
                      <Badge variant="offline" className="text-[10px]">
                        {c.program}
                      </Badge>
                    )}
                    {c.regulation && (
                      <Badge
                        variant={isFocused ? "entry" : "offline"}
                        className="text-[10px]"
                      >
                        <ScrollText className="size-3" aria-hidden="true" />{" "}
                        {c.regulation}
                      </Badge>
                    )}
                    {c.subjectCodes?.map((code) => (
                      <Badge key={code} variant="success" className="text-[10px]">
                        {code}
                      </Badge>
                    ))}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-text-muted">
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="size-3" aria-hidden="true" /> CIE{" "}
                      {c.ciPct ?? "—"}% · SEE {c.seePct ?? "—"}%
                    </span>
                    <span>Min att {c.minAttendancePct ?? "—"}%</span>
                    <span>Cond {c.condonationPct ?? "—"}%</span>
                    <span>Credits {c.credits ?? 0}</span>
                    {absentSentinel !== null && (
                      <span>
                        Absent sentinel{" "}
                        <Badge variant="offline" className="text-[9px]">
                          {absentSentinel}
                        </Badge>
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className={facultyButtonClass("secondary", "md", "w-full sm:w-auto")}
                  onClick={() => setOpenId(c.id)}
                >
                  <ListChecks className="size-3.5" aria-hidden="true" /> What
                  &amp; How
                </button>
              </div>
            );
          })}

          <SubjectDeepDiveDrawer
            isOpen={openId !== null}
            onClose={() => setOpenId(null)}
            classId={openId ?? ""}
          />
        </div>
      )}
    </WidgetBoundary>
  );
}

export function AssignedClassesCard() {
  return (
    <Suspense fallback={<WidgetLoading />}>
      <AssignedClassesInner />
    </Suspense>
  );
}

// React.lazy requires a default export.
export default AssignedClassesCard;
