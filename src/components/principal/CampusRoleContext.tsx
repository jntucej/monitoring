"use client";

// CampusRoleContext — the principal's cross-role campus-health dashboard.
//
// Aggregates what every role's dashboard tracks (HOD faculty/attendance,
// Supervisor security/incidents, admin approval pressure) into one reactive
// infographic view the principal controls. Built from the shared
// infographics primitives (RingStat / DonutStat / BarList) so every visual is
// a navigation control — no dead-end charts.
//
// Data source: /api/principal/role-context (live, null-tolerant).

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApiResource } from "@/hooks/useApiResource";
import { roleLabel } from "@/lib/role-meta";
import {
  RingStat, DonutStat, BarList,
  type BarListItem,
} from "@/components/shared/infographics";
import type { DonutSegment } from "@/components/shared/AttendanceCharts";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Users, Clock, AlertTriangle } from "lucide-react";

interface RoleContextResponse {
  campus: {
    activePeople: number;
    onCampus: number;
    openIncidents: number;
    criticalIncidents: number;
    openAlerts: number;
  };
  attendance: {
    student: { present: number; absent: number; late: number; total: number; pct: number | null };
    faculty: { present: number; total: number; pct: number | null };
  };
  roles: Array<{ role: string; label: string; open: number; drill: string }>;
}

const HEX = { ok: "#10b981", warn: "#f59e0b", danger: "#f43f5e", info: "#6366f1", neutral: "#94a3b8" };

export function CampusRoleContext() {
  const router = useRouter();
  const { data, loading, refresh } = useApiResource<{
    success: boolean;
    data: RoleContextResponse;
  }>("/api/principal/role-context", { ttlMs: 20_000 });
  const [roleFilter, setRoleFilter] = useState<string>("");

  const d = data?.data;
  if (loading && !d) {
    return (
      <WidgetBoundary name="CampusRoleContext" title="Campus Role Context">
        <div className="p-4 text-xs text-text-muted">Loading campus role context…</div>
      </WidgetBoundary>
    );
  }
  if (!d) {
    return (
      <WidgetBoundary name="CampusRoleContext" title="Campus Role Context">
        <div className="p-4 text-xs">
          <p className="text-text-muted">Could not load campus role context.</p>
          <button onClick={() => refresh()} className="mt-2 text-xs text-action-primary hover:underline">Retry</button>
        </div>
      </WidgetBoundary>
    );
  }

  const { campus, attendance, roles } = d;
  const occupancyPct = campus.activePeople > 0
    ? Math.round((campus.onCampus / campus.activePeople) * 100)
    : 0;

  // Donut segments for student attendance (present/late/absent)
  const stuSegments: DonutSegment[] = [
    { label: "Present", value: attendance.student.present, hex: HEX.ok },
    { label: "Late", value: attendance.student.late, hex: HEX.warn },
    { label: "Absent", value: attendance.student.absent, hex: HEX.danger },
  ];

  const filteredRoles = roleFilter ? roles.filter((r) => r.role === roleFilter) : roles;
  const roleBars: BarListItem[] = filteredRoles
    .map((r) => ({
      label: r.label,
      value: r.open,
      href: r.drill,
      tone: (r.open === 0 ? "neutral" : r.open < 5 ? "info" : "warn") as "neutral" | "info" | "warn",
    }))
    .sort((a, b) => b.value - a.value);

  const incidentBars: BarListItem[] = [
    { label: "Open incidents", value: campus.openIncidents, href: "/principal/operations/incidents", tone: campus.openIncidents > 0 ? "warn" as const : "neutral" as const },
    { label: "Critical/High", value: campus.criticalIncidents, tone: campus.criticalIncidents > 0 ? "danger" as const : "neutral" as const },
    { label: "Open alerts", value: campus.openAlerts, tone: "neutral" as const },
  ];

  return (
    <WidgetBoundary name="CampusRoleContext" title="Campus Role Context">
      <div className="space-y-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-text-primary">Campus Role Context</h3>
            <p className="text-[11px] text-text-muted">Live cross-role health — attendance, presence, security, per-role pressure.</p>
          </div>
          <button onClick={() => refresh()} className="text-[11px] text-action-primary hover:underline">Refresh</button>
        </div>

        {/* Top infographic row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <RingStat
            value={occupancyPct}
            label="On campus now"
            sub={`${campus.onCampus} of ${campus.activePeople} active people`}
            tone={occupancyPct > 60 ? "ok" : "info"}
            href="/principal/people"
          />
          <DonutStat
            label="Students present today"
            segments={stuSegments}
            centerTop={attendance.student.pct != null ? `${attendance.student.pct}%` : "—"}
            centerBottom="attendance"
            href="/principal/people/attendance"
          />
          <RingStat
            value={attendance.faculty.pct ?? 0}
            label="Faculty present"
            sub={`${attendance.faculty.present} of ${attendance.faculty.total} faculty/hod`}
            tone={(attendance.faculty.pct ?? 0) >= 80 ? "ok" : "warn"}
            href="/principal/people"
          />
        </div>

        {/* Security + role pressure */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <BarList items={incidentBars} label="Security & incidents" />
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-medium text-text-muted">Role pressure <span className="text-text-muted/60">(open items)</span></p>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="rounded-lg border border-border bg-bg-surface px-2 py-1 text-[11px] text-text-primary"
              >
                <option value="">All roles</option>
                {roles.map((r) => (
                  <option key={r.role} value={r.role}>{roleLabel(r.role)}</option>
                ))}
              </select>
            </div>
            <BarList items={roleBars} label={`${roleFilter ? roleLabel(roleFilter) : `${roles.length} roles`}`} />
          </div>
        </div>

        {/* Quick-access sub-page shortcuts */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <button onClick={() => router.push("/principal/people")} className="rounded-xl border border-border bg-bg-elevated/40 p-3 hover:bg-bg-surface">
            <Users className="mx-auto mb-1 h-4 w-4 text-action-primary" />
            <div className="text-[10px] text-text-muted">Everyone · Presence</div>
          </button>
          <button onClick={() => router.push("/principal/people/attendance")} className="rounded-xl border border-border bg-bg-elevated/40 p-3 hover:bg-bg-surface">
            <Clock className="mx-auto mb-1 h-4 w-4 text-action-info" />
            <div className="text-[10px] text-text-muted">Attendance</div>
          </button>
          <button onClick={() => router.push("/principal/operations/incidents")} className="rounded-xl border border-border bg-bg-elevated/40 p-3 hover:bg-bg-surface">
            <AlertTriangle className="mx-auto mb-1 h-4 w-4 text-action-warning" />
            <div className="text-[10px] text-text-muted">Security</div>
          </button>
        </div>
      </div>
    </WidgetBoundary>
  );
}
