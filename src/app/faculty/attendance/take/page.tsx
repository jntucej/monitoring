"use client";

/**
 * /faculty/attendance/take — the simple "take attendance" dashboard.
 *
 * A faculty picks a class, then a period (each period carries its own start/end
 * time, so the window is auto-filled — no manual clock-in). The roster lists
 * roll numbers; each student can be flipped to present / absent / late.
 * "Take attendance" bulk-persists today's records for that class.
 *
 * Data sources (all real, no invented roster):
 *   - /api/faculty/my-classes          → the classes this faculty teaches
 *   - /api/faculty/periods/:periodNo   → the period's time window + roster
 *   - POST /api/faculty/attendance/take → persists today's marks
 *
 * States: empty (no class / no periods), loading, error, saved. The period's
 * time window is shown but not editable — the timetable owns the clock.
 */

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useFacultyState } from "@/hooks/useFacultyState";
import { useUrlState } from "@/hooks/useUrlState";
import { getAuthHeaders, cn } from "@/lib/utils";
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  ListChecks,
  Loader2,
  RotateCcw,
  Users,
} from "lucide-react";
import {
  FACULTY_PAGE_CLASS,
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  FacultyPageHeader,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

type Mark = "present" | "absent" | "late";

interface MyClassResp {
  success: boolean;
  data: {
    classRow: { id: string; name: string | null; year: number; section: string };
    students: { id: string; name: string; roll: string | null }[];
    totalStudents: number;
    lastStatus?: Record<string, "present" | "late" | "absent" | undefined>;
  };
}

const MARKS: { value: Mark; label: string; selectedClass: string }[] = [
  {
    value: "present",
    label: "Present",
    selectedClass: "border-action-success bg-action-success text-white",
  },
  {
    value: "late",
    label: "Late",
    selectedClass: "border-action-warning bg-action-warning text-white",
  },
  {
    value: "absent",
    label: "Absent",
    selectedClass: "border-action-danger bg-action-danger text-white",
  },
];

const SELECT_CLASS =
  "mt-1 min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50";

function TakeAttendance() {
  const { focusOptions, loading: classesLoading } = useMyClassesFocus();
  const { state } = useFacultyState(true);

  // The class is URL-backed so a link into the dashboard reproduces it.
  const [classId, setClassId] = useUrlState("classId");
  const selectedClass = focusOptions.find((o) => o.classId === classId) ?? null;

  // Today's periods for the selected class (auto time window).
  const periods = useMemo(() => {
    if (!classId || !state) return [];
    return state.schedule
      .flatMap((d) => d.periods)
      .filter((p) => p.className === selectedClass?.className)
      .sort((a, b) => a.periodNo - b.periodNo);
  }, [classId, state, selectedClass]);

  const [periodNo, setPeriodNo] = useState<number | "">("");
  const period = periods.find((p) => p.periodNo === periodNo) ?? null;

  const roster = useApiResource<MyClassResp>(
    classId ? `/api/faculty/my-class/${encodeURIComponent(classId)}` : null,
    { ttlMs: 30_000 },
  );
  const students = roster.data?.data?.students ?? [];

  const [marks, setMarks] = useState<Record<string, Mark | undefined>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c = { present: 0, late: 0, absent: 0, unmarked: 0 };
    for (const s of students) {
      const m = marks[s.id];
      if (m === "present") c.present++;
      else if (m === "late") c.late++;
      else if (m === "absent") c.absent++;
      else c.unmarked++;
    }
    return c;
  }, [students, marks]);

  const setForAll = (mark: Mark) => {
    setMarks(Object.fromEntries(students.map((s) => [s.id, mark])));
  };

  // Deterministic prefill: when a class's roster loads, carry forward each
  // student's last recorded status (before today) so the faculty only edits
  // who differs. Runs once per roster change; never overwrites marks the
  // user has already touched this session.
  const prefilledRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    const ls = roster.data?.data?.lastStatus;
    const rosterStudents = roster.data?.data?.students ?? [];
    if (!classId || !roster.data || !ls) return;
    if (prefilledRef.current === classId) return;
    setMarks((prev) => {
      // Only prefill students that have no mark yet this session.
      const next: Record<string, Mark | undefined> = { ...prev };
      let changed = false;
      for (const s of rosterStudents) {
        const prior = ls[s.id];
        if (!next[s.id] && (prior === "present" || prior === "late" || prior === "absent")) {
          next[s.id] = prior;
          changed = true;
        }
      }
      prefilledRef.current = classId;
      return changed ? next : prev;
    });
  }, [roster.data, classId]);
  const prefilled = prefilledRef.current === classId && !!roster.data?.data?.lastStatus;

  const save = async () => {
    if (!classId || students.length === 0) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/faculty/attendance/take", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({
          classId,
          records: students
            .filter((s) => marks[s.id])
            .map((s) => ({ personId: s.id, status: marks[s.id] as Mark })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(
          (json.error?.message as string) ?? json.error ?? `HTTP ${res.status}`,
        );
      }
      setMessage(`Saved attendance for ${json.data?.inserted ?? students.length} students.`);
      invalidateApiCache("/api/faculty/attendance");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save attendance");
    } finally {
      setBusy(false);
    }
  };

  const canSave = students.length > 0 && counts.unmarked === 0;

  return (
    <div className={FACULTY_PAGE_CLASS}>
      <FacultyPageHeader
        title="Take attendance"
        subtitle="Pick a class and period. The time window fills from the timetable — mark who's in, then save."
        icon={ListChecks}
        actions={
          <>
            <Link
              href="/faculty/attendance"
              className={facultyButtonClass("secondary", "md")}
            >
              Attendance overview
            </Link>
            <Link
              href="/faculty/attendance/live"
              className={facultyButtonClass("secondary", "md")}
            >
              Live session
            </Link>
          </>
        }
      />

      <FacultyCard title="Class & period" icon={CalendarClock}>
        <div className="space-y-3">
          {classesLoading ? (
            <FacultyInlineLoading label="Loading your classes…" />
          ) : focusOptions.length === 0 ? (
            <FacultyAlert tone="info">
              No classes are assigned to you yet. Ask your department admin to map your
              classes before taking attendance.
            </FacultyAlert>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-text-secondary">
                Class
                <select
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setPeriodNo("");
                    setMarks({});
                    setError(null);
                    setMessage(null);
                  }}
                  className={SELECT_CLASS}
                >
                  <option value="">Select a class…</option>
                  {focusOptions.map((o) => (
                    <option key={o.classId} value={o.classId}>
                      {o.className}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-semibold text-text-secondary">
                Period
                <select
                  value={periodNo}
                  onChange={(e) => setPeriodNo(e.target.value ? Number(e.target.value) : "")}
                  disabled={periods.length === 0}
                  className={SELECT_CLASS}
                >
                  <option value="">
                    {periods.length === 0 ? "No periods scheduled" : "Select a period…"}
                  </option>
                  {periods.map((p) => (
                    <option key={p.periodNo} value={p.periodNo}>
                      Period {p.periodNo} · {p.start}–{p.end}
                      {p.hall ? ` · ${p.hall}` : ""}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {period && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-bg-elevated px-3 py-2.5 text-sm">
              <span className="flex items-center gap-1.5 text-text-secondary">
                <Clock className="size-4" aria-hidden="true" />
                {period.start}–{period.end}
              </span>
              {period.hall && (
                <span className="flex items-center gap-1.5 text-text-secondary">
                  <CalendarClock className="size-4" aria-hidden="true" /> {period.hall}
                </span>
              )}
              <Badge variant="entry" dot={false}>
                Period {period.periodNo}
              </Badge>
            </div>
          )}
        </div>
      </FacultyCard>

      {classId && (
        <FacultyCard
          title={`Roster (${students.length})`}
          icon={Users}
          action={
            students.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setForAll("present")}
                  className={facultyButtonClass("success", "md")}
                >
                  All present
                </button>
                <button
                  type="button"
                  onClick={() => setForAll("absent")}
                  className={facultyButtonClass("danger", "md")}
                >
                  All absent
                </button>
              </div>
            ) : undefined
          }
          flush
        >
          <div className="space-y-3 p-4 sm:p-5">
            {students.length > 0 && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-text-secondary">
                  <span>
                    <span className="font-bold tabular-nums text-action-success">
                      {counts.present}
                    </span>{" "}
                    Present
                  </span>
                  <span>
                    <span className="font-bold tabular-nums text-action-warning">
                      {counts.late}
                    </span>{" "}
                    Late
                  </span>
                  <span>
                    <span className="font-bold tabular-nums text-action-danger">
                      {counts.absent}
                    </span>{" "}
                    Absent
                  </span>
                  {counts.unmarked > 0 && (
                    <span>
                      <span className="font-bold tabular-nums text-text-muted">
                        {counts.unmarked}
                      </span>{" "}
                      Unmarked
                    </span>
                  )}
                </div>
                {prefilled && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-text-success">
                      Prefilled from last marks
                    </span>
                    <button
                      type="button"
                      onClick={() => setMarks({})}
                      className={facultyButtonClass("ghost", "md", "min-h-11 px-3")}
                      title="Clear prefilled marks and start from blank"
                    >
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      Clear
                    </button>
                  </div>
                )}
              </div>
            )}

            {message && <FacultyAlert tone="success">{message}</FacultyAlert>}
            {error && <FacultyAlert tone="danger">{error}</FacultyAlert>}

            {roster.loading ? (
              <FacultyInlineLoading label="Loading roster…" />
            ) : roster.error ? (
              <FacultyAlert tone="warning">
                Roster unavailable ({roster.error}).
              </FacultyAlert>
            ) : students.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-text-secondary">
                No students are on this class roster yet.
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {students.map((s) => {
                  const current = marks[s.id];
                  return (
                    <li
                      key={s.id}
                      className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:gap-4"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="w-20 shrink-0 font-mono text-xs text-text-muted sm:w-24">
                          {s.roll ?? "—"}
                        </span>
                        <span className="min-w-0 flex-1 break-words text-sm font-medium text-text-primary">
                          {s.name}
                        </span>
                      </div>
                      <div
                        className="grid grid-cols-3 gap-1.5 sm:flex sm:shrink-0 sm:gap-1.5"
                        role="group"
                        aria-label={`Attendance for ${s.name}`}
                      >
                        {MARKS.map((m) => {
                          const selected = current === m.value;
                          return (
                            <button
                              key={m.value}
                              type="button"
                              aria-pressed={selected}
                              onClick={() =>
                                setMarks((prev) => ({ ...prev, [s.id]: m.value }))
                              }
                              className={cn(
                                "inline-flex min-h-11 items-center justify-center rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2",
                                selected
                                  ? m.selectedClass
                                  : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated",
                              )}
                            >
                              {m.label}
                            </button>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {students.length > 0 && (
              <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-text-muted">
                  {counts.unmarked > 0
                    ? `Mark all ${counts.unmarked} remaining student${counts.unmarked === 1 ? "" : "s"} to save.`
                    : "Every student has a mark. Ready to save."}
                </p>
                <button
                  type="button"
                  onClick={save}
                  disabled={!canSave || busy}
                  className={facultyButtonClass("primary", "md", "w-full sm:w-auto")}
                >
                  {busy ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                  )}
                  {busy ? "Saving…" : "Take attendance"}
                </button>
              </div>
            )}
          </div>
        </FacultyCard>
      )}
    </div>
  );
}

export default function TakeAttendancePage() {
  return (
    <Suspense
      fallback={
        <div className={FACULTY_PAGE_CLASS}>
          <FacultyCard>
            <FacultyInlineLoading label="Loading take attendance…" />
          </FacultyCard>
        </div>
      }
    >
      <TakeAttendance />
    </Suspense>
  );
}
