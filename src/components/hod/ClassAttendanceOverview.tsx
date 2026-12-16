"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useApiResource } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Users, CheckCircle2, XCircle, Clock, AlertTriangle,
  Search, ArrowRight, BarChart3, CalendarDays,
} from "lucide-react";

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
    cls: "bg-emerald-100 text-emerald-700",
    icon: <CheckCircle2 className="h-3 w-3" />,
  },
  absent: {
    label: "Absent",
    cls: "bg-rose-100 text-rose-700",
    icon: <XCircle className="h-3 w-3" />,
  },
  late: {
    label: "Late",
    cls: "bg-amber-100 text-amber-700",
    icon: <Clock className="h-3 w-3" />,
  },
  none: {
    label: "Not marked",
    cls: "bg-slate-100 text-slate-600",
    icon: <AlertTriangle className="h-3 w-3" />,
  },
};

function riskBadge(risk: RosterStudent["riskLevel"]) {
  if (risk === "critical") return <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">At risk</span>;
  if (risk === "warn") return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">Watch</span>;
  return <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">On track</span>;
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

  const tabs: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: summary?.total ?? 0 },
    { id: "present", label: "Present", count: summary?.present ?? 0 },
    { id: "absent", label: "Absent", count: summary?.absent ?? 0 },
    { id: "late", label: "Late", count: summary?.late ?? 0 },
    { id: "none", label: "Not marked", count: summary?.notMarked ?? 0 },
    { id: "at-risk", label: "At risk", count: summary?.atRisk ?? 0 },
  ];

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose={`Attendance overview for ${cls?.name ?? "this class"} — today's live status and 30-day attendance rate for every student.`}
        why="Drill into a class to see exactly who attended today, who is at risk, and each student's cumulative rate before exam eligibility."
        contextLabel={cls ? `${cls.name} · ${cls.teacherName ?? "No class teacher"}` : "Class attendance"}
        statusTone={
          (summary?.atRisk ?? 0) > 0 ? "warn" : "ok"
        }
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
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-3">
          <div className="text-xs text-text-muted flex items-center gap-1">
            <Users className="h-3 w-3" /> Roster
          </div>
          <div className="text-2xl font-bold">{summary?.total ?? 0}</div>
        </Card>
        <Card className="p-3">
          <div className="text-xs text-text-muted flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Present today
          </div>
          <div className="text-2xl font-bold text-emerald-600">{summary?.present ?? 0}</div>
        </Card>
        <Card className="p-3">
          <div className="text-xs text-text-muted flex items-center gap-1">
            <BarChart3 className="h-3 w-3" /> 30-day avg
          </div>
          <div className="text-2xl font-bold text-indigo-600">
            {summary?.averageRate != null ? `${summary.averageRate}%` : "—"}
          </div>
        </Card>
        {summary && (summary.leaveCoveredToday ?? 0) > 0 && (
          <Card className="p-3">
            <div className="text-xs text-text-muted flex items-center gap-1">
              <AlertTriangle className="h-3 w-3 text-amber-600" /> Absences covered by approved hostel leave
            </div>
            <div className="text-2xl font-bold text-amber-600">{summary.leaveCoveredToday ?? 0}</div>
          </Card>
        )}
        <Card className="p-3">
          <div className="text-xs text-text-muted flex items-center gap-1">
            <AlertTriangle className="h-3 w-3 text-rose-600" /> At risk (&lt;75%)
          </div>
          <div className="text-2xl font-bold text-rose-600">{summary?.atRisk ?? 0}</div>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                statusFilter === tab.id
                  ? "bg-indigo-600 text-white"
                  : "bg-bg-elevated text-text-secondary hover:text-text-primary"
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>
        <div className="relative flex-1 min-w-[180px] max-w-xs ml-auto">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-muted" />
          <input
            className="w-full rounded border border-input bg-input pl-7 pr-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or roll…"
          />
        </div>
        <button
          type="button"
          onClick={() => refresh()}
          className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-text-primary hover:bg-bg-elevated"
        >
          Refresh
        </button>
      </div>

      {/* Roster table */}
      <Card className="overflow-x-auto">
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <CalendarDays className="h-4 w-4" />
            Roster ({filtered.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading && students.length === 0 ? (
            <div className="text-xs text-text-muted p-4">Loading attendance…</div>
          ) : error ? (
            <div className="text-xs text-rose-600 p-4">Failed to load attendance. {error}</div>
          ) : filtered.length === 0 ? (
            <div className="text-xs text-text-muted p-4">No students match this filter.</div>
          ) : (
            <table className="w-full text-xs border-collapse min-w-[640px]">
              <thead>
                <tr>
                  <th className="border border-border bg-surface p-2 text-left font-semibold">Student</th>
                  <th className="border border-border bg-surface p-2 text-left font-semibold">Roll</th>
                  <th className="border border-border bg-surface p-2 text-center font-semibold">Today</th>
                  <th className="border border-border bg-surface p-2 text-right font-semibold">P / A / L</th>
                  <th className="border border-border bg-surface p-2 text-right font-semibold">30-day rate</th>
                  <th className="border border-border bg-surface p-2 text-center font-semibold">Risk</th>
                  <th className="border border-border bg-surface p-2 text-center font-semibold">Detail</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => {
                  const meta = STATUS_META[s.todayStatus];
                  return (
                    <tr key={s.id} className="hover:bg-bg-elevated/30">
                      <td className="border border-border p-2 font-medium">
                        {s.name}
                        {s.hostelBlock && (
                          <span className="ml-1 text-[10px] text-text-muted">· {s.hostelBlock}</span>
                        )}
                      </td>
                      <td className="border border-border p-2 text-text-muted font-mono">{s.roll}</td>
                      <td className="border border-border p-2 text-center">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.cls}`}>
                          {meta.icon}
                          {meta.label}
                        </span>
                      </td>
                      <td className="border border-border p-2 text-right text-text-muted">
                        {s.present}/{s.absent}/{s.late}
                      </td>
                      <td
                        className={`border border-border p-2 text-right font-bold ${
                          s.attendanceRate != null && s.attendanceRate < 75
                            ? "text-rose-600"
                            : "text-emerald-600"
                        }`}
                      >
                        {s.attendanceRate != null ? `${s.attendanceRate}%` : "—"}
                      </td>
                      <td className="border border-border p-2 text-center">{riskBadge(s.riskLevel)}</td>
                      <td className="border border-border p-2 text-center">
                        <Link
                          href={`/hod/students/${encodeURIComponent(s.id)}`}
                          className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                        >
                          View <ArrowRight className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
