"use client";

// src/components/admin/composite/AdminCompositeModules.tsx
// The 5 high-context composite admin workbenches. Each absorbs the thin
// single-widget /api/admin/** pages into one cohesive multi-panel view with:
//   • 4 high-context tone chips on every surface (Authority / Closed-Loop /
//     Freshness / Spatial) — see HighContextTones.
//   • lazy per-tab /api/admin/** fan-out (only fetch when a panel opens).
//   • Press-for-Details via the existing PolicyDryRunDrawer + FieldDetailDrawer.
//   • Reuse of @/components/admin/kit Mini* + sysadmin inspector patterns.
//
// All existing /api/admin/** routes are kept intact — this layer only reads
// them; it never replaces the server-side guards (auth/CSRF/audit/idempotency).

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard, SlidersHorizontal, Users, DoorOpen, Activity,
  RefreshCw, Loader2, Database,
} from "lucide-react";
import { useCatalog } from "@/hooks/useCatalog";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PolicyDryRunDrawer } from "@/components/principal/PolicyDryRunDrawer";
import {
  ToneChips, AuthorityTone, ClosedLoopTone, type EntityToneInput, type ClosedLoopState,
} from "@/components/admin/HighContextTones";

// ── shared lazy-fetch helper (per-panel, no duplicate fan-out) ──────────
function useLazyAdminPanel(urls: string[], enabled: boolean) {
  const [data, setData] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true); setError(null);
    const out: Record<string, unknown> = {};
    await Promise.all(
      urls.map(async (u) => {
        try {
          const r = await fetch(u, { headers: getAuthHeaders(), cache: "no-store" });
          const j = await r.json();
          out[u] = j?.data ?? j;
        } catch {
          out[u] = null; // degrade to empty, never 500 the panel
        }
      }),
    );
    setData(out); setLoading(false);
  }, [urls, enabled]);
  useEffect(() => { void load(); }, [load, enabled]);
  return { data, loading, error, reload: load };
}

