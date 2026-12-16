"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import React, { Suspense, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { Search, Filter } from "lucide-react";

interface HierarchyRow {
  id: string;
  name: string;
  roll: string | null;
  role: string;
  department: string | null;
  year: number | null;
  section: string | null;
  direction: string | null;
  lastSeen: string | null;
  attendanceStatus: string | null;
  presentCount: number;
  absentCount: number;
  gateCount: number;
}

interface Summary {
  total: number;
  present: number;
  absent: number;
  late: number;
  byRole: Record<string, { total: number; present: number; absent: number }>;
}

interface Resp {
  success: boolean;
  data: { summary: Summary; rows: HierarchyRow[]; date: string };
}

const ROLE_LABELS: Record<string, string> = {
  student: "Student",
  faculty: "Faculty",
  staff: "Staff",
  worker: "Worker",
  security: "Security",
  operator: "Operator",
};

const ROLE_COLORS: Record<string, string> = {
  student: "entry",
  faculty: "success",
  staff: "exit",
  worker: "offline",
  security: "dayout",
  operator: "offline",
};

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

function HierarchyInner() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [roleFilter, setRoleFilter] = useState("all");
  const [search, setSearch] = useState("");

  const url = `/api/attendance/hierarchy?date=${date}${roleFilter !== "all" ? `&role=${roleFilter}` : ""}`;
  const res = useApiResource<Resp>(url, { ttlMs: 10_000 });

  const summary = res.data?.data?.summary;
  const allRows = res.data?.data?.rows ?? [];

  const rows = search.trim()
    ? allRows.filter((r) =>
        r.name.toLowerCase().includes(search.toLowerCase()) ||
        (r.roll ?? "").toLowerCase().includes(search.toLowerCase()) ||
        (r.department ?? "").toLowerCase().includes(search.toLowerCase())
      )
    : allRows;

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-5 px-4 py-5 sm:px-6 sm:py-6">
      <Breadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Attendance", href: "/admin/attendance" },
          { label: "Hierarchy" },
        ]}
      />
      <header>
        <h1 className="text-xl font-bold tracking-tight text-text-primary sm:text-2xl">Attendance Hierarchy</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Unified attendance view across the entire institutional hierarchy — staff, faculty, students, security &amp; workers
        </p>
      </header>

      {/* Summary cards */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="surface-card min-w-0 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Total</div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-text-primary">{summary.total}</div>
          </div>
          <div className="surface-card min-w-0 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Present</div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-action-success">{summary.present}</div>
          </div>
          <div className="surface-card min-w-0 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Absent</div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-action-danger">{summary.absent}</div>
          </div>
          <div className="surface-card min-w-0 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Late</div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-action-warning">{summary.late}</div>
          </div>
          <div className="surface-card col-span-2 min-w-0 p-4 lg:col-span-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">By role</div>
            <div className="mt-2 space-y-1 text-xs">
              {Object.entries(summary.byRole).map(([role, counts]) => (
                <div key={role} className="flex justify-between gap-2">
                  <span className="text-text-secondary">{ROLE_LABELS[role] ?? role}</span>
                  <span className="tabular-nums text-text-muted">{counts.present}/{counts.total}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Filter className="h-4 w-4" aria-hidden="true" /> Filters
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-label="Attendance date"
              className="min-h-11 w-full sm:w-auto"
            />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by role"
              className="min-h-11 rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
            >
              <option value="all">All roles</option>
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
              <option value="staff">Staff</option>
              <option value="worker">Worker</option>
              <option value="security">Security</option>
              <option value="operator">Operator</option>
            </select>
            <div className="relative min-w-0 flex-1 sm:min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, roll, department..."
                aria-label="Search attendance records"
                className="min-h-11 pl-9"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Attendance records */}
      <Card>
        <CardContent className="p-0">
          {res.loading && !res.data ? (
            <ListSkeleton rows={8} />
          ) : res.error ? (
            <div role="alert" className="m-4 rounded-xl border border-action-warning/25 bg-action-warning/10 p-3 text-center text-sm text-action-warning">
              Failed to load: {res.error}
            </div>
          ) : rows.length === 0 ? (
            <EmptyState title="No attendance records" description="No records found for the selected filters." />
          ) : (
            <>
              {/* Mobile card list */}
              <ul className="divide-y divide-border md:hidden">
                {rows.map((r) => (
                  <li key={r.id} className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-text-primary">{r.name}</p>
                        <p className="font-mono text-xs text-text-muted">{r.roll ?? "—"}</p>
                      </div>
                      <div className="flex shrink-0 flex-wrap justify-end gap-1">
                        <Badge variant={ROLE_COLORS[r.role] as any} className="text-[10px]">
                          {ROLE_LABELS[r.role] ?? r.role}
                        </Badge>
                        <Badge
                          variant={
                            r.attendanceStatus === "present" ? "success" :
                            r.attendanceStatus === "late" ? "dayout" : "offline"
                          }
                          className="text-[10px]"
                        >
                          {r.attendanceStatus ?? "—"}
                        </Badge>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <p className="text-text-muted">Department</p>
                        <p className="truncate text-text-secondary">
                          {r.department ?? "—"} {r.year ? `Y${r.year}` : ""} {r.section ?? ""}
                        </p>
                      </div>
                      <div>
                        <p className="text-text-muted">Last scan</p>
                        <p className="tabular-nums text-text-secondary">{fmtTime(r.lastSeen)}</p>
                      </div>
                      <div>
                        <p className="text-text-muted">Gate scans</p>
                        <p className="flex items-center gap-1 text-text-secondary">
                          {r.direction && (
                            <Badge variant={r.direction === "IN" ? "entry" : "exit"} className="text-[10px]">
                              {r.direction}
                            </Badge>
                          )}
                          <span>{r.gateCount}</span>
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-text-muted">
                      <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider">Name / Roll</th>
                      <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider">Role</th>
                      <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider">Department</th>
                      <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider">Status</th>
                      <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider">Last Scan</th>
                      <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider">Direction</th>
                      <th className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider">Gate Scans</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} className="border-b border-border last:border-b-0 hover:bg-bg-elevated/50">
                        <td className="px-4 py-3">
                          <div className="font-medium text-text-primary">{r.name}</div>
                          <div className="text-[10px] text-text-muted">{r.roll ?? "—"}</div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={ROLE_COLORS[r.role] as any} className="text-[10px]">
                            {ROLE_LABELS[r.role] ?? r.role}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-text-secondary">
                          {r.department ?? "—"} {r.year ? `Y${r.year}` : ""} {r.section ?? ""}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              r.attendanceStatus === "present" ? "success" :
                              r.attendanceStatus === "late" ? "dayout" : "offline"
                            }
                            className="text-[10px]"
                          >
                            {r.attendanceStatus ?? "—"}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-text-muted">
                          {fmtTime(r.lastSeen)}
                        </td>
                        <td className="px-4 py-3">
                          {r.direction && (
                            <Badge variant={r.direction === "IN" ? "entry" : "exit"} className="text-[10px]">
                              {r.direction}
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-text-secondary">{r.gateCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <DrillDownNav links={[
        { href: "/admin/overview", label: "Overview" },
        { href: "/admin/attendance", label: "Attendance" },
        { href: "/admin/faculty", label: "Faculty" },
        { href: "/admin/classes", label: "Classes" },
        { href: "/admin/audit-logs", label: "Audit Logs" },
      ]} />
    </div>
  );
}

export default function HierarchyAttendancePage() {
  return (
    <Suspense fallback={<div className="flex min-h-[40vh] items-center justify-center text-sm text-text-muted">Loading hierarchy attendance...</div>}>
      <HierarchyInner />
    </Suspense>
  );
}
