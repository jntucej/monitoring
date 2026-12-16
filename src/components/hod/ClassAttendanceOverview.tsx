"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useApiResource } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import {
  Users, CheckCircle2, XCircle, Clock, AlertTriangle,
  Search, ArrowRight, BarChart3, CalendarDays, Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ClassInfo {
  id: string;
  name: string;
  year: number;
  section: string;
  department: string;
  room: string | null;
  teacherId: string | null;
  teacherName: string | null;
}

interface RosterStudent {
  id: string;
  name: string;
  roll: string;
  year: number | null;
  section: string | null;
  hostelBlock: string | null;
  present: number;
  absent: number;
  late: number;
  totalClasses: number;
  attendanceRate: number | null;
  todayStatus: "present" | "absent" | "late" | "none";
  riskLevel: "ok" | "warn" | "critical";
  leaveCovered?: boolean;
}

interface Summary {
  total: number;
  present: number;
  absent: number;
  late: number;
  notMarked: number;
  atRisk: number;
  averageRate: number | null;
  leaveCoveredToday?: number;
}

interface Response {
  success: boolean;
  data: { class: ClassInfo; students: RosterStudent[]; summary: Summary };
}

type StatusFilter = "all" | "present" | "absent" | "late" | "none" | "at-risk";

const STATUS_META: Record<
  RosterStudent["todayStatus"],
  { label: string; cls: string; icon: React.ReactNode }
> = {
  present: {
    label: "Present",
    cls: "border-action-success/25 bg-action-success/10 text-action-success",
    icon: <CheckCircle2 className="size-3" aria-hidden="true" />,
  },
  absent: {
    label: "Absent",
    cls: "border-action-danger/25 bg-action-danger/10 text-action-danger",
    icon: <XCircle className="size-3" aria-hidden="true" />,
  },
  late: {
    label: "Late",
    cls: "border-action-warning/25 bg-action-warning/10 text-action-warning",
    icon: <Clock className="size-3" aria-hidden="true" />,
  },
  none: {
    label: "Not marked",
    cls: "border-border bg-bg-elevated text-text-muted",
    icon: <AlertTriangle className="size-3" aria-hidden="true" />,
  },
};

function riskBadge(risk: RosterStudent["riskLevel"]) {
  const cls =
    risk === "critical"
      ? "border-action-danger/25 bg-action-danger/10 text-action-danger"
      : risk === "warn"
        ? "border-action-warning/25 bg-action-warning/10 text-action-warning"
        : "border-action-success/25 bg-action-success/10 text-action-success";
  const label = risk === "critical" ? "At risk" : risk === "warn" ? "Watch" : "On track";
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold", cls)}>
      {label}
    </span>
  );
}

