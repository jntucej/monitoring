"use client";

// /principal/role-overview — dedicated cross-role context page.
// Shows the same aggregation as the command-center CampusRoleContext widget,
// but as a full sub-page the principal can navigate to and filter. Every
// role row drills into the role's relevant operational surface.

import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { roleLabel } from "@/lib/role-meta";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { BarList, RingStat, type BarListItem, type Tone } from "@/components/shared/infographics";

interface RoleContextResponse {
  campus: {
    activePeople: number; onCampus: number;
    openIncidents: number; criticalIncidents: number; openAlerts: number;
  };
  attendance: {
    student: { present: number; absent: number; late: number; total: number; pct: number | null };
    faculty: { present: number; total: number; pct: number | null };
  };
  roles: Array<{ role: string; label: string; open: number; drill: string }>;
}

export default function PrincipalRoleOverviewPage() {
  const { data, loading, refresh } = useApiResource<{
    success: boolean;
    data: RoleContextResponse;
  }>("/api/principal/role-context", { ttlMs: 20_000 });
  const [roleFilter, setRoleFilter] = useState("");

  const d = data?.data;
  if (loading && !d) {
    return (
      <div className="p-6 text-sm text-text-muted">Loading role overview…</div>
    );
  }
  if (!d) {
    return (
      <div className="p-6 text-sm">
        <p className="text-text-muted">Could not load role overview.</p>
        <button onClick={() => refresh()} className="mt-2 text-xs text-action-primary hover:underline">Retry</button>
      </div>
    );
  }

  const { campus, attendance, roles } = d;
  const occupancyPct = campus.activePeople > 0 ? Math.round((campus.onCampus / campus.activePeople) * 100) : 0;
  const totalOpen = roles.reduce((s, r) => s + r.open, 0);

  const filteredRoles = roleFilter ? roles.filter((r) => r.role === roleFilter) : roles;
  const roleBars: BarListItem[] = filteredRoles
    .map((r) => ({
      label: r.label,
      value: r.open,
      href: r.drill,
      tone: (r.open === 0 ? "neutral" : r.open < 5 ? "info" : "warn") as Tone,
    }))
    .sort((a, b) => b.value - a.value);

  const incidentBars: BarListItem[] = [
    { label: "Open incidents", value: campus.openIncidents, href: "/principal/operations/incidents", tone: campus.openIncidents > 0 ? "warn" as Tone : "neutral" as Tone },
    { label: "Critical/High", value: campus.criticalIncidents, tone: campus.criticalIncidents > 0 ? "danger" as Tone : "neutral" as Tone },
    { label: "Open alerts", value: campus.openAlerts, tone: "neutral" as Tone },
  ];

  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Cross-role context — how every role's queue is running, so you can direct attention where it's needed."
        why="The data owner aggregates each role's open pressure into one screen and drills into the role that's most backlogged."
        contextLabel="Role Context & Pressure"
        statusSummary={`${totalOpen} open items across ${roles.length} roles · ${campus.criticalIncidents} critical incidents`}
        severity={campus.criticalIncidents > 0 ? "critical" : "info"}
        primaryAction={{ label: "People", href: "/principal/people" }}
        secondaryAction={{ label: "Attendance", href: "/principal/people/attendance" }}
      />

      <WidgetBoundary name="RoleOverview" title="Role Overview">
        <div className="space-y-4 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-text-primary">Role pressure</h3>
            <button onClick={() => refresh()} className="text-[11px] text-action-primary hover:underline">Refresh</button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <RingStat value={occupancyPct} label="On campus now" sub={`${campus.onCampus} / ${campus.activePeople} active`} tone={occupancyPct > 60 ? "ok" : "info"} href="/principal/people/presence" />
            <RingStat value={attendance.student.pct ?? 0} label="Student attendance" sub={`${attendance.student.present} present today`} tone={(attendance.student.pct ?? 0) >= 75 ? "ok" : "warn"} href="/principal/people/attendance" />
            <RingStat value={attendance.faculty.pct ?? 0} label="Faculty attendance" sub={`${attendance.faculty.present} / ${attendance.faculty.total}`} tone={(attendance.faculty.pct ?? 0) >= 80 ? "ok" : "warn"} href="/principal/people" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-medium text-text-muted">Role pressure <span className="text-text-muted/60">(open items)</span></p>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="rounded-lg border border-border bg-bg-surface px-2 py-1 text-[11px] text-text-primary"
                >
                  <option value="">All roles</option>
                  {roles.map((r) => <option key={r.role} value={r.role}>{roleLabel(r.role)}</option>)}
                </select>
              </div>
              <BarList items={roleBars} label={roleFilter ? roleLabel(roleFilter) : `${roles.length} roles`} />
            </div>
            <BarList items={incidentBars} label="Security & incidents" />
          </div>
        </div>
      </WidgetBoundary>

      <DrillDownNav links={[
        { href: "/principal", label: "Approvals" },
        { href: "/principal/people", label: "People" },
        { href: "/principal/people/attendance", label: "Attendance" },
        { href: "/principal/operations", label: "Operations" },
      ]} />
    </div>
  );
}
