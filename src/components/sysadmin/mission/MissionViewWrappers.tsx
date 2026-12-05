"use client";

// Mission view wrappers for the /sysadmin Mission Control dashboard.
// Each wrapper fetches its module's data, renders the Content + Drawer pair,
// and manages the selected-entity state. Previously these lived in standalone
// sub-pages; they are now views inside the single canonical dashboard.

import { useState } from "react";
import { Plus } from "lucide-react";
import { useDashboardData } from "@/hooks/useDashboardData";
import { useUIStore } from "@/stores/uiStore";
import { getAuthHeaders } from "@/lib/utils";
import { recordHref } from "@/lib/record-access";
import { Skeleton } from "@/components/ui/skeleton";

import { AlertsContent } from "@/components/sysadmin/domains/alerts/AlertsContent";
import { RunbooksContent } from "@/components/sysadmin/domains/alerts/RunbooksContent";
import { RunbooksDrawer } from "@/components/sysadmin/domains/alerts/RunbooksDrawer";
import { SafetyContent } from "@/components/sysadmin/domains/alerts/SafetyContent";
import { DepartmentsManager } from "@/components/sysadmin/domains/reference/DepartmentsManager";
import { CrudManager } from "@/components/sysadmin/CrudManager";
import { PersonProfileDrawer } from "@/components/sysadmin/PersonProfileDrawer";
import type {
  RunbooksData, RunbooksEntity,
  SafetyData,
} from "@/components/sysadmin/domains/alerts/types";
import type { AlertsData } from "@/components/sysadmin/domains/alerts/types";

import { FeatureFlagsContent } from "@/components/sysadmin/domains/platform/FeatureFlagsContent";
import { FeatureFlagsDrawer } from "@/components/sysadmin/domains/platform/FeatureFlagsDrawer";
import type {
  FeatureFlagsData, FeatureFlagsEntity,
} from "@/components/sysadmin/domains/platform/types";

import type { MaintenanceData } from "@/components/sysadmin/domains/automation/types";

import { PromotionsContent } from "@/components/sysadmin/domains/identity/PromotionsContent";
import type { PromotionsData } from "@/components/sysadmin/domains/identity/types";

import { HodIdInput } from "@/components/sysadmin/HodIdInput";

function Shell({ loading, error, children }: { loading: boolean; error: string | null; children: React.ReactNode }) {
  if (loading) return <Skeleton className="h-64 w-full" />;
  if (error)
    return (
      <div role="alert" className="surface-card p-4 text-sm" style={{ borderColor: "var(--action-danger)" }}>
        {error}
      </div>
    );
  return <>{children}</>;
}

export function AlertsMissionView() {
  const { data, loading, error } = useDashboardData<AlertsData>("/api/admin/alerts/overview");
  return (
    <Shell loading={loading} error={error}>
      {data && <AlertsContent data={data} />}
    </Shell>
  );
}

export function RunbooksMissionView() {
  const { data, loading, error, refresh } = useDashboardData<RunbooksData>("/api/admin/alerts/runbooks/overview");
  const [sel, setSel] = useState<RunbooksEntity | null>(null);
  return (
    <Shell loading={loading} error={error}>
      {data && <RunbooksContent data={data} onRowClick={setSel} />}
      <RunbooksDrawer entity={sel} onClose={() => setSel(null)} onMutate={refresh} />
    </Shell>
  );
}

export function SafetyMissionView() {
  const { data, loading, error, refresh } = useDashboardData<SafetyData>("/api/admin/alerts/safety/overview");
  return (
    <Shell loading={loading} error={error}>
      {data && <SafetyContent data={data} onRefresh={refresh} />}
    </Shell>
  );
}

/**
 * Combined Alerts & Safety view — one page, two responsive tabs.
 * Replaces the separate ?view=alerts and ?view=safety pages. Both endpoints
 * are fetched once (cached by useDashboardData) and the infographic panels are
 * memoized so tab switches don't recompute.
 */
