"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import React, { Suspense, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { Search, Users, CheckCircle2, XCircle, Clock, Filter, BarChart3 } from "lucide-react";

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
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Attendance", href: "/admin/attendance" },
          { label: "Hierarchy" },
        ]}
      />
      <div>
        <h1 className="text-lg font-semibold text-text-primary">Attendance Hierarchy</h1>
        <p className="text-xs text-text-muted">
          Unified attendance view across the entire institutional hierarchy — staff, faculty, students, security & workers
        </p>
      </div>

      {/* Summary cards */}
      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Card>
            <CardContent className="p-4">
              <div className="text-xs text-text-muted">Total</div>
              <div className="text-2xl font-bold text-text-primary">{summary.total}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs text-text-muted">Present</div>
              <div className="text-2xl font-bold text-action-success">{summary.present}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs text-text-muted">Absent</div>
              <div className="text-2xl font-bold text-action-danger">{summary.absent}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs text-text-muted">Late</div>
              <div className="text-2xl font-bold text-action-warning">{summary.late}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs text-text-muted">By role</div>
              <div className="mt-1 space-y-0.5 text-xs">
                {Object.entries(summary.byRole).map(([role, counts]) => (
                  <div key={role} className="flex justify-between">
                    <span className="text-text-secondary">{ROLE_LABELS[role] ?? role}</span>
                    <span className="text-text-muted">{counts.present}/{counts.total}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Filter className="h-4 w-4" /> Filters
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-auto"
            />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-md border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary"
            >
              <option value="all">All roles</option>
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
              <option value="staff">Staff</option>
              <option value="worker">Worker</option>
              <option value="security">Security</option>
              <option value="operator">Operator</option>
            </select>
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-text-muted" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, roll, department..."
                className="pl-9"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Attendance table */}
      <Card>
        <CardContent className="p-0">
          {res.loading && !res.data ? (
            <ListSkeleton rows={8} />
          ) : res.error ? (
            <div className="py-4 text-center text-sm text-amber-700">
              Failed to load: {res.error}
            </div>
          ) : rows.length === 0 ? (
            <EmptyState title="No attendance records" description="No records found for the selected filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-text-muted">
                    <th className="pb-2 pr-3">Name / Roll</th>
                    <th className="pb-2 pr-3">Role</th>
                    <th className="pb-2 pr-3">Department</th>
                    <th className="pb-2 pr-3">Status</th>
                    <th className="pb-2 pr-3">Last Scan</th>
                    <th className="pb-2 pr-3">Direction</th>
                    <th className="pb-2">Gate Scans</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b border-border/50 hover:bg-bg-elevated/50">
                      <td className="py-2 pr-3">
                        <div className="font-medium text-text-primary">{r.name}</div>
                        <div className="text-[10px] text-text-muted">{r.roll ?? "—"}</div>
                      </td>
                      <td className="py-2 pr-3">
                        <Badge variant={ROLE_COLORS[r.role] as any} className="text-[10px]">
                          {ROLE_LABELS[r.role] ?? r.role}
                        </Badge>
                      </td>
                      <td className="py-2 pr-3 text-xs text-text-secondary">
                        {r.department ?? "—"} {r.year ? `Y${r.year}` : ""} {r.section ?? ""}
                      </td>
                      <td className="py-2 pr-3">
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
                      <td className="py-2 pr-3 text-xs text-text-muted whitespace-nowrap">
                        {fmtTime(r.lastSeen)}
                      </td>
                      <td className="py-2 pr-3">
                        {r.direction && (
                          <Badge variant={r.direction === "IN" ? "entry" : "exit"} className="text-[10px]">
                            {r.direction}
                          </Badge>
                        )}
                      </td>
                      <td className="py-2 text-xs text-text-secondary">{r.gateCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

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