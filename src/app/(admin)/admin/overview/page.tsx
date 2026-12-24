"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  Shield,
  AlertTriangle,
  ArrowRight,
  Activity,
  Zap,
  Users,
  Ticket,
  Clock,
  WifiOff,
  RotateCw,
  ChevronRight,
  Vote,
} from "lucide-react";
import Link from "next/link";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { QuickActions } from "@/components/admin/shared/QuickActions";
import { NotificationCenter } from "@/components/shared/NotificationCenter";
import { LiveEventsPanel } from "@/components/shared/LiveEventsPanel";
import { PageLoading } from "@/components/shared/LoadingStates";
import { HoverPreview, MetricPreview } from "@/components/shared/HoverPreview";
import { AnalyticsChartCard } from "@/components/admin/shared/analytics/AnalyticsChartCard";
import { EntityInspector, KVPairs, InspectorButton, Timeline } from "@/components/shared/EntityInspector";
import { EmptyState } from "@/components/shared/EmptyState";
import { DataFreshness } from "@/components/shared/DataFreshness";
import { GateMonitorConsole } from "@/components/monitoring/GateMonitorConsole";
import { getAuthHeaders } from "@/lib/utils";
import { usePolling } from "@/hooks/usePolling";
import { useApiResource } from "@/hooks/useApiResource";
import { TaskContinuity } from "@/components/retention/TaskContinuity";
import { PeoplePresencePanel } from "@/components/shared/PeoplePresencePanel";
import { LiveLocationPanel } from "@/components/shared/LiveLocationPanel";
import { ClassPulsePanel } from "@/components/admin/shared/ClassPulsePanel";
import { StudentSpotlightStrip } from "@/components/shared/StudentSpotlightStrip";
import { UnifiedCampusCalendar } from "@/components/retention/UnifiedCampusCalendar";

import { GenderDonutChart } from "@/components/dashboard/GenderDonutChart";
import { DualSeriesBarChart } from "@/components/dashboard/DualSeriesBarChart";

interface AuditEvent {
  id: string;
  action: string;
  userName?: string;
  userRole?: string;
  timestamp?: string;
}

interface OverviewData {
  command: { health: string[] };
  identity: { total?: number; active: number; suspended: number; locked?: number; disabled?: number; deprovisioned: number };
  access: { mfaCoverage: number; activeCoverage?: number };
  gates: { status: string[] };
  monitoring?: { errorRate24h: number[]; requests24h?: number[] };
  alerts: { critical: number; high: number; medium: number; low: number };
  automation?: { runs14d: number[] };
  data?: { backupFreshness: number };
  reference?: { departments: number; courses: number; sections: number };
  institution?: {
    students: number | null;
    studentsActive: number | null;
    faculty: number | null;
    staff: number | null;
    departments: number;
    programs: number | null;
    classes: number;
    hostelOnCampus: number | null;
    attendanceToday: { present: number; absent: number; late: number; classesTracked: number } | null;
    onLeaveToday: number | null;
    activeEvents: number | null;
  };
  trends?: {
    attendance7d: Array<{ day: string; present: number; absent: number }>;
    gateTraffic7d: Array<{ day: string; gateIn: number; gateOut: number }>;
    studentsByDepartment: Array<{ code: string; count: number }>;
  };
  platform?: { envDrift: number | null; schemaDrift: number | null; schemaVersions?: number | null };
  governance?: { events7d: number[] };
  operations?: { traffic24h: number[] };
  counts: Record<string, number>;
  recentAuditEvents?: AuditEvent[];
}

function fmt(n: number | string | null | undefined): string {
  if (typeof n === "string") return n;
  return (typeof n === "number" && !Number.isNaN(n) ? n : 0).toLocaleString("en-IN");
}

