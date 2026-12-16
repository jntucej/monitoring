"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useState, useMemo } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PresenceKpiStrip } from "@/components/presence/PresenceKpiStrip";
import { Search, TrendingDown, TrendingUp, Users, BarChart3, AlertTriangle, Loader2 } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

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

type RoleFilter = "student" | "faculty";

function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
        status === "ACTIVE"
          ? "border-action-success/25 bg-action-success/10 text-action-success"
          : status === "SUSPENDED"
            ? "border-action-danger/25 bg-action-danger/10 text-action-danger"
            : "border-border bg-bg-elevated text-text-muted",
      )}
    >
      {status}
    </span>
  );
}

function attendanceTone(rate: number | null) {
  if (rate == null) return "text-text-muted";
  return rate < 75 ? "text-action-danger" : "text-action-success";
}

export function HodAttendancePerformance() {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("student");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"attendance" | "performance">("attendance");

  const { data, loading, error } = useApiResource<{ data: { members: Member[] } }>(
    `/api/hod/attendance/performance?role=${roleFilter}&search=${encodeURIComponent(search.trim())}&sortBy=${sortBy}`,
    { ttlMs: 30_000 },
  );

  const members = useMemo(() => data?.data?.members ?? [], [data]);

  const lowAttendance = members.filter((m) => m.attendanceRate != null && m.attendanceRate < 75).length;
  const suspended = members.filter((m) => m.status === "SUSPENDED").length;
  const avgAttendance = members.length > 0
    ? (members.reduce((a, m) => a + (m.attendanceRate ?? 0), 0) / members.length).toFixed(1)
    : "—";

  const filters: Array<{ id: RoleFilter; label: string }> = [
    { id: "student", label: "Students" },
    { id: "faculty", label: "Faculty" },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-4 px-4 py-5 sm:px-6 sm:py-6">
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
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="surface-card min-w-0 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-text-muted">
            <Users className="size-3.5" aria-hidden="true" /> Total Members
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-text-primary">{members.length}</div>
        </div>
        <div className="surface-card min-w-0 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-text-muted">
            <TrendingDown className="size-3.5 text-action-danger" aria-hidden="true" /> At-Risk (&lt;75%)
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-action-danger">{lowAttendance}</div>
        </div>
        <div className="surface-card min-w-0 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-text-muted">
            <BarChart3 className="size-3.5 text-action-info" aria-hidden="true" /> Avg Attendance
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-action-info">{avgAttendance}%</div>
        </div>
        <div className="surface-card min-w-0 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-text-muted">
            <AlertTriangle className="size-3.5 text-action-warning" aria-hidden="true" /> Suspended
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-action-warning">{suspended}</div>
        </div>
      </div>

      {/* Role filter + search + sort */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="flex gap-1 rounded-xl border border-border bg-bg-elevated p-1" role="group" aria-label="Member type">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={roleFilter === f.id}
              onClick={() => setRoleFilter(f.id)}
              className={cn(
                "min-h-11 flex-1 rounded-lg px-4 text-sm font-semibold transition-colors sm:min-h-9 sm:flex-none sm:text-xs",
                roleFilter === f.id
                  ? "bg-action-primary text-white"
                  : "text-text-secondary hover:bg-bg-surface hover:text-text-primary",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative min-w-0 flex-1 sm:min-w-[180px] sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
          <input
            className="min-h-11 w-full rounded-lg border border-border bg-bg-surface pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or roll…"
            aria-label="Search members"
          />
        </div>
        <button
          type="button"
          onClick={() => setSortBy((s) => (s === "attendance" ? "performance" : "attendance"))}
          className="min-h-11 rounded-lg border border-border bg-bg-surface px-3 text-sm font-semibold text-text-primary hover:bg-bg-elevated"
        >
          Sort by: {sortBy}
        </button>
      </div>

      {/* Member table */}
      <section className="surface-card min-w-0 overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-text-primary">Members ({members.length})</h2>
        </div>

        {loading && members.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-text-muted" role="status">
            <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Loading members…
          </div>
        ) : error ? (
          <div role="alert" className="m-4 rounded-xl border border-action-danger/25 bg-action-danger/10 p-3 text-sm text-action-danger">
            Failed to load attendance performance. {error}
          </div>
        ) : members.length === 0 ? (
          <div className="py-10 text-center text-sm text-text-muted">No members found.</div>
        ) : (
          <>
            {/* Mobile card list */}
            <ul className="divide-y divide-border md:hidden">
              {members.map((m) => (
                <li key={m.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-text-primary">{m.name}</p>
                      <p className="text-xs text-text-muted">
                        {m.roll} · {m.year ? `Y${m.year}·${m.section ?? "—"}` : m.department ?? "—"}
                      </p>
                    </div>
                    <StatusPill status={m.status} />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-text-muted">Attendance</p>
                      <p className={cn("font-bold tabular-nums", attendanceTone(m.attendanceRate))}>
                        {m.attendanceRate != null ? `${m.attendanceRate}%` : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-text-muted">P/A/L</p>
                      <p className="font-semibold tabular-nums text-text-secondary">
                        {m.present}/{m.absent}/{m.late}
                      </p>
                    </div>
                    {roleFilter === "faculty" && (
                      <div>
                        <p className="text-text-muted">Reviews</p>
                        <p className="font-semibold tabular-nums text-action-warning">
                          {m.avgReviewRating != null ? m.avgReviewRating.toFixed(1) : "—"}
                          <span className="text-text-muted"> ({m.reviewCount})</span>
                        </p>
                      </div>
                    )}
                  </div>
                  <Link
                    href={`/hod/member/${encodeURIComponent(m.id)}`}
                    className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-border bg-bg-surface px-3 text-sm font-semibold text-action-info hover:bg-bg-elevated"
                  >
                    View member
                  </Link>
                </li>
              ))}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[680px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-bg-elevated/60">
                    <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-text-muted">Name</th>
                    <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-text-muted">Roll</th>
                    <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-text-muted">Section</th>
                    <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-text-muted">Attendance</th>
                    <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-text-muted">P/A/L</th>
                    {roleFilter === "faculty" && (
                      <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-text-muted">Reviews</th>
                    )}
                    <th className="px-3 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-text-muted">Status</th>
                    <th className="px-3 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-text-muted">Drill</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.id} className="border-b border-border last:border-b-0 hover:bg-bg-elevated/40">
                      <td className="px-3 py-3 font-semibold text-text-primary">{m.name}</td>
                      <td className="px-3 py-3 font-mono text-xs text-text-muted">{m.roll}</td>
                      <td className="px-3 py-3 text-text-muted">
                        {m.year ? `Y${m.year}·${m.section ?? "—"}` : "—"}
                      </td>
                      <td className={cn("px-3 py-3 text-right font-bold tabular-nums", attendanceTone(m.attendanceRate))}>
                        {m.attendanceRate != null ? `${m.attendanceRate}%` : "—"}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-text-muted">
                        {m.present}/{m.absent}/{m.late}
                      </td>
                      {roleFilter === "faculty" && (
                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-action-warning">
                          {m.avgReviewRating != null ? m.avgReviewRating.toFixed(1) : "—"}
                          <span className="text-text-muted"> ({m.reviewCount})</span>
                        </td>
                      )}
                      <td className="px-3 py-3 text-center">
                        <StatusPill status={m.status} />
                      </td>
                      <td className="px-3 py-3 text-center">
                        <Link
                          href={`/hod/member/${encodeURIComponent(m.id)}`}
                          className="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-semibold text-action-info hover:bg-action-info/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                        >
                          View →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <DrillDownNav links={[
        { href: "/hod/home", label: "Home" },
        { href: "/hod/approvals", label: "Approvals" },
        { href: "/hod/faculty/directory", label: "Faculty" },
        { href: "/hod/students", label: "Students" },
        { href: "/hod/classes", label: "Classes" },
      ]} />
    </div>
  );
}

export default function HodAttendancePerformancePage() {
  return <HodAttendancePerformance />;
}
