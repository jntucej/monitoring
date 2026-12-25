"use client";

import { useMemo, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { CardDiv } from "@/components/dashboard/dashboard-shared";
import { CheckCircle2, Calendar, Clock, Users, Star, Pencil, AlertCircle, Settings } from "lucide-react";
import Link from "next/link";

interface ScheduleRow {
  id: string;
  subject: string;
  section: string;
  room: string | null;
  startsAt: string;
  endsAt: string;
  marked: boolean;
  dayOfWeek?: number; // 0=Sun..6=Sat
  periodNumber?: number;
  facultyName?: string;
  attendanceCount?: number;
  totalStudents?: number;
  completionStatus?: "scheduled" | "confirmed" | "completed" | "cancelled" | "substituted";
  reviewRating?: number | null;
  reviewCompleted?: boolean;
}

interface ScheduleResponse {
  success: boolean;
  data: { schedule: ScheduleRow[] };
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8];

function statusBadge(s?: ScheduleRow["completionStatus"]) {
  const map: Record<string, { label: string; cls: string }> = {
    scheduled: { label: "Scheduled", cls: "bg-slate-100 text-slate-700" },
    confirmed: { label: "Confirmed", cls: "bg-blue-100 text-blue-700" },
    completed: { label: "Completed", cls: "bg-emerald-100 text-emerald-700" },
    cancelled: { label: "Cancelled", cls: "bg-rose-100 text-rose-700" },
    substituted: { label: "Substituted", cls: "bg-amber-100 text-amber-700" },
  };
  const m = s ? map[s] ?? map.scheduled : map.scheduled;
  return <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${m.cls}`}>{m.label}</span>;
}

export function DepartmentSchedule() {
  const { data, loading, refresh } = useApiResource<ScheduleResponse>("/api/hod/schedule", { ttlMs: 30_000 });

  const rows = Array.isArray(data?.data?.schedule) ? data.data.schedule : [];

  // Group rows by section/class
  const classes = useMemo(() => {
    const m = new Map<string, ScheduleRow[]>();
    for (const r of rows) {
      const key = r.section ?? "Unknown";
      const arr = m.get(key) ?? [];
      arr.push(r);
      m.set(key, arr);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [rows]);

  const [selectedClass, setSelectedClass] = useState<string | null>(null);
  const activeClass = selectedClass ?? classes[0]?.[0] ?? null;

  // Build a weekly grid for the active class
  const grid = useMemo(() => {
    const g = new Map<string, ScheduleRow>();
    const classRows = classes.find(([k]) => k === activeClass)?.[1] ?? [];
    for (const r of classRows) {
      const d = r.dayOfWeek ?? 1;
      const p = r.periodNumber ?? 1;
      g.set(`${d}-${p}`, r);
    }
    return g;
  }, [classes, activeClass]);

  const [selected, setSelected] = useState<ScheduleRow | null>(null);

  // Summary metrics (overall, not per-class)
  const totalPeriods = rows.length;
  const completed = rows.filter((r) => r.completionStatus === "completed").length;
  const rated = rows.filter((r) => r.reviewCompleted).length;
  const avgRating =
    rows.filter((r) => r.reviewRating != null).reduce((a, r) => a + (r.reviewRating ?? 0), 0) /
    Math.max(1, rows.filter((r) => r.reviewRating != null).length);

  const classRows = useMemo(() => classes.find(([k]) => k === activeClass)?.[1] ?? [], [classes, activeClass]);

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="Manage the department timetable: view weekly schedule, period attendance, completion & review status, and override classes."
        why="A single schedule view lets the HOD see every period across the week, who taught it, how many attended, and whether it was reviewed."
        contextLabel="Department Schedule"
        statusTone="info"
        statusSummary={`${totalPeriods} periods · ${completed} completed · ${rated} reviewed`}
        primaryAction={{ label: "Today Overview", href: "/hod/home" }}
        secondaryActions={[
          { label: "Classes", href: "/hod/classes" },
          { label: "Faculty", href: "/hod/faculty/directory" },
        ]}
      />

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <CardDiv className="p-3">
          <div className="text-xs text-text-muted">Total Periods</div>
          <div className="text-2xl font-bold">{totalPeriods}</div>
        </CardDiv>
        <CardDiv className="p-3">
          <div className="text-xs text-text-muted">Completed</div>
          <div className="text-2xl font-bold text-emerald-600">{completed}</div>
        </CardDiv>
        <CardDiv className="p-3">
          <div className="text-xs text-text-muted">Reviewed</div>
          <div className="text-2xl font-bold text-indigo-600">{rated}</div>
        </CardDiv>
        <CardDiv className="p-3">
          <div className="text-xs text-text-muted">Avg Rating</div>
          <div className="text-2xl font-bold text-amber-600">{rated ? avgRating.toFixed(1) : "—"}</div>
        </CardDiv>
      </div>

      {/* Class selector tabs + Configure button */}
      <div className="flex flex-wrap items-center gap-1.5">
        {classes.map(([sec]) => (
          <button
            key={sec}
            onClick={() => setSelectedClass(sec)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              sec === activeClass ? "bg-indigo-600 text-white" : "bg-bg-elevated text-text-secondary hover:text-text-primary"
            }`}
          >
            {sec}
          </button>
        ))}
        <div className="ml-auto">
          <button
            type="button"
            onClick={() => {
              const classRow = classes.find(([sec]) => sec === activeClass)?.[1]?.find((r) => r.id);
              if (classRow?.id) {
                window.location.href = `/hod/classes/${encodeURIComponent(classRow.id)}/timetable`;
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            disabled={!classes.find(([sec]) => sec === activeClass)?.[1]?.find((r) => r.id)}
          >
            <Settings className="h-3.5 w-3.5" /> Configure {activeClass} Timetable
          </button>
        </div>
      </div>

      {/* Weekly grid */}
      <CardDiv className="p-4 overflow-x-auto">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Calendar className="h-4 w-4" /> Weekly Timetable — {activeClass}
          </h2>
          <button type="button" onClick={() => refresh()} className="text-xs text-indigo-600 hover:underline">
            Refresh
          </button>
        </div>
        {loading && rows.length === 0 ? (
          <div className="text-sm text-text-muted py-8 text-center">Loading schedule…</div>
        ) : classRows.length === 0 ? (
          <div className="text-sm text-text-muted py-8 text-center">No scheduled periods for {activeClass}.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="text-xs border-collapse min-w-[640px]">
              <thead>
                <tr>
                  <th className="border border-border bg-surface p-2 text-left font-semibold w-10">P</th>
                  {DAYS.map((d) => (
                    <th key={d} className="border border-border bg-surface p-2 text-center font-semibold w-24">{d}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PERIODS.map((p) => (
                  <tr key={p}>
                    <td className="border border-border bg-surface p-2 font-semibold text-center">P{p}</td>
                    {DAYS.map((d, di) => {
                      const cell = grid.get(`${di}-${p}`);
                      return (
                        <td key={di} className="border border-border p-1 align-top min-w-[120px]">
                          {cell ? (
                          <button
                            type="button"
                            onClick={() => setSelected(cell)}
                            className="w-full text-left hover:bg-bg-elevated/50 rounded p-1 transition-colors"
                          >
                          <div className="space-y-1">
                            <div className="font-semibold truncate">{cell.subject}</div>
                            <div className="text-text-muted truncate">{cell.section}</div>
                            {cell.room && <div className="text-text-muted truncate">Room {cell.room}</div>}
                            {cell.facultyName && <div className="text-text-muted truncate">{cell.facultyName}</div>}
                            <div className="flex items-center gap-1">
                              <Clock className="h-3 w-3 text-text-muted" />
                              <span className="text-text-muted">{cell.startsAt}–{cell.endsAt}</span>
                            </div>
                            {cell.attendanceCount != null && cell.totalStudents != null && (
                              <div className="flex items-center gap-1">
                                <Users className="h-3 w-3 text-text-muted" />
                                <span className="text-text-muted">{cell.attendanceCount}/{cell.totalStudents}</span>
                              </div>
                            )}
                            <div className="flex items-center gap-1">
                              {statusBadge(cell.completionStatus)}
                              {cell.reviewRating != null && (
                                <span className="flex items-center gap-0.5 text-amber-600">
                                  <Star className="h-3 w-3 fill-amber-400" /> {cell.reviewRating.toFixed(1)}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              className="text-[10px] text-indigo-600 hover:underline flex items-center gap-0.5"
                              title="Manage / override this period"
                            >
                              <Pencil className="h-2.5 w-2.5" /> Manage
                            </button>
                          </div>
                        </button>
                        ) : (
                          <div className="text-text-muted text-center py-2">—</div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </CardDiv>

      {/* Period detail list */}
      <CardDiv className="p-4">
        <h2 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <AlertCircle className="h-4 w-4" /> Period Details & Reviews — {activeClass}
        </h2>
        {classRows.length === 0 ? (
          <div className="text-sm text-text-muted">No periods to review for {activeClass}.</div>
        ) : (
          <div className="space-y-2">
            {classRows.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 p-2 rounded-lg border border-border">
                <div className="min-w-0">
                  <div className="font-medium truncate">{r.subject} · {r.section}</div>
                  <div className="text-xs text-text-muted truncate">
                    {r.startsAt}–{r.endsAt} · Room {r.room ?? "—"} · {r.facultyName ?? "—"}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {r.attendanceCount != null && r.totalStudents != null && (
                    <span className="text-xs text-text-muted">{r.attendanceCount}/{r.totalStudents} attended</span>
                  )}
                  {statusBadge(r.completionStatus)}
                  {r.reviewCompleted ? (
                    <span className="text-xs text-emerald-600 flex items-center gap-0.5">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Reviewed
                    </span>
                  ) : (
                    <span className="text-xs text-text-muted">Pending review</span>
                  )}
                  <Link
                    href={`/class-sessions/${encodeURIComponent(r.id)}`}
                    className="text-xs font-semibold text-action-primary hover:underline"
                  >
                    Session detail →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardDiv>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setSelected(null)}>
          <div className="bg-surface rounded-xl p-6 max-w-md w-full mx-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">{selected.subject}</h3>
              <button type="button" onClick={() => setSelected(null)} className="text-text-muted hover:text-text-primary">✕</button>
            </div>
            <div className="text-xs text-text-muted">
              {selected.section} · Room {selected.room ?? "—"} · {selected.startsAt}–{selected.endsAt}
            </div>
            {selected.facultyName && <div className="text-xs text-text-muted">Faculty: {selected.facultyName}</div>}
            <div className="flex items-center gap-2">
              {statusBadge(selected.completionStatus)}
              {selected.reviewRating != null && (
                <span className="flex items-center gap-0.5 text-amber-600 text-sm">
                  <Star className="h-3.5 w-3.5 fill-amber-400" /> {selected.reviewRating.toFixed(1)}
                </span>
              )}
            </div>
            {selected.attendanceCount != null && selected.totalStudents != null && (
              <div className="rounded-lg border border-border p-3">
                <div className="text-xs text-text-muted">Attendance</div>
                <div className="text-xl font-bold">
                  {selected.attendanceCount} / {selected.totalStudents}
                </div>
                <div className="h-2 bg-bg-elevated rounded-full overflow-hidden mt-1">
                  <div className="h-full bg-indigo-600" style={{ width: `${Math.round((selected.attendanceCount / Math.max(1, selected.totalStudents)) * 100)}%` }} />
                </div>
              </div>
            )}
            <div className="flex gap-2">
              <Link href={`/class-sessions/${encodeURIComponent(selected.id)}`} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs text-white hover:bg-indigo-700">
                Session detail
              </Link>
              <a href="/hod/class-reviews" className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-text-primary hover:bg-bg-elevated">
                Class reviews
              </a>
              <a href="/hod/classes" className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-text-primary hover:bg-bg-elevated">
                Class details
              </a>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="w-full rounded-lg bg-bg-elevated px-4 py-2 text-sm text-text-secondary hover:bg-bg-elevated/80"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
