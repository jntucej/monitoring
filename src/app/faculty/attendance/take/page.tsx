"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useMyClassesFocus } from "@/hooks/useMyClassesFocus";
import { useFacultyState } from "@/hooks/useFacultyState";
import { useUrlState } from "@/hooks/useUrlState";
import { getAuthHeaders } from "@/lib/utils";
import { CalendarClock, CheckCircle2, Clock, Loader2, Users } from "lucide-react";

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

const MARKS: { value: Mark; label: string; variant: "success" | "error" | "dayout" }[] = [
  { value: "present", label: "Present", variant: "success" },
  { value: "late", label: "Late", variant: "dayout" },
  { value: "absent", label: "Absent", variant: "error" },
];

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
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-6">
      <Breadcrumbs
        items={[
          { label: "Workbench", href: "/faculty" },
          { label: "Attendance", href: "/faculty/attendance" },
          { label: "Take attendance" },
        ]}
      />

      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">Take attendance</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Pick a class and period. The time window fills from the timetable — mark
            who&rsquo;s in, then save.
          </p>
        </div>
        <Link href="/faculty/attendance" className="text-sm text-sky-600 hover:underline">
          Attendance overview →
        </Link>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Class &amp; period</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {classesLoading ? (
            <p className="text-sm text-text-secondary">Loading your classes…</p>
          ) : focusOptions.length === 0 ? (
            <p className="text-sm text-text-secondary">
              No classes are assigned to you yet.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-text-secondary">
                Class
                <select
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setPeriodNo("");
                    setMarks({});
                  }}
                  className="mt-1 w-full rounded-md border border-border bg-bg-surface px-2.5 py-2 text-sm text-text-primary"
                >
                  <option value="">Select a class…</option>
                  {focusOptions.map((o) => (
                    <option key={o.classId} value={o.classId}>{o.className}</option>
                  ))}
                </select>
              </label>

              <label className="text-xs text-text-secondary">
                Period
                <select
                  value={periodNo}
                  onChange={(e) => setPeriodNo(e.target.value ? Number(e.target.value) : "")}
                  disabled={periods.length === 0}
                  className="mt-1 w-full rounded-md border border-border bg-bg-surface px-2.5 py-2 text-sm text-text-primary disabled:opacity-50"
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
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm">
              <span className="flex items-center gap-1.5 text-text-secondary">
                <Clock className="h-4 w-4" />
                {period.start}–{period.end}
              </span>
              {period.hall && (
                <span className="flex items-center gap-1.5 text-text-secondary">
                  <CalendarClock className="h-4 w-4" /> {period.hall}
                </span>
              )}
              <Badge variant="entry">Period {period.periodNo}</Badge>
            </div>
          )}
        </CardContent>
      </Card>

      {classId && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4" /> Roster ({students.length})
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setForAll("present")}
                className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300"
              >
                All present
              </button>
              <button
                type="button"
                onClick={() => setForAll("absent")}
                className="rounded-full bg-rose-100 px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-200 dark:bg-rose-900/40 dark:text-rose-300"
              >
                All absent
              </button>
              <div className="flex items-center gap-2 text-xs text-text-secondary">
                {prefilled && (
                  <>
                    <span className="text-emerald-700 dark:text-emerald-300">Prefilled from last marks</span>
                    <button
                      type="button"
                      onClick={() => setMarks({})}
                      className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                      title="Clear prefilled marks and start from blank"
                    >
                      Clear
                    </button>
                  </>
                )}
                <span>{counts.present} P</span>
                <span>{counts.late} L</span>
                <span>{counts.absent} A</span>
                {counts.unmarked > 0 && <span className="text-amber-600">{counts.unmarked} ?</span>}
              </div>
              <Button size="sm" onClick={save} disabled={!canSave || busy}>
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                Take attendance
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {message && (
              <p className="mb-2 flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" /> {message}
              </p>
            )}
            {error && <p className="mb-2 text-sm text-rose-600">{error}</p>}

            {roster.loading ? (
              <p className="py-4 text-center text-sm text-text-secondary">Loading roster…</p>
            ) : roster.error ? (
              <p className="py-4 text-center text-sm text-amber-700">
                Roster unavailable ({roster.error}).
              </p>
            ) : students.length === 0 ? (
              <p className="py-4 text-center text-sm text-text-secondary">
                No students are on this class roster yet.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {students.map((s) => {
                  const current = marks[s.id];
                  return (
                    <li key={s.id} className="flex flex-wrap items-center gap-3 py-2">
                      <span className="w-24 shrink-0 font-mono text-xs text-text-secondary">
                        {s.roll ?? "—"}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm text-text-primary">
                        {s.name}
                      </span>
                      <div className="flex gap-1">
                        {MARKS.map((m) => (
                          <button
                            key={m.value}
                            type="button"
                            aria-pressed={current === m.value}
                            onClick={() =>
                              setMarks((prev) => ({ ...prev, [s.id]: m.value }))
                            }
                            className={
                              "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors " +
                              (current === m.value
                                ? m.variant === "success"
                                  ? "border-emerald-500 bg-emerald-500 text-white"
                                  : m.variant === "error"
                                    ? "border-rose-500 bg-rose-500 text-white"
                                    : "border-amber-500 bg-amber-500 text-white"
                                : "border-border text-text-secondary hover:bg-surface-2")
                            }
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      )}      <DrillDownNav links={ [
  { href: "/faculty", label: "Home" },
] } />

    </div>
  );
}

export default function TakeAttendancePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-text-secondary">
          Loading…
        </div>
      }
    >
      <TakeAttendance />
    </Suspense>
  );
}