export function AlertsSafetyMissionView() {
  const alerts = useDashboardData<AlertsData>("/api/admin/alerts/overview");
  const safety = useDashboardData<SafetyData>("/api/admin/alerts/safety/overview");
  const [tab, setTab] = useState<"alerts" | "safety">("alerts");
  const addToast = useUIStore((s) => s.addToast);

  const loading = alerts.loading || safety.loading;
  const error = alerts.error || safety.error;

  const tabs: Array<{ id: "alerts" | "safety"; label: string; badge?: number }> = [
    { id: "alerts", label: "Alerts", badge: alerts.data?.open ? Object.values(alerts.data.open).reduce((a, b) => a + b, 0) : 0 },
    { id: "safety", label: "Safety", badge: safety.data?.open_incidents ?? 0 },
  ];

  const logIncident = async () => {
    const title = window.prompt("Incident title");
    if (!title?.trim()) return;
    const message = window.prompt("Description") || title;
    const priority = (window.prompt("Severity (low/medium/high/critical)", "high") || "high").toLowerCase();
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({
          type: "incident",
          priority: ["low", "medium", "high", "critical"].includes(priority) ? priority : "high",
          title: title.trim(),
          message: message.trim(),
          recipient_id: "all",
          recipient_type: "all",
          channels: ["in_app"],
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
      addToast({ message: "Incident logged", variant: "success" });
      alerts.refresh?.();
    } catch (err) {
      addToast({ message: err instanceof Error ? err.message : "Failed to log", variant: "error" });
    }
  };

  return (
    <Shell loading={loading} error={error}>
      <div className="flex flex-col gap-4">
        {/* Responsive tab bar + log incident */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex gap-1 overflow-x-auto">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                  tab === t.id
                    ? "bg-emerald-500/15 text-action-success border border-emerald-500/30"
                    : "bg-bg-elevated/60 text-text-muted border border-transparent hover:bg-bg-elevated"
                }`}
              >
                {t.label}
                {typeof t.badge === "number" && t.badge > 0 && (
                  <span className={`px-1.5 py-0.5 rounded text-xs ${tab === t.id ? "bg-emerald-500/20 text-action-success" : "bg-bg-elevated text-text-muted"}`}>
                    {t.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={logIncident}
            className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-xs font-semibold text-white"
            style={{ backgroundColor: "var(--accent)" }}
          >
            <Plus className="size-3.5" /> Log incident
          </button>
        </div>

        {tab === "alerts" && alerts.data && <AlertsContent data={alerts.data} />}
        {tab === "safety" && safety.data && <SafetyContent data={safety.data} onRefresh={safety.refresh} />}
      </div>
    </Shell>
  );
}

interface StaffRow { id: string; name: string; email: string; role: string; state: string; created_at: string; }
interface StaffData { total: number; active: number; newThisWeek: number; suspended: number; activePct: number; rows: StaffRow[]; }

export function FeatureFlagsMissionView() {
  const { data, loading, error, refresh } = useDashboardData<FeatureFlagsData>("/api/admin/platform/feature-flags/overview");
  const [sel, setSel] = useState<FeatureFlagsEntity | null>(null);
  return (
    <Shell loading={loading} error={error}>
      {data && <FeatureFlagsContent data={data} onRowClick={setSel} onRefresh={refresh} />}
      <FeatureFlagsDrawer entity={sel} onClose={() => setSel(null)} onMutate={refresh} />
    </Shell>
  );
}

export function NotificationsMissionView() {
  return (
    <CrudManager
      resource="/api/admin/notifications"
      title="Notifications"
      description="Full control — create, edit, mark read, delete notifications."
      fields={[
        { name: "type", label: "Type", required: true, placeholder: "alert" },
        { name: "priority", label: "Priority", type: "select", required: true, options: [
          { value: "low", label: "Low" }, { value: "medium", label: "Medium" },
          { value: "high", label: "High" }, { value: "critical", label: "Critical" },
        ] },
        { name: "title", label: "Title", required: true },
        { name: "message", label: "Message", type: "textarea", required: true },
        { name: "recipient_id", label: "Recipient ID", required: true, placeholder: "user id / role / all" },
        { name: "recipient_type", label: "Recipient type", type: "select", required: true, options: [
          { value: "user", label: "User" }, { value: "role", label: "Role" },
          { value: "department", label: "Department" }, { value: "all", label: "All" }, { value: "parent", label: "Parent" },
        ] },
      ]}
      columns={[
        { key: "title", label: "Title" }, { key: "type", label: "Type" },
        { key: "priority", label: "Priority" }, { key: "recipient_type", label: "To" },
        { key: "read_at", label: "Read" },
      ]}
      searchKeys={["title", "message"]}
      kpi={[
        { label: "Total", field: "id" },
        { label: "Critical", field: "priority", equals: "critical" },
        { label: "High", field: "priority", equals: "high" },
        { label: "Unread", field: "read_at", equals: null },
      ]}
    />
  );
}

export function WebhooksMissionView() {
  return (
    <CrudManager
      resource="/api/admin/webhooks"
      title="Webhooks"
      description="Full control — add, edit, enable/disable, delete endpoints."
      fields={[
        { name: "name", label: "Name", required: true },
        { name: "url", label: "URL", required: true, placeholder: "https://…" },
        { name: "event", label: "Event", placeholder: "*" },
        { name: "secret", label: "Secret", type: "password" },
      ]}
      columns={[
        { key: "name", label: "Name" }, { key: "url", label: "URL" },
        { key: "event", label: "Event" }, { key: "enabled", label: "Enabled", status: true },
      ]}
      searchKeys={["name", "url"]}
      toggleField="enabled"
      kpi={[
        { label: "Total", field: "id" },
        { label: "Enabled", field: "enabled", equals: true },
        { label: "Disabled", field: "enabled", equals: false },
      ]}
    />
  );
}

export function ScheduledJobsMissionView() {
  return (
    <CrudManager
      resource="/api/admin/scheduled-jobs"
      title="Scheduled Jobs"
      description="Full control — create, edit cron, enable/pause, delete jobs."
      selectRows={(d) => (d as { rows?: Record<string, unknown>[] })?.rows ?? []}
      fields={[
        { name: "name", label: "Name", required: true },
        { name: "description", label: "Description", type: "textarea" },
        { name: "cron_expression", label: "Cron", placeholder: "0 * * * *" },
      ]}
      columns={[
        { key: "name", label: "Name" }, { key: "cron_expression", label: "Cron" },
        { key: "enabled", label: "Enabled", status: true }, { key: "last_run", label: "Last run" },
      ]}
      searchKeys={["name", "description"]}
      toggleField="enabled"
      kpi={[
        { label: "Total", field: "id" },
        { label: "Enabled", field: "enabled", equals: true },
        { label: "Paused", field: "enabled", equals: false },
      ]}
    />
  );
}

// jobs is an alias of scheduled-jobs (no separate read-only page).
export const JobsMissionView = ScheduledJobsMissionView;

export function MaintenanceMissionView() {
  return (
    <CrudManager
      resource="/api/admin/maintenance"
      title="Maintenance"
      description="Full control — schedule, edit, enable/disable, delete maintenance windows."
      fields={[
        { name: "name", label: "Name", required: true },
        { name: "description", label: "Description", type: "textarea" },
        { name: "starts_at", label: "Starts at", required: true, placeholder: "2026-12-01T22:00:00Z" },
        { name: "ends_at", label: "Ends at", required: true, placeholder: "2026-12-02T02:00:00Z" },
      ]}
      columns={[
        { key: "name", label: "Name" }, { key: "starts_at", label: "Starts" },
        { key: "ends_at", label: "Ends" }, { key: "enabled", label: "Enabled", status: true },
      ]}
      searchKeys={["name", "description"]}
      toggleField="enabled"
      kpi={[
        { label: "Total", field: "id" },
        { label: "Enabled", field: "enabled", equals: true },
        { label: "Disabled", field: "enabled", equals: false },
      ]}
    />
  );
}

export function PromotionsMissionView() {
  const { data, loading, error } = useDashboardData<PromotionsData>("/api/admin/promotions/overview");
  return (
    <Shell loading={loading} error={error}>
      {data && <PromotionsContent data={data} loading={loading} error={error} />}
    </Shell>
  );
}

export function DepartmentsMissionView() {
  return <DepartmentsManager />;
}

export function StaffMissionView() {
  // Staff roster — live from /api/admin/people/overview (counts + table).
  const { data, loading, error, refresh } = useDashboardData<StaffData>("/api/admin/people/overview");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [openProfile, setOpenProfile] = useState<string | null>(null);

  const rows = data?.rows ?? [];
  const roles = Array.from(new Set(rows.map((r) => r.role))).filter(Boolean);
  const filtered = rows.filter((r) => {
    if (role !== "all" && r.role !== role) return false;
    const q = query.trim().toLowerCase();
    if (q && !`${r.name} ${r.email} ${r.role}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const kpis = [
    { label: "Total", value: data?.total ?? 0, color: "var(--action-primary)" },
    { label: "Active", value: data?.active ?? 0, color: "var(--action-success)" },
    { label: "New · 7d", value: data?.newThisWeek ?? 0, color: "var(--action-info)" },
    { label: "Suspended", value: data?.suspended ?? 0, color: "var(--action-danger)" },
    { label: "Active %", value: `${data?.activePct ?? 0}%`, color: "var(--action-warning)" },
  ];

  return (
    <Shell loading={loading} error={error}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {kpis.map((k) => (
            <div key={k.label} className="surface-card p-3.5 flex flex-col gap-1 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg" style={{ borderLeft: `3px solid ${k.color}` }}>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{k.label}</div>
              <div className="text-2xl font-bold tabular-nums text-white">{k.value}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="relative">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name / email / role…"
              className="surface-card w-full sm:w-72 pl-3 pr-3 py-2 bg-bg-elevated text-sm text-white rounded-lg"
            />
          </div>
          <div className="flex items-center gap-2">
            <select value={role} onChange={(e) => setRole(e.target.value)} className="surface-card px-3 py-2 bg-bg-elevated text-sm text-white rounded-lg">
              <option value="all">All roles</option>
              {roles.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <button type="button" onClick={() => refresh()} className="px-3 min-h-[40px] rounded-xl border border-zinc-500/25 text-xs hover:bg-zinc-500/10">Refresh</button>
            <a
              href="/sysadmin?view=data&addUser=1"
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-xs font-semibold text-white"
              style={{ backgroundColor: "var(--accent)" }}
            >
              <Plus className="size-3.5" /> New user
            </a>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="text-xs text-zinc-500 py-6">No staff match.</p>
        ) : (
          <div className="surface-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-zinc-500 border-b border-white/10">
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">State</th>
                  <th className="px-3 py-2">Joined</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setOpenProfile(r.id)}
                    className="border-b border-white/5 hover:bg-zinc-500/5 transition-colors cursor-pointer"
                    title={`Open ${r.name || "this person"}'s full profile`}
                  >
                    <td className="px-3 py-2 font-medium text-white flex items-center gap-1.5">
                      <a
                        href={recordHref("user", r.id)}
                        onClick={(e) => e.stopPropagation()}
                        className="hover:text-[var(--accent)] hover:underline"
                        title={`Open full record for ${r.name || "this person"}`}
                      >
                        {r.name || "—"}
                      </a>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setOpenProfile(r.id); }}
                        className="text-[9px] text-zinc-500 hover:text-zinc-300"
                        title="Quick view"
                      >▸</button>
                    </td>
                    <td className="px-3 py-2 text-zinc-400">{r.email || "—"}</td>
                    <td className="px-3 py-2"><span className="px-1.5 py-0.5 rounded text-[10px] font-mono border border-zinc-500/25 text-zinc-300">{r.role}</span></td>
                    <td className="px-3 py-2">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${r.state === "ACTIVE" ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"}`}>{r.state}</span>
                    </td>
                    <td className="px-3 py-2 text-zinc-500">{r.created_at ? new Date(r.created_at).toLocaleDateString() : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {openProfile && <PersonProfileDrawer userId={openProfile} onClose={() => setOpenProfile(null)} />}
      </div>
    </Shell>
  );
}
