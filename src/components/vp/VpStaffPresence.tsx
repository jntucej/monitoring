"use client";

import Link from "next/link";
import {
  ArrowUpRight,
} from "lucide-react";
/**
 * VpStaffPresence — VP view of institutional workforce presence.
 *
 * Consumes the existing /api/principal/staff-attendance endpoint (roles:
 * principal, vice_principal, admin, sysadmin) and surfaces who is IN, who is
 * OUT, and who is ABSENT today, with per-staff details (name, role, department,
 * check-in / check-out times, hours, punctuality) plus department rollups.
 *
 * Self-contained: no shared component between VP and principal pages — each page
 * imports and renders its own copy.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";

type PresenceStatus = "INSIDE" | "OUTSIDE" | "ABSENT";
type Punctuality = "ON_TIME" | "LATE" | "NOT_CHECKED_IN";

interface StaffRecord {
  id: string;
  name: string;
  email: string;
  role: string | null;
  department: string;
  employee_id: string | null;
  designation: string | null;
  staff_category: string | null;
  is_hod: boolean;
  joining_date: string | null;
  status: PresenceStatus;
  punctualityStatus: Punctuality;
  inTime: string | null;
  outTime: string | null;
  totalHoursToday: string;
  totalMinutesToday: number;
}

interface DeptSummary {
  department: string;
  totalFaculty: number;
  presentToday: number;
  currentlyInside: number;
  currentlyOutside: number;
  lateToday: number;
  onTimeToday: number;
  attendanceRate: number;
  avgHoursToday: string;
}

interface StaffAttendanceResp {
  success: boolean;
  summary: {
    totalFaculty: number;
    presentToday: number;
    currentlyInside: number;
    currentlyOutside: number;
    lateArrivals: number;
    absentCount: number;
    overallAttendanceRate: number;
  };
  departmentSummaries: DeptSummary[];
  records: StaffRecord[];
}

const STATUS_STYLES: Record<
  PresenceStatus,
  { bg: string; text: string; dot: string; label: string }
> = {
  INSIDE: {
    bg: "bg-emerald-50/60",
    text: "text-emerald-700",
    dot: "bg-emerald-500",
    label: "Inside",
  },
  OUTSIDE: {
    bg: "bg-amber-50/60",
    text: "text-amber-700",
    dot: "bg-amber-500",
    label: "Outside",
  },
  ABSENT: {
    bg: "bg-rose-50/60",
    text: "text-rose-700",
    dot: "bg-rose-500",
    label: "Absent",
  },
};

const PUNCTUALITY_STYLES: Record<
  Punctuality,
  { bg: string; text: string; label: string }
> = {
  ON_TIME: {
    bg: "bg-emerald-50/60",
    text: "text-emerald-700",
    label: "On time",
  },
  LATE: { bg: "bg-amber-50/60", text: "text-amber-700", label: "Late" },
  NOT_CHECKED_IN: {
    bg: "bg-neutral-50/60",
    text: "text-neutral-700",
    label: "Not checked in",
  },
};

export function VpStaffPresence() {
  const [data, setData] = useState<StaffAttendanceResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deptFilter, setDeptFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/principal/staff-attendance", {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success)
        throw new Error(json?.error ?? `HTTP ${res.status}`);
      setData(json as StaffAttendanceResp);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Failed to load staff attendance",
      );
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const depts = useMemo(
    () => [
      "all",
      ...Array.from(
        new Set((data?.departmentSummaries ?? []).map((d) => d.department)),
      ),
    ],
    [data],
  );

  const records = useMemo(() => {
    if (!data) return [];
    return data.records.filter((r) => {
      if (deptFilter !== "all" && r.department !== deptFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      return true;
    });
  }, [data, deptFilter, statusFilter]);

  const s = data?.summary ?? {
    totalFaculty: 0,
    presentToday: 0,
    currentlyInside: 0,
    currentlyOutside: 0,
    lateArrivals: 0,
    absentCount: 0,
    overallAttendanceRate: 0,
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-text-primary">
            Staff presence — who is in &amp; out
          </h2>
          <p className="text-xs text-text-muted">
            Institutional workforce attendance (faculty, staff, HOD, security,
            operations). <span className="font-medium">Source:</span>{" "}
            /api/principal/staff-attendance
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={load}
            className="rounded-lg border border-border bg-bg-surface px-2 py-1.5 text-xs text-text-primary hover:bg-bg-elevated"
          >
            Refresh
          </button>
        </div>
      </div>

      {loading && (
        <div className="h-48 animate-pulse rounded-xl border border-border bg-bg-surface" />
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-text-error/40 bg-text-error/5 p-3 text-sm text-text-error"
        >
          {error}
        </div>
      )}

      {data && !loading && (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard
              label="Total staff"
              value={s.totalFaculty}
              sublabel="workforce"
              accent="bg-neutral-50 border-neutral-200 text-neutral-700"
            />
            <StatCard
              label="Present today"
              value={s.presentToday}
              sublabel={
                s.absentCount > 0 ? `${s.absentCount} absent` : "all present"
              }
              accent="bg-emerald-50 border-emerald-200 text-emerald-700"
            />
            <StatCard
              label="Inside now"
              value={s.currentlyInside}
              sublabel="checked in"
              accent="bg-emerald-100 border-emerald-200 text-emerald-800"
            />
            <StatCard
              label="Outside now"
              value={s.currentlyOutside}
              sublabel="checked out"
              accent="bg-amber-100 border-amber-200 text-amber-800"
            />
            <StatCard
              label="Late arrivals"
              value={s.lateArrivals}
              sublabel="after 10:00"
              accent="bg-amber-50 border-amber-200 text-amber-700"
            />
            <StatCard
              label="Attendance rate"
              value={`${s.overallAttendanceRate}%`}
              sublabel="today"
              accent="bg-sky-50 border-sky-200 text-sky-700"
            />
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-2">
            <label className="text-[11px] font-medium text-text-secondary uppercase tracking-wider px-2 py-1.5 rounded-lg border border-border bg-bg-surface">
              Department
            </label>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs text-text-primary focus:border-sky-500 focus:outline-none"
            >
              {depts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <label className="text-[11px] font-medium text-text-secondary uppercase tracking-wider px-2 py-1.5 rounded-lg border border-border bg-bg-surface">
              Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs text-text-primary focus:border-sky-500 focus:outline-none"
            >
              <option value="all">All statuses</option>
              <option value="INSIDE">Inside</option>
              <option value="OUTSIDE">Outside</option>
              <option value="ABSENT">Absent</option>
            </select>
          </div>

          {/* Department rollups */}
          <div className="overflow-x-auto rounded-xl border border-border bg-bg-surface">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-text-secondary border-b border-border">
                  <th className="text-left px-3 py-2">Department</th>
                  <th className="text-center px-3 py-2">Total</th>
                  <th className="text-center px-3 py-2">Present</th>
                  <th className="text-center px-3 py-2">Inside</th>
                  <th className="text-center px-3 py-2">Outside</th>
                  <th className="text-center px-3 py-2">Late</th>
                  <th className="text-right px-3 py-2">Rate</th>
                </tr>
              </thead>
              <tbody>
                {data.departmentSummaries.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-4 text-center text-text-muted"
                    >
                      No department data.
                    </td>
                  </tr>
                ) : (
                  data.departmentSummaries
                    .filter(
                      (d) =>
                        deptFilter === "all" || d.department === deptFilter,
                    )
                    .map((d) => (
                      <tr
                        key={d.department}
                        className="border-b border-border/50 hover:bg-bg-elevated"
                      >
                        <td className="px-3 py-2 text-text-primary font-medium">
                          {d.department}
                        </td>
                        <td className="text-center px-3 py-2 text-text-muted">
                          {d.totalFaculty}
                        </td>
                        <td className="text-center px-3 py-2 text-emerald-600">
                          {d.presentToday}
                        </td>
                        <td className="text-center px-3 py-2 text-emerald-600">
                          {d.currentlyInside}
                        </td>
                        <td className="text-center px-3 py-2 text-amber-600">
                          {d.currentlyOutside}
                        </td>
                        <td className="text-center px-3 py-2 text-amber-600">
                          {d.lateToday}
                        </td>
                        <td className="text-right px-3 py-2 text-text-primary">
                          {d.attendanceRate}%
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>

          {/* Staff detail list */}
          <div className="rounded-xl border border-border bg-bg-surface">
            <div className="border-b border-border px-3 py-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-text-secondary">
                Staff details ({records.length} of {data.records.length})
              </span>
              <span className="text-[11px] text-text-muted">
                INSIDE · OUTSIDE · ABSENT
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wider text-text-secondary border-b border-border">
                    <th className="text-left px-3 py-2">Name</th>
                    <th className="text-left px-3 py-2">Role</th>
                    <th className="text-left px-3 py-2">Department</th>
                    <th className="text-center px-3 py-2">Status</th>
                    <th className="text-left px-3 py-2">Designation</th>
                    <th className="text-left px-3 py-2">Checked in</th>
                    <th className="text-left px-3 py-2">Checked out</th>
                    <th className="text-right px-3 py-2">Hours today</th>
                    <th className="text-center px-3 py-2">Punctuality</th>
                  </tr>
                </thead>
                <tbody>
                  {records.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-3 py-4 text-center text-text-muted"
                      >
                        No staff match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    records.map((r) => {
                      const st = STATUS_STYLES[r.status];
                      const pu = PUNCTUALITY_STYLES[r.punctualityStatus];
                      const isHod = r.is_hod ? " (HOD)" : "";
                      return (
                        <tr
                          key={r.id}
                          className="border-b border-border/50 hover:bg-emerald-25/50 transition-colors"
                        >
                          <td className="px-3 py-2 text-text-primary">
                            <div className="font-medium">
                              <Link
                                href={`/vice-principal/staff/${r.id}`}
                                className="group inline-flex items-center gap-1 text-action-primary hover:underline"
                              >
                                {r.name}
                                {isHod}
                                <ArrowUpRight className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
                              </Link>
                            </div>
                            <div className="text-[10px] text-text-muted">
                              {r.employee_id ?? "—"}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-text-muted">
                            {(r.role ?? "—").replace(/_/g, " ").toLowerCase()}
                          </td>
                          <td className="px-3 py-2 text-text-muted">
                            {r.department}
                          </td>
                          <td className="text-center px-3 py-2">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium ${st.bg} ${st.text}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${st.dot}`}
                                aria-hidden="true"
                              />
                              {st.label}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-text-muted">
                            {r.designation ?? "—"}
                          </td>
                          <td className="px-3 py-2 text-text-primary">
                            {r.inTime ?? "—"}
                          </td>
                          <td className="px-3 py-2 text-text-primary">
                            {r.outTime ?? "—"}
                          </td>
                          <td className="text-right px-3 py-2 text-text-muted">
                            {r.totalHoursToday}
                          </td>
                          <td className="text-center px-3 py-2">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${pu.bg} ${pu.text}`}
                            >
                              {pu.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function StatCard({
  label,
  value,
  sublabel,
  accent,
}: {
  label: string;
  value: string | number;
  sublabel: string;
  accent: string;
}) {
  return (
    <div className={`rounded-xl border p-3 ${accent}`}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] font-medium uppercase tracking-wider text-current opacity-80">
          {label}
        </span>
        <span className="text-[10px] font-medium text-current opacity-60">
          {sublabel}
        </span>
      </div>
      <div className="text-lg font-bold text-current">{value}</div>
    </div>
  );
}

export default VpStaffPresence;