const descId = (label: string) => `module-desc-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

function AdminOverviewInner() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [activeAuditEvent, setActiveAuditEvent] = useState<AuditEvent | null>(null);

  const liveRef = useRef<HTMLParagraphElement | null>(null);
  const prevAlertsRef = useRef<OverviewData["alerts"] | null>(null);

  const load = useCallback(async () => {
    if (!isOffline) setIsRefreshing(true);
    try {
      const res = await fetch("/api/admin/overview", { headers: getAuthHeaders(), cache: "no-store" });
      const json = await res.json();
      if (json.success) {
        const prevAlerts = prevAlertsRef.current;
        prevAlertsRef.current = json.data?.alerts ?? null;
        setData(json.data);
        setError(null);
        setLastUpdated(new Date());
        const a = json.data?.alerts;
        const b = prevAlerts;
        if (a && b && (a.critical !== b.critical || a.high !== b.high || a.medium !== b.medium || a.low !== b.low)) {
          const critical = a.critical ?? 0;
          const high = a.high ?? 0;
          const low = (a.medium ?? 0) + (a.low ?? 0);
          if (liveRef.current) {
            liveRef.current.textContent =
              critical > 0
                ? `${critical} critical, ${high} high, ${low} lower-priority alerts open`
                : `${high} high and ${low} lower-priority alerts open`;
          }
        }
      } else {
        setError(typeof json.error === "string" ? json.error : json.error?.message ?? "Failed to load overview");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load overview");
      setIsOffline(true);
    } finally {
      setIsRefreshing(false);
    }
  }, [isOffline]);

  useEffect(() => {
    load();
  }, [load]);

  usePolling(load, { intervalMs: 30_000, enabled: !isOffline });

  const {
    data: statsData,
    error: statsError,
    loading: statsLoading,
    refresh: statsRefresh,
  } = useApiResource<{ success: boolean; data: { total: number; byGender?: Array<{ gender: string; count: number; color?: string }> } }>(
    "/api/students/stats",
    { ttlMs: 60_000 },
  );

  const genderSlices = (statsData?.data?.byGender ?? []).map((g) => ({
    label: g.gender ? g.gender.charAt(0).toUpperCase() + g.gender.slice(1) : "Unknown",
    value: g.count,
    color:
      g.gender === "female"
        ? "var(--action-info)"
        : g.gender === "male"
          ? "var(--action-primary)"
          : "var(--text-muted)",
  }));

  useEffect(() => {
    const goOffline = () => setIsOffline(true);
    const goOnline = () => {
      setIsOffline(false);
      load();
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, [load]);

  const gateStatuses = Array.isArray(data?.gates?.status) ? data.gates.status : [];
  const activeGates = gateStatuses.filter((s) => s === "online").length;
  const totalGates = gateStatuses.length;

  const rawAlerts = data?.alerts && typeof data.alerts === "object" ? data.alerts : null;
  const alerts = rawAlerts ?? { critical: 0, high: 0, medium: 0, low: 0 };
  const openAlerts =
    (alerts.critical ?? 0) + (alerts.high ?? 0) + (alerts.medium ?? 0) + (alerts.low ?? 0);
  const hasCritical = (alerts.critical ?? 0) > 0;

  const statCards: Array<{
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    value: string | number;
    hint: string;
    href: string;
    tone?: "ok" | "warn" | "danger";
  }> = data
    ? [
        {
          icon: Users,
          label: "Active Users",
          value: data.identity?.active ?? 0,
          hint: `${data.access?.activeCoverage ?? 100}% active · ${data.identity?.suspended ?? 0} suspended`,
          href: "/admin/users",
          tone: "ok",
        },
        {
          icon: Shield,
          label: "Gates Online",
          value: `${activeGates}/${totalGates}`,
          hint: totalGates - activeGates > 0 ? `${totalGates - activeGates} offline` : "All gates online",
          href: "/admin/gates",
          tone: totalGates - activeGates > 0 ? "warn" : "ok",
        },
        {
          icon: AlertTriangle,
          label: "Open Alerts",
          value: openAlerts,
          hint: hasCritical ? `${alerts.critical} critical · ${alerts.high} high` : openAlerts > 0 ? `${alerts.high} high · ${alerts.medium + alerts.low} low` : "All clear",
          href: "/admin/alerts",
          tone: hasCritical ? "danger" : openAlerts > 0 ? "warn" : "ok",
        },
        {
          icon: Ticket,
          label: "Pending Approvals",
          value: data.counts?.access ?? 0,
          hint: (data.counts?.access ?? 0) > 0 ? "Action required" : "Inbox clear",
          href: "/admin/passes",
          tone: (data.counts?.access ?? 0) > 0 ? "warn" : "ok",
        },
      ]
    : [];

  const auditEventInspection = activeAuditEvent
    ? {
        kind: "audit_event",
        title: activeAuditEvent.action,
        subtitle: activeAuditEvent.id,
        status: (
          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/15 text-action-success">
            RECORDED
          </span>
        ),
        sections: [
          {
            title: "Overview",
            content: (
              <KVPairs
                items={[
                  { label: "Action", value: <code className="font-mono">{activeAuditEvent.action}</code> },
                  { label: "Actor", value: activeAuditEvent.userName ?? "—" },
                  { label: "Role", value: activeAuditEvent.userRole ?? "—" },
                  {
                    label: "Recorded",
                    value: activeAuditEvent.timestamp
                      ? new Date(activeAuditEvent.timestamp).toLocaleString("en-IN")
                      : "—",
                  },
                ]}
              />
            ),
          },
          {
            title: "Timeline",
            collapsible: true,
            content: (
              <Timeline
                items={[
                  {
                    label: activeAuditEvent.action,
                    time: activeAuditEvent.timestamp
                      ? new Date(activeAuditEvent.timestamp).toLocaleString("en-IN")
                      : undefined,
                    detail: activeAuditEvent.userName || activeAuditEvent.userRole || undefined,
                    tone: "neutral",
                  },
                ]}
              />
            ),
          },
          {
            title: "Actions",
            content: (
              <div className="flex flex-wrap gap-2">
                <InspectorButton href="/admin/audit-logs" variant="primary">
                  <ChevronRight className="size-3.5" /> Full audit trail
                </InspectorButton>
              </div>
            ),
          },
        ],
        detailHref: "/admin/audit-logs",
        detailLabel: "Full audit trail",
      }
    : null;

  const skeleton = (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-busy="true" role="status">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="surface-card bg-bg-surface p-4 animate-pulse">
          <div className="size-8 rounded-lg bg-bg-elevated" />
          <p className="mt-3 h-7 w-20 rounded bg-bg-elevated" />
          <p className="mt-2 h-3 w-28 rounded bg-bg-elevated" />
        </div>
      ))}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-border">
        <PageHeader
          title="Campus Command"
          subtitle="Live telemetry, identity, gates & campus operations"
        />
        <div className="flex flex-wrap items-center gap-2">
          {lastUpdated && (
            <DataFreshness timestamp={lastUpdated} status={isOffline ? "offline" : undefined} autoRefresh />
          )}
          <button
            type="button"
            onClick={() => { setIsOffline(false); load(); }}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated transition-colors disabled:opacity-50"
          >
            <RotateCw className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link
            href="/admin/analytics"
            className="inline-flex items-center gap-1 rounded-lg bg-action-primary px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110 transition"
          >
            Analytics <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>

      {/* Gate Monitor Console — live KPIs, gate×role matrix, scan feed, anomalies */}
      <GateMonitorConsole role="admin" />

      {/* Conditional alert banner */}
      {data && openAlerts > 0 && (
        <div
          className={`surface-card p-3.5 flex flex-wrap items-center gap-3 ${
            hasCritical ? "bg-rose-500/10 border-action-danger/30" : "bg-amber-500/10 border-action-warning/30"
          }`}
          role="alert"
        >
          <AlertTriangle className={`size-4 shrink-0 ${hasCritical ? "text-action-danger" : "text-action-warning"}`} />
          <div className="flex-1 min-w-[14rem]">
            <p className={`text-sm font-semibold ${hasCritical ? "text-action-danger" : "text-text-primary"}`}>
              {hasCritical ? "Critical security alerts open" : "Security alerts open"}
            </p>
            <p className="text-xs text-text-muted mt-0.5">
              {alerts.critical ?? 0} critical · {alerts.high ?? 0} high · {alerts.medium ?? 0} medium · {alerts.low ?? 0} low
            </p>
          </div>
          <Link
            href="/admin/alerts"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              hasCritical
                ? "bg-action-danger text-white hover:bg-action-danger/90"
                : "border border-border bg-bg-surface text-text-primary hover:bg-bg-elevated"
            }`}
          >
            Triage alerts <ArrowRight className="size-3.5" />
          </Link>
        </div>
      )}

      {isOffline && (
        <div className="surface-card bg-amber-500/10 p-3 flex items-center gap-2.5" role="status">
          <WifiOff className="size-4 text-action-warning shrink-0" />
          <p className="text-xs text-text-secondary">
            Offline — showing cached telemetry{lastUpdated ? ` from ${lastUpdated.toLocaleTimeString("en-IN")}` : ""}. Polling paused; will revalidate on reconnect.
          </p>
        </div>
      )}

      <p ref={liveRef} aria-live="polite" aria-atomic="true" className="sr-only" />

      {/* 4-Column KPI Strip */}
      <WidgetBoundary name="LiveOverview" title="Operational Metrics">
        <section aria-label="Operational metrics" className="space-y-4">
          {error ? (
            <div className="surface-card bg-rose-500/5 p-4 text-sm" role="alert">
              <div className="flex items-start gap-3">
                <AlertTriangle className="size-4 text-action-danger shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-medium text-text-primary">Telemetry unavailable</p>
                  <p className="text-xs text-text-muted mt-0.5">{error}</p>
                </div>
                <button
                  type="button"
                  onClick={() => { setIsOffline(false); load(); }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated"
                >
                  <RotateCw className="size-3.5" /> Retry
                </button>
              </div>
            </div>
          ) : !data ? (
            skeleton
          ) : statCards.length === 0 ? (
            <EmptyState
              title="No operational metrics"
              description="Telemetry has been loaded but no modules are reporting yet."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {statCards.map((card) => {
                const Icon = card.icon;
                const iconTone =
                  card.tone === "danger"
                    ? "bg-rose-500/10 text-action-danger"
                    : card.tone === "warn"
                      ? "bg-amber-500/10 text-action-warning"
                      : "bg-emerald-500/10 text-action-success";
                return (
                  <HoverPreview
                    key={card.label}
                    preview={<MetricPreview label={card.label} value={fmt(card.value)} hint={card.hint} />}
                  >
                    <Link
                      href={card.href}
                      aria-describedby={descId(card.label)}
                      className="surface-card group block bg-bg-surface p-4 hover:border-action-primary/40 transition-all"
                    >
                      <div className="flex items-center justify-between">
                        <span className={`p-2 rounded-lg ${iconTone}`}>
                          <Icon className="w-4 h-4" />
                        </span>
                        <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-action-primary group-hover:translate-x-0.5 transition-all" />
                      </div>
                      <p className="mt-3 text-xl sm:text-2xl font-black text-text-primary tabular-nums">{fmt(card.value)}</p>
                      <p className="text-xs font-semibold text-text-primary mt-0.5">{card.label}</p>
                      <p id={descId(card.label)} className="text-[11px] text-text-muted mt-0.5 truncate">
                        {card.hint}
                      </p>
                    </Link>
                  </HoverPreview>
                );
              })}
            </div>
          )}
        </section>
      </WidgetBoundary>

      {/* Campus people presence — at-risk flags first, then clickable,
          branch/hostel-filterable who-is-in/who-is-out infographics (same
          design language as the principal/VP dashboards). */}
      {/* On-watch students — auto-rotating at-risk spotlight, deep-link to record. */}
      <WidgetBoundary name="StudentSpotlight" title="On Watch">
        <StudentSpotlightStrip detailHrefPrefix="/admin/students/" />
      </WidgetBoundary>

      {/* Institutional headcounts — real role-grouped users + academic
          reference counts; `null` renders "unknown", never 0. */}
      {data?.institution && (
        <WidgetBoundary name="Institution" title="Institutional Overview">
          <section aria-label="Institutional overview" className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {(
                [
                  { label: "Students", value: data.institution.studentsActive != null && data.institution.students != null ? `${data.institution.studentsActive} of ${data.institution.students}` : null, hint: "active of total", href: "/admin/students" },
                  { label: "Faculty", value: data.institution.faculty, hint: "on roster", href: "/admin/faculty" },
                  { label: "Staff", value: data.institution.staff, hint: "on roster", href: "/admin/staff" },
                  { label: "Departments", value: data.institution.departments, hint: `${data.institution.programs ?? "…"} programs`, href: "/admin/departments" },
                  { label: "Classes", value: data.institution.classes, hint: "active class rows", href: "/admin/classes" },
                  { label: "On campus", value: data.institution.hostelOnCampus, hint: "people currently IN", href: "/admin/presence" },
                ] as Array<{ label: string; value: number | string | null; hint: string; href: string }>
              ).map((kpi) => (
                <Link
                  key={kpi.label}
                  href={kpi.href}
                  className="surface-card bg-bg-surface p-3 block hover:border-action-primary/40 transition-all"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">{kpi.label}</p>
                  <p className="text-lg font-black text-text-primary tabular-nums mt-1">
                    {kpi.value == null ? "unknown" : fmt(kpi.value)}
                  </p>
                  <p className="text-[10px] text-text-muted mt-0.5">{kpi.hint}</p>
                </Link>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="surface-card bg-bg-surface p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted mb-2">Attendance today</p>
                {data.institution.attendanceToday ? (
                  <div className="flex flex-wrap gap-4 text-sm">
                    <span><b className="text-action-success">{data.institution.attendanceToday.present}</b> <span className="text-text-muted">present</span></span>
                    <span><b className="text-action-danger">{data.institution.attendanceToday.absent}</b> <span className="text-text-muted">absent</span></span>
                    <span><b>{data.institution.attendanceToday.late}</b> <span className="text-text-muted">late</span></span>
                    <span className="ml-auto text-xs text-text-muted self-center">across {data.institution.attendanceToday.classesTracked} classes</span>
                  </div>
                ) : (
                  <p className="text-xs text-text-muted">No class attendance records for today yet.</p>
                )}
                {data.institution.onLeaveToday != null && (
                  <p className="text-xs text-text-muted mt-2">
                    <b className="text-action-primary">{data.institution.onLeaveToday}</b> students on approved leave right now
                  </p>
                )}
              </div>
              <div className="surface-card bg-bg-surface p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted mb-2">Campus events</p>
                {data.institution.activeEvents != null ? (
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-lg font-black text-text-primary tabular-nums">
                      {data.institution.activeEvents} <span className="text-xs font-normal text-text-muted">published events current or upcoming</span>
                    </p>
                    <Link href="/admin/events" className="text-xs font-medium text-action-primary hover:underline">Events →</Link>
                  </div>
                ) : (
                  <p className="text-xs text-text-muted">Event telemetry unavailable.</p>
                )}
              </div>
            </div>

            {data.trends && (data.trends.attendance7d.length > 0 || data.trends.gateTraffic7d.length > 0 || data.trends.studentsByDepartment.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                <AnalyticsChartCard
                  type="line"
                  label="Attendance (7d)"
                  value={data.trends.attendance7d.length ? `${data.trends.attendance7d.reduce((a, b) => a + b.present, 0)} present total` : "no data"}
                  hint="class-level present/absent per day"
                  href="/admin/attendance"
                  icon={Activity}
                  height={180}
                  badgeVariant="success"
                  xKey="day"
                  data={data.trends.attendance7d.map((d) => ({ day: d.day.slice(5), present: d.present, absent: d.absent }))}
                  series={[
                    { key: "present", label: "Present", color: "var(--action-success)", type: "line" },
                    { key: "absent", label: "Absent", color: "var(--action-danger)", type: "line" },
                  ]}
                />
                <AnalyticsChartCard
                  type="line"
                  label="Gate Traffic (7d)"
                  value={data.trends.gateTraffic7d.length ? `${data.trends.gateTraffic7d.reduce((a, b) => a + b.gateIn + b.gateOut, 0)} scans` : "no data"}
                  hint="entries vs exits per day"
                  href="/admin/movements"
                  icon={Zap}
                  height={180}
                  badgeVariant="entry"
                  xKey="day"
                  data={data.trends.gateTraffic7d.map((d) => ({ day: d.day.slice(5), in: d.gateIn, out: d.gateOut }))}
                  series={[
                    { key: "in", label: "Entries", color: "var(--action-success)", type: "line" },
                    { key: "out", label: "Exits", color: "var(--action-warning)", type: "line" },
                  ]}
                />
                <AnalyticsChartCard
                  type="bar"
                  label="Students by Department"
                  value={data.trends.studentsByDepartment.reduce((a, b) => a + b.count, 0)}
                  hint="active students, top 8"
                  href="/admin/students"
                  icon={Users}
                  height={180}
                  badgeVariant="success"
                  xKey="code"
                  data={data.trends.studentsByDepartment.map((d) => ({ code: d.code, count: d.count }))}
                  series={[{ key: "count", label: "Students", color: "var(--action-primary)", type: "bar" }]}
                />
              </div>
            )}
          </section>
        </WidgetBoundary>
      )}

      <WidgetBoundary name="PeoplePresence" title="Campus People & Attendance">
        <PeoplePresencePanel />
      </WidgetBoundary>

      <WidgetBoundary name="LiveLocation" title="Live Location (2D Campus Map)">
        <LiveLocationPanel height="380px" showShare />
      </WidgetBoundary>

      <WidgetBoundary name="ClassPulse" title="Class Pulse — polls across all classes" resetKey="polls">
        <ClassPulsePanel />
      </WidgetBoundary>

      {/* Live Telemetry & Infographics */}
      {data && (
        <WidgetBoundary name="TelemetryInfographics" title="Live Telemetry & Infographics">
          <section aria-label="Live telemetry and infographics" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-widest text-text-muted flex items-center gap-2">
                <Activity className="w-3.5 h-3.5" /> Live Telemetry &amp; Infographics
              </h2>
              <Link href="/admin/analytics" className="text-xs font-medium text-action-primary hover:underline">
                Full analytics →
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              <AnalyticsChartCard
                type="line"
                label="API Error Rate (24h)"
                value={`${(
                  (data.monitoring?.errorRate24h ?? []).reduce((a, b) => a + b, 0) /
                  Math.max(1, (data.monitoring?.errorRate24h ?? []).length)
                ).toFixed(1)}%`}
                hint="24h avg 5xx"
                href="/admin/health"
                icon={Activity}
                height={180}
                badgeVariant="entry"
                xKey="hour"
                data={(data.monitoring?.errorRate24h ?? []).map((rate, idx, arr) => ({
                  hour: `-${arr.length - 1 - idx}h`,
                  rate,
                }))}
                series={[{ key: "rate", label: "Error %", color: "var(--action-danger)", type: "line" }]}
              />

              <AnalyticsChartCard
                type="area"
                label="Audit Activity (7d)"
                value={(data.governance?.events7d ?? []).reduce((a, b) => a + b, 0)}
                hint="events logged"
                href="/admin/audit-logs"
                icon={Clock}
                height={180}
                badgeVariant="success"
                xKey="day"
                data={(data.governance?.events7d ?? []).map((events, idx, arr) => ({
                  day: idx === arr.length - 1 ? "Today" : `D-${arr.length - 1 - idx}`,
                  events,
                }))}
                series={[{ key: "events", label: "Audit Events", color: "var(--action-success)", type: "area" }]}
              />

              <AnalyticsChartCard
                type="bar"
                label="Scheduled Job Runs (14d)"
                value={(data.automation?.runs14d ?? []).reduce((a, b) => a + b, 0)}
                hint="total runs"
                href="/admin/ops"
                icon={Zap}
                height={180}
                badgeVariant="leave"
                xKey="day"
                data={(data.automation?.runs14d ?? []).map((runs, idx, arr) => ({
                  day: idx === arr.length - 1 ? "Today" : `D-${arr.length - 1 - idx}`,
                  runs,
                }))}
                series={[{ key: "runs", label: "Job Runs", color: "var(--action-primary)", type: "bar" }]}
              />

              <AnalyticsChartCard
                type="pie"
                label="Identity Mix"
                value={data.identity?.active ?? 0}
                hint={`${data.access?.activeCoverage ?? 100}% active`}
                href="/admin/users"
                icon={Users}
                height={180}
                badgeVariant="success"
                allowedTypes={["pie", "radial", "bar", "line"]}
                xKey="status"
                data={[
                  { status: "Active", count: data.identity?.active ?? 0 },
                  { status: "Suspended", count: data.identity?.suspended ?? 0 },
                  { status: "Deprovisioned", count: data.identity?.deprovisioned ?? 0 },
                ]}
                series={[{ key: "count", label: "Accounts", color: "var(--action-success)", type: "bar" }]}
              />

              <AnalyticsChartCard
                type="bar"
                label="Alert Severity"
                value={openAlerts}
                hint={hasCritical ? `${alerts.critical} critical` : "No critical"}
                href="/admin/alerts"
                icon={AlertTriangle}
                height={180}
                badgeVariant={hasCritical ? "error" : "dayout"}
                allowedTypes={["bar", "pie", "radial", "line"]}
                xKey="severity"
                data={[
                  { severity: "Critical", count: alerts.critical ?? 0 },
                  { severity: "High", count: alerts.high ?? 0 },
                  { severity: "Medium", count: alerts.medium ?? 0 },
                  { severity: "Low", count: alerts.low ?? 0 },
                ]}
                series={[{ key: "count", label: "Open Alerts", color: "var(--action-warning)", type: "bar" }]}
              />

              <AnalyticsChartCard
                type="radial"
                label="Gate Fleet Status"
                value={`${activeGates}/${totalGates}`}
                hint={totalGates - activeGates > 0 ? `${totalGates - activeGates} offline` : "All online"}
                href="/admin/gates"
                icon={Shield}
                height={180}
                badgeVariant={totalGates - activeGates > 0 ? "offline" : "success"}
                allowedTypes={["radial", "pie", "bar", "line"]}
                xKey="state"
                data={[
                  { state: "Online", count: activeGates },
                  { state: "Offline", count: Math.max(0, totalGates - activeGates) },
                ]}
                series={[{ key: "count", label: "Gates", color: "var(--action-primary)", type: "bar" }]}
              />
            </div>
          </section>
        </WidgetBoundary>
      )}

      {/* Demographics & Recent Campus Events */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-4">
          <WidgetBoundary name="GenderDonut" title="Student Gender Breakdown">
            <div className="surface-card bg-bg-surface p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-text-primary">Student Demographics</h3>
                <Link href="/admin/students" className="text-xs text-action-primary hover:underline">
                  Roster →
                </Link>
              </div>
              {statsLoading && !statsData ? (
                <div className="py-6 text-xs text-text-muted">Loading demographics…</div>
              ) : statsError && !statsData ? (
                <div className="py-4 text-xs text-action-danger flex items-center justify-between gap-2">
                  <span>Demographics unavailable: {statsError}</span>
                  <button
                    type="button"
                    onClick={() => statsRefresh()}
                    className="rounded-md border border-border px-2 py-1 text-xs hover:bg-bg-elevated"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <GenderDonutChart slices={genderSlices} centerLabel={String(statsData?.data?.total ?? 0)} />
              )}
            </div>
          </WidgetBoundary>

          <WidgetBoundary name="UsersByStatus" title="Active vs Suspended Users">
            <div className="surface-card bg-bg-surface p-4 sm:p-5 space-y-3">
              <h3 className="text-sm font-semibold text-text-primary">Account Status Split</h3>
              <DualSeriesBarChart
                data={[
                  {
                    label: "Identity",
                    a: data?.identity?.active ?? 0,
                    b: (data?.identity?.suspended ?? 0) + (data?.identity?.deprovisioned ?? 0),
                  },
                ]}
                seriesA={{ label: "Active", color: "var(--action-success)" }}
                seriesB={{ label: "Suspended + Deprovisioned", color: "var(--action-warning)" }}
                height={160}
              />
            </div>
          </WidgetBoundary>
        </div>

        <div className="lg:col-span-7">
          <div className="surface-card bg-bg-surface p-4 sm:p-5 h-full flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                <Clock className="w-4 h-4 text-text-muted" /> Recent Campus Events
              </h3>
              <Link href="/admin/audit-logs" className="text-xs font-medium text-action-primary hover:underline">
                Full audit trail →
              </Link>
            </div>
            {data && data.recentAuditEvents && data.recentAuditEvents.length > 0 ? (
              <div className="divide-y divide-border flex-1">
                {data.recentAuditEvents.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => setActiveAuditEvent(e)}
                    className="w-full text-left py-2.5 px-2 -mx-2 rounded-lg flex items-center justify-between gap-3 hover:bg-bg-elevated/50 transition"
                  >
                    <div className="min-w-0">
                      <code className="text-xs font-mono rounded bg-bg-elevated px-1.5 py-0.5 text-action-success">
                        {e.action}
                      </code>
                      <p className="text-xs text-text-muted mt-1 truncate">
                        {e.userName || e.userRole || "system"}
                      </p>
                    </div>
                    <span className="text-xs text-text-muted whitespace-nowrap shrink-0 tabular-nums">
                      {e.timestamp ? new Date(e.timestamp).toLocaleString("en-IN") : "—"}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                <p className="text-sm text-text-secondary">No recent security or gate events recorded.</p>
                <p className="text-xs text-text-muted mt-1">
                  Open{" "}
                  <Link href="/admin/reports" className="underline text-action-primary">
                    Reports &amp; Analytics
                  </Link>{" "}
                  for historical logs.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick Actions & Live Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-4">
          <WidgetBoundary name="QuickActions" title="Quick Actions">
            <QuickActions />
          </WidgetBoundary>
        </div>
        <div className="space-y-4">
          <WidgetBoundary name="LiveEvents" title="Live Events">
            <LiveEventsPanel />
          </WidgetBoundary>
        </div>
      </div>

      {/* Notifications & Continuity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <WidgetBoundary name="NotificationCenter" title="Notification Center">
          <NotificationCenter />
        </WidgetBoundary>
        <WidgetBoundary name="TaskContinuity" title="Task Continuity">
          <TaskContinuity />
        </WidgetBoundary>
      </div>

      <WidgetBoundary name="UnifiedCampusCalendar" title="Unified Campus Calendar">
        <UnifiedCampusCalendar />
      </WidgetBoundary>

      <EntityInspector inspection={auditEventInspection} onClose={() => setActiveAuditEvent(null)} />      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <AdminOverviewInner />
    </Suspense>
  );
}
