"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useState, useMemo } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PresenceKpiStrip } from "@/components/presence/PresenceKpiStrip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Search, TrendingDown, TrendingUp, Users, BarChart3, AlertTriangle } from "lucide-react";
import Link from "next/link";

interface Member {
  id: string;
  name: string;
  roll: string;
  role: string;
  department: string | null;
  year?: number | null;
  section?: string | null;
  totalClasses: number;
  present: number;
  absent: number;
  late: number;
  attendanceRate: number | null;
  avgReviewRating: number | null;
  reviewCount: number;
  status: string;
}

type RoleTab = "student" | "faculty";

export function HodAttendancePerformance() {
  const [role, setRole] = useState<RoleTab>("student");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"attendance" | "performance">("attendance");

  const { data, loading } = useApiResource<{ data: { members: Member[] } }>(
    `/api/hod/attendance/performance?role=${role}&search=${encodeURIComponent(search.trim())}&sortBy=${sortBy}`,
    { ttlMs: 30_000 },
  );

  const members = useMemo(() => data?.data?.members ?? [], [data]);

  const lowAttendance = members.filter((m) => m.attendanceRate != null && m.attendanceRate < 75).length;
  const suspended = members.filter((m) => m.status === "SUSPENDED").length;
  const avgAttendance = members.length > 0
    ? (members.reduce((a, m) => a + (m.attendanceRate ?? 0), 0) / members.length).toFixed(1)
    : "—";

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="View attendance and performance metrics for every member in your department."
        why="Spot underperformers early: attendance < 75% triggers exam risk; faculty review ratings show teaching quality."
        contextLabel="Attendance & Performance"
        statusTone="info"
        statusSummary={`${members.length} members · ${lowAttendance} at-risk · ${suspended} suspended`}
        primaryAction={{ label: "Dashboard", href: "/hod/dashboard" }}
        secondaryActions={[{ label: "Faculty", href: "/hod/faculty/directory" }]}
      />
      <PresenceKpiStrip candidateType="STUDENT" />

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-3">
          <div className="text-xs text-text-muted flex items-center gap-1"><Users className="h-3 w-3" /> Total Members</div>
          <div className="text-2xl font-bold">{members.length}</div>
        </Card>
        <Card className="p-3">
          <div className="text-xs text-text-muted flex items-center gap-1"><TrendingDown className="h-3 w-3 text-rose-600" /> At-Risk (&lt;75%)</div>
          <div className="text-2xl font-bold text-rose-600">{lowAttendance}</div>
        </Card>
        <Card className="p-3">
          <div className="text-xs text-text-muted flex items-center gap-1"><BarChart3 className="h-3 w-3" /> Avg Attendance</div>
          <div className="text-2xl font-bold text-indigo-600">{avgAttendance}%</div>
        </Card>
        <Card className="p-3">
          <div className="text-xs text-text-muted flex items-center gap-1"><AlertTriangle className="h-3 w-3 text-amber-600" /> Suspended</div>
          <div className="text-2xl font-bold text-amber-600">{suspended}</div>
        </Card>
      </div>

      {/* Role tabs + search + sort */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1">
          <button
            onClick={() => setRole("student")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${role === "student" ? "bg-indigo-600 text-white" : "bg-bg-elevated text-text-secondary"}`}
          >
            Students
          </button>
          <button
            onClick={() => setRole("faculty")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${role === "faculty" ? "bg-indigo-600 text-white" : "bg-bg-elevated text-text-secondary"}`}
          >
            Faculty
          </button>
        </div>
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-muted" />
          <input
            className="w-full rounded border border-input bg-input pl-7 pr-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or roll…"
          />
        </div>
        <button
          onClick={() => setSortBy((s) => s === "attendance" ? "performance" : "attendance")}
          className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-text-primary hover:bg-bg-elevated"
        >
          Sort by: {sortBy}
        </button>
      </div>

      {/* Member table */}
      <Card className="overflow-x-auto">
        <CardHeader>
          <CardTitle className="text-sm">Members ({members.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-xs text-text-muted p-4">Loading…</div>
          ) : members.length === 0 ? (
            <div className="text-xs text-text-muted p-4">No members found.</div>
          ) : (
            <table className="w-full text-xs border-collapse min-w-[600px]">
              <thead>
                <tr>
                  <th className="border border-border bg-surface p-2 text-left font-semibold">Name</th>
                  <th className="border border-border bg-surface p-2 text-left font-semibold">Roll</th>
                  <th className="border border-border bg-surface p-2 text-left font-semibold">Section</th>
                  <th className="border border-border bg-surface p-2 text-right font-semibold">Attendance</th>
                  <th className="border border-border bg-surface p-2 text-right font-semibold">P/A/L</th>
                  {role === "faculty" && <th className="border border-border bg-surface p-2 text-right font-semibold">Reviews</th>}
                  <th className="border border-border bg-surface p-2 text-center font-semibold">Status</th>
                  <th className="border border-border bg-surface p-2 text-center font-semibold">Drill</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id} className="hover:bg-bg-elevated/30">
                    <td className="border border-border p-2 font-medium">{m.name}</td>
                    <td className="border border-border p-2 text-text-muted">{m.roll}</td>
                    <td className="border border-border p-2 text-text-muted">
                      {m.year ? `Y${m.year}·${m.section ?? "—"}` : "—"}
                    </td>
                    <td className={`border border-border p-2 text-right font-bold ${
                      m.attendanceRate != null && m.attendanceRate < 75 ? "text-rose-600" : "text-emerald-600"
                    }`}>
                      {m.attendanceRate != null ? `${m.attendanceRate}%` : "—"}
                    </td>
                    <td className="border border-border p-2 text-right text-text-muted">
                      {m.present}/{m.absent}/{m.late}
                    </td>
                    {role === "faculty" && (
                      <td className="border border-border p-2 text-right text-amber-600 font-medium">
                        {m.avgReviewRating != null ? m.avgReviewRating.toFixed(1) : "—"}
                        <span className="text-text-muted"> ({m.reviewCount})</span>
                      </td>
                    )}
                    <td className="border border-border p-2 text-center">
                      <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        m.status === "ACTIVE" ? "bg-emerald-100 text-emerald-700" :
                        m.status === "SUSPENDED" ? "bg-rose-100 text-rose-700" :
                        "bg-slate-100 text-slate-600"
                      }`}>{m.status}</span>
                    </td>
                    <td className="border border-border p-2 text-center">
                      <Link
                        href={`/hod/member/${encodeURIComponent(m.id)}`}
                        className="text-indigo-600 hover:underline text-xs"
                      >
                        View →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    <DrillDownNav links={[
  { href: "/hod/home", label: "Home" },
  { href: "/hod/approvals", label: "Approvals" },
  { href: "/hod/faculty/directory", label: "Faculty" },
  { href: "/hod/students", label: "Students" },
  { href: "/hod/classes", label: "Classes" }
]} />
</div>
  );
}

export default function HodAttendancePerformancePage() {
  return <HodAttendancePerformance />;
}