export function ClassAttendanceOverview({ classId }: { classId: string }) {
  const { data, loading, error, refresh } = useApiResource<Response>(
    `/api/hod/classes/${encodeURIComponent(classId)}/attendance`,
    { ttlMs: 30_000 },
  );

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");

  const cls = data?.data?.class;
  const students = useMemo(() => data?.data?.students ?? [], [data]);
  const summary = data?.data?.summary;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (q && !`${s.name} ${s.roll}`.toLowerCase().includes(q)) return false;
      if (statusFilter === "at-risk") return s.riskLevel !== "ok";
      if (statusFilter === "all") return true;
      return s.todayStatus === statusFilter;
    });
  }, [students, statusFilter, search]);

  const filters: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: summary?.total ?? 0 },
    { id: "present", label: "Present", count: summary?.present ?? 0 },
    { id: "absent", label: "Absent", count: summary?.absent ?? 0 },
    { id: "late", label: "Late", count: summary?.late ?? 0 },
    { id: "none", label: "Not marked", count: summary?.notMarked ?? 0 },
    { id: "at-risk", label: "At risk", count: summary?.atRisk ?? 0 },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-4 px-4 py-5 sm:px-6 sm:py-6">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose={`Attendance overview for ${cls?.name ?? "this class"} — today's live status and 30-day attendance rate for every student.`}
        why="Drill into a class to see exactly who attended today, who is at risk, and each student's cumulative rate before exam eligibility."
        contextLabel={cls ? `${cls.name} · ${cls.teacherName ?? "No class teacher"}` : "Class attendance"}
        statusTone={(summary?.atRisk ?? 0) > 0 ? "warn" : "ok"}
        statusSummary={
          summary
            ? `${summary.present} present · ${summary.absent} absent · ${summary.late} late · ${summary.notMarked} not marked · avg ${summary.averageRate ?? "—"}%`
            : "Loading attendance…"
        }
        primaryAction={{ label: "All Classes", href: "/hod/classes" }}
        secondaryActions={[
          { label: "Student Directory", href: "/hod/students" },
          { label: "Attendance & Perf", href: "/hod/attendance" },
        ]}
      />

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="surface-card min-w-0 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-text-muted">
            <Users className="size-3.5" aria-hidden="true" /> Roster
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-text-primary">{summary?.total ?? 0}</div>
        </div>
        <div className="surface-card min-w-0 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-text-muted">
            <CheckCircle2 className="size-3.5 text-action-success" aria-hidden="true" /> Present today
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-action-success">{summary?.present ?? 0}</div>
        </div>
        <div className="surface-card min-w-0 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-text-muted">
            <BarChart3 className="size-3.5 text-action-info" aria-hidden="true" /> 30-day avg
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-action-info">
            {summary?.averageRate != null ? `${summary.averageRate}%` : "—"}
          </div>
        </div>
        <div className="surface-card min-w-0 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-text-muted">
            <AlertTriangle className="size-3.5 text-action-danger" aria-hidden="true" /> At risk (&lt;75%)
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-action-danger">{summary?.atRisk ?? 0}</div>
        </div>
        {summary && (summary.leaveCoveredToday ?? 0) > 0 && (
          <div className="surface-card col-span-2 min-w-0 p-4 md:col-span-4">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-text-muted">
              <AlertTriangle className="size-3.5 text-action-warning" aria-hidden="true" /> Absences covered by approved hostel leave
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-action-warning">{summary.leaveCoveredToday ?? 0}</div>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter roster">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={statusFilter === f.id}
              onClick={() => setStatusFilter(f.id)}
              className={cn(
                "min-h-11 rounded-lg px-3 text-sm font-semibold transition-colors sm:min-h-9 sm:text-xs",
                statusFilter === f.id
                  ? "bg-action-primary text-white"
                  : "border border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
              )}
            >
              {f.label} ({f.count})
            </button>
          ))}
        </div>
        <div className="relative min-w-0 flex-1 sm:min-w-[180px] sm:max-w-xs sm:ml-auto">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
          <input
            className="min-h-11 w-full rounded-lg border border-border bg-bg-surface pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or roll…"
            aria-label="Search students"
          />
        </div>
        <button
          type="button"
          onClick={() => refresh()}
          className="min-h-11 rounded-lg border border-border bg-bg-surface px-3 text-sm font-semibold text-text-primary hover:bg-bg-elevated"
        >
          Refresh
        </button>
      </div>

      {/* Roster */}
      <section className="surface-card min-w-0 overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <CalendarDays className="size-4 text-action-primary" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-text-primary">Roster ({filtered.length})</h2>
        </div>

        {loading && students.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-text-muted" role="status">
            <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Loading attendance…
          </div>
        ) : error ? (
          <div role="alert" className="m-4 rounded-xl border border-action-danger/25 bg-action-danger/10 p-3 text-sm text-action-danger">
            Failed to load attendance. {error}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-text-muted">No students match this filter.</div>
        ) : (
          <>
            {/* Mobile card list */}
            <ul className="divide-y divide-border md:hidden">
              {filtered.map((s) => {
                const meta = STATUS_META[s.todayStatus];
                return (
                  <li key={s.id} className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-text-primary">
                          {s.name}
                          {s.hostelBlock && (
                            <span className="ml-1 text-[10px] font-normal text-text-muted">· {s.hostelBlock}</span>
                          )}
                        </p>
                        <p className="font-mono text-xs text-text-muted">{s.roll}</p>
                      </div>
                      <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold", meta.cls)}>
                        {meta.icon}
                        {meta.label}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <p className="text-text-muted">P / A / L</p>
                        <p className="font-semibold tabular-nums text-text-secondary">
                          {s.present}/{s.absent}/{s.late}
                        </p>
                      </div>
                      <div>
                        <p className="text-text-muted">30-day rate</p>
                        <p
                          className={cn(
                            "font-bold tabular-nums",
                            s.attendanceRate != null && s.attendanceRate < 75
                              ? "text-action-danger"
                              : "text-action-success",
                          )}
                        >
                          {s.attendanceRate != null ? `${s.attendanceRate}%` : "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-text-muted">Risk</p>
                        {riskBadge(s.riskLevel)}
                      </div>
                    </div>
                    <Link
                      href={`/hod/students/${encodeURIComponent(s.id)}`}
                      className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-lg border border-border bg-bg-surface px-3 text-sm font-semibold text-action-info hover:bg-bg-elevated"
                    >
                      View student <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[680px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-bg-elevated/60">
                    <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-text-muted">Student</th>
                    <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-text-muted">Roll</th>
                    <th className="px-3 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-text-muted">Today</th>
                    <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-text-muted">P / A / L</th>
                    <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-text-muted">30-day rate</th>
                    <th className="px-3 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-text-muted">Risk</th>
                    <th className="px-3 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-text-muted">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s) => {
                    const meta = STATUS_META[s.todayStatus];
                    return (
                      <tr key={s.id} className="border-b border-border last:border-b-0 hover:bg-bg-elevated/40">
                        <td className="px-3 py-3 font-semibold text-text-primary">
                          {s.name}
                          {s.hostelBlock && (
                            <span className="ml-1 text-[10px] font-normal text-text-muted">· {s.hostelBlock}</span>
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono text-xs text-text-muted">{s.roll}</td>
                        <td className="px-3 py-3 text-center">
                          <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold", meta.cls)}>
                            {meta.icon}
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-text-muted">
                          {s.present}/{s.absent}/{s.late}
                        </td>
                        <td
                          className={cn(
                            "px-3 py-3 text-right font-bold tabular-nums",
                            s.attendanceRate != null && s.attendanceRate < 75
                              ? "text-action-danger"
                              : "text-action-success",
                          )}
                        >
                          {s.attendanceRate != null ? `${s.attendanceRate}%` : "—"}
                        </td>
                        <td className="px-3 py-3 text-center">{riskBadge(s.riskLevel)}</td>
                        <td className="px-3 py-3 text-center">
                          <Link
                            href={`/hod/students/${encodeURIComponent(s.id)}`}
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-action-info hover:bg-action-info/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                          >
                            View <ArrowRight className="size-3.5" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