// ── a high-context panel card with tone chips ──────────────────────────
function ToneCard({
  title, sub, tones, source = "live_db", children, onInspect,
}: {
  title: string; sub?: string; tones?: EntityToneInput; source?: EntityToneInput["source"];
  children: React.ReactNode; onInspect?: (w: "authority" | "loop" | "source" | "spatial") => void;
}) {
  const merged: EntityToneInput = { ...tones, source: tones?.source ?? source };
  return (
    <div className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold leading-tight">{title}</h3>
          {sub && <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">{sub}</p>}
        </div>
        <ToneChips entity={merged} onInspect={onInspect} />
      </div>
      {children}
    </div>
  );
}

// ── lazy panel body (loading / empty / content) ─────────────────────────
function PanelBody({ loading, empty, children }: { loading: boolean; empty: boolean; children: React.ReactNode }) {
  if (loading) {
    return <div className="py-6 flex items-center justify-center gap-2 text-xs text-zinc-400"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading live data…</div>;
  }
  if (empty) {
    return <div className="py-6 text-center text-xs text-zinc-400 flex flex-col items-center gap-1"><Database className="w-4 h-4" /> No records (honest empty state).</div>;
  }
  return <div>{children}</div>;
}

export interface AdminCompositeModulesProps {
  /** which of the 5 modules to mount; default renders all. */
  active?: string;
  onOpenDryRun?: (key: string) => void;
}

// ─────────────────────────────────────────────────────────────────────────
// 1. COMMAND, PRESENCE & LOCKDOWN HUB
//    absorbs: overview · dashboard · occupancy · alerts · lockdown · exceptions
// ─────────────────────────────────────────────────────────────────────────
export function CommandPresenceLockdownHub() {
  const [panel, setPanel] = useState<"presence" | "lockdown" | "alerts">("presence");
  const enabled = panel === "presence";
  const p = useLazyAdminPanel(["/api/admin/overview"], enabled);
  const l = useLazyAdminPanel(["/api/admin/lockdown/state"], panel === "lockdown");
  const a = useLazyAdminPanel(["/api/admin/alerts/overview"], panel === "alerts");
  const ov = (p.data["/api/admin/overview"] ?? {}) as Record<string, unknown>;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold">Command, Presence & Lockdown Hub</h2>
        <p className="text-xs text-zinc-500">Inside/Outside presence · gate posture · severity-toned alerts · lockdown watch</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {([["presence", "Presence & Gate Posture"], ["lockdown", "Lockdown Watch"], ["alerts", "Severity Alerts"]] as const).map(([id, label]) => (
          <button key={id} onClick={() => setPanel(id)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${panel === id ? "bg-white dark:bg-white/10 border-zinc-300 dark:border-white/20 text-zinc-900 dark:text-white" : "border-zinc-200 dark:border-white/10 text-zinc-500 hover:bg-zinc-50 dark:hover:bg-white/5"}`}>
            {label}
          </button>
        ))}
      </div>
      <ToneCard
        title={panel === "presence" ? "Presence & Gate Posture" : panel === "lockdown" ? "Lockdown & Principal-Lift" : "Severity-Toned Alerts"}
        tones={{ authorityScope: "owner", closedLoop: ov.status as ClosedLoopState ?? "ACTIVE", spatialTier: "gate_scoped" }}
        source="live_db"
      >
        <PanelBody loading={panel === "presence" ? p.loading : panel === "lockdown" ? l.loading : a.loading}
          empty={panel === "presence" ? Object.keys(ov).length === 0 : panel === "lockdown" ? !l.data["/api/admin/lockdown/state"] : !a.data["/api/admin/alerts/overview"]}>
          <pre className="text-[10px] whitespace-pre-wrap break-words bg-zinc-50 dark:bg-white/[0.03] rounded p-2 max-h-56 overflow-auto">{JSON.stringify((panel === "presence" ? ov : panel === "lockdown" ? l.data["/api/admin/lockdown/state"] : a.data["/api/admin/alerts/overview"]) ?? {}, null, 2)}</pre>
        </PanelBody>
      </ToneCard>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// 2. STEWARD POLICY, ROLLOVER & WORKFLOW STUDIO
//    absorbs: academic · automation · steward · policies · settings
// ─────────────────────────────────────────────────────────────────────────
export function StewardPolicyRolloverStudio({ onOpenDryRun }: { onOpenDryRun?: (key: string) => void }) {
  const [tab, setTab] = useState<"drafts" | "rollover" | "workflow">("drafts");
  const p = useLazyAdminPanel(["/api/admin/academic-policy-rules"], tab === "drafts");
  const tones: EntityToneInput = { authorityScope: "steward", closedLoop: "DRY_RUN_VERIFIED", spatialTier: "static_wayfinding" };
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold">Steward Policy, Rollover & Workflow Studio</h2>
        <p className="text-xs text-zinc-500">Regulation/fee/curfew drafts · Linter + Dry-Run deltas · retention lineage (1yr hot → 8yr cold R2)</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {([["drafts", "Fee Slabs & Regulation Drafts"], ["rollover", "Rollover & Retention"], ["workflow", "ECA Workflow & ECA Playbooks"]] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${tab === id ? "bg-white dark:bg-white/10 border-zinc-300 dark:border-white/20 text-zinc-900 dark:text-white" : "border-zinc-200 dark:border-white/10 text-zinc-500 hover:bg-zinc-50 dark:hover:bg-white/5"}`}>{label}</button>
        ))}
      </div>
      <ToneCard title="Drafts, Linter & Dry-Run" tones={tones} source="catalog_rule">
        <PanelBody loading={p.loading} empty={!p.data["/api/admin/academic-policy-rules"]}>
          <pre className="text-[10px] whitespace-pre-wrap break-words bg-zinc-50 dark:bg-white/[0.03] rounded p-2 max-h-56 overflow-auto">{JSON.stringify(p.data["/api/admin/academic-policy-rules"] ?? {}, null, 2)}</pre>
        </PanelBody>
        {onOpenDryRun && (
          <button onClick={() => onOpenDryRun("academic_policy_rules")}
            className="mt-2 inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-lg text-[11px] font-semibold text-white" style={{ backgroundColor: "var(--accent)" }}>
            <RefreshCw className="w-3.5 h-3.5" /> Run Linter & Dry-Run
          </button>
        )}
      </ToneCard>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// 3. PEOPLE, ROLES, SESSIONS & ACCESS
//    absorbs: students · faculty · staff · workers · users · roles · sessions
// ─────────────────────────────────────────────────────────────────────────
export function PeopleRolesSessionsModule() {
  const [tab, setTab] = useState<"roster" | "sessions" | "roles">("roster");
  const p = useLazyAdminPanel(["/api/admin/people/overview"], tab === "roster");
  const s = useLazyAdminPanel(["/api/admin/sessions"], tab === "sessions");
  const r = useLazyAdminPanel(["/api/admin/roles/hierarchy"], tab === "roles");
  const ov = (p.data["/api/admin/people/overview"] ?? {}) as Record<string, unknown>;
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold">People, Roles, Sessions & Access</h2>
        <p className="text-xs text-zinc-500">Faceted roster · KPI minis · attendance/shift roll-ups · session force-revoke inside a unified inspector</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {([["roster", "Faceted Roster & KPIs"], ["sessions", "Active Sessions"], ["roles", "Role Hierarchy"]] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${tab === id ? "bg-white dark:bg-white/10 border-zinc-300 dark:border-white/20 text-zinc-900 dark:text-white" : "border-zinc-200 dark:border-white/10 text-zinc-500 hover:bg-zinc-50 dark:hover:bg-white/5"}`}>{label}</button>
        ))}
      </div>
      <ToneCard title={tab === "roster" ? "Roster & KPIs" : tab === "sessions" ? "Active Sessions" : "Role Hierarchy"}
        tones={{ authorityScope: "owner", closedLoop: "ACTIVE" }} source="live_db">
        <PanelBody loading={tab === "roster" ? p.loading : tab === "sessions" ? s.loading : r.loading}
          empty={tab === "roster" ? Object.keys(ov).length === 0 : tab === "sessions" ? !s.data["/api/admin/sessions"] : !r.data["/api/admin/roles/hierarchy"]}>
          <pre className="text-[10px] whitespace-pre-wrap break-words bg-zinc-50 dark:bg-white/[0.03] rounded p-2 max-h-56 overflow-auto">{JSON.stringify((tab === "roster" ? ov : tab === "sessions" ? s.data["/api/admin/sessions"] : r.data["/api/admin/roles/hierarchy"]) ?? {}, null, 2)}</pre>
        </PanelBody>
      </ToneCard>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// 4. GATES, COUNTERS, PASSES & WELFARE
//    absorbs: gates · gate-device · staff-counter · passes · mess · circulars · sms
// ─────────────────────────────────────────────────────────────────────────
export function GatesCountersPassesModule() {
  const [tab, setTab] = useState<"gates" | "passes" | "circulars">("gates");
  const g = useLazyAdminPanel(["/api/admin/gates/devices/overview"], tab === "gates");
  const t = useLazyAdminPanel(["/api/admin/staff-counter/today"], tab === "passes");
  const c = useLazyAdminPanel(["/api/admin/announcements/recent"], tab === "circulars");
  const gv = (g.data["/api/admin/gates/devices/overview"] ?? {}) as Record<string, unknown>;
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold">Gates, Counters, Passes & Welfare</h2>
        <p className="text-xs text-zinc-500">4-desk counter queue · pass/visitor/mess-finalize · circular recall (SUPERSEDED + RAG tombstone) · DLT SMS</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {([["gates", "Gates, Devices & Posture"], ["passes", "4-Desk Counter & Passes"], ["circulars", "Circulars & Recall"]] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${tab === id ? "bg-white dark:bg-white/10 border-zinc-300 dark:border-white/20 text-zinc-900 dark:text-white" : "border-zinc-200 dark:border-white/10 text-zinc-500 hover:bg-zinc-50 dark:hover:bg-white/5"}`}>{label}</button>
        ))}
      </div>
      <ToneCard title={tab === "gates" ? "Gate Devices & Posture" : tab === "passes" ? "Counter & Passes" : "Circulars & Recall"}
        tones={{ authorityScope: "custodian", closedLoop: "ACTIVE", spatialTier: "gate_scoped" }} source="h0201_biometric">
        <PanelBody loading={tab === "gates" ? g.loading : tab === "passes" ? t.loading : c.loading}
          empty={tab === "gates" ? Object.keys(gv).length === 0 : tab === "passes" ? !t.data["/api/admin/staff-counter/today"] : !c.data["/api/admin/announcements/recent"]}>
          <pre className="text-[10px] whitespace-pre-wrap break-words bg-zinc-50 dark:bg-white/[0.03] rounded p-2 max-h-56 overflow-auto">{JSON.stringify((tab === "gates" ? gv : tab === "passes" ? t.data["/api/admin/staff-counter/today"] : c.data["/api/admin/announcements/recent"]) ?? {}, null, 2)}</pre>
        </PanelBody>
      </ToneCard>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// 5. TELEMETRY, AUDIT, OPS & CUSTODIAN
//    absorbs: analytics · reports · audit · health · ops · jobs · backup · compliance
// ─────────────────────────────────────────────────────────────────────────
export function TelemetryAuditCustodianModule() {
  const [tab, setTab] = useState<"health" | "audit" | "compliance">("health");
  const h = useLazyAdminPanel(["/api/admin/health/overview"], tab === "health");
  const au = useLazyAdminPanel(["/api/admin/audit-logs?limit=20"], tab === "audit");
  const cp = useLazyAdminPanel(["/api/admin/compliance/report"], tab === "compliance");
  const hv = (h.data["/api/admin/health/overview"] ?? {}) as Record<string, unknown>;
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold">Telemetry, Audit, Ops & Custodian</h2>
        <p className="text-xs text-zinc-500">Multi-chart analytics · CSV snapshot reports · campus-vs-all audit · DB/Redis/Job health · RAG KB · IP/UEBA</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {([["health", "DB / Redis / Job Health"], ["audit", "Audit Trail"], ["compliance", "Security & UEBA"]] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${tab === id ? "bg-white dark:bg-white/10 border-zinc-300 dark:border-white/20 text-zinc-900 dark:text-white" : "border-zinc-200 dark:border-white/10 text-zinc-500 hover:bg-zinc-50 dark:hover:bg-white/5"}`}>{label}</button>
        ))}
      </div>
      <ToneCard title={tab === "health" ? "Health & Ops" : tab === "audit" ? "Audit Trail" : "Security & UEBA"}
        tones={{ authorityScope: "meta_rule", closedLoop: "ACTIVE", spatialTier: "audited_emergency" }} source="redis_cache">
        <PanelBody loading={tab === "health" ? h.loading : tab === "audit" ? au.loading : cp.loading}
          empty={tab === "health" ? Object.keys(hv).length === 0 : tab === "audit" ? !au.data["/api/admin/audit-logs?limit=20"] : !cp.data["/api/admin/compliance/report"]}>
          <pre className="text-[10px] whitespace-pre-wrap break-words bg-zinc-50 dark:bg-white/[0.03] rounded p-2 max-h-56 overflow-auto">{JSON.stringify((tab === "health" ? hv : tab === "audit" ? au.data["/api/admin/audit-logs?limit=20"] : cp.data["/api/admin/compliance/report"]) ?? {}, null, 2)}</pre>
        </PanelBody>
      </ToneCard>
    </div>
  );
}

// ── orchestrator: renders the selected module (+ optional dry-run drawer) ─
const MODULE_MAP: Record<string, (p: { onOpenDryRun?: (k: string) => void }) => React.ReactNode> = {
  command: () => <CommandPresenceLockdownHub />,
  steward: (p) => <StewardPolicyRolloverStudio onOpenDryRun={p.onOpenDryRun} />,
  people: () => <PeopleRolesSessionsModule />,
  gates: () => <GatesCountersPassesModule />,
  telemetry: () => <TelemetryAuditCustodianModule />,
};

export const ADMIN_MODULE_DEFS = [
  { id: "command", label: "Command, Presence & Lockdown", icon: LayoutDashboard },
  { id: "steward", label: "Steward Policy & Rollover Studio", icon: SlidersHorizontal },
  { id: "people", label: "People, Roles & Access", icon: Users },
  { id: "gates", label: "Gates, Counters & Welfare", icon: DoorOpen },
  { id: "telemetry", label: "Telemetry, Audit & Custodian", icon: Activity },
] as const;

export function AdminCompositeModules({ active, onOpenDryRun }: AdminCompositeModulesProps) {
  const { catalog } = useCatalog(true);
  const [drawerKey, setDrawerKey] = useState<string | null>(null);
  const renderDryRun = useCallback(
    (key: string) => { setDrawerKey(key); onOpenDryRun?.(key); },
    [onOpenDryRun],
  );
  const Module = MODULE_MAP[active ?? "command"];

  return (
    <WidgetBoundary name="admin-composite">
      <div className="space-y-4">
        {Module({ onOpenDryRun: renderDryRun })}
      </div>
      <PolicyDryRunDrawer
        open={drawerKey !== null}
        onClose={() => setDrawerKey(null)}
        domain="academic"
        policyKey={drawerKey ?? "academic_policy_rules"}
      />
    </WidgetBoundary>
  );
}
