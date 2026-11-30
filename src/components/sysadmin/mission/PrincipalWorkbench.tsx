/**
 * Principal Workbench — fronts the Principal role in the consolidated dashboard.
 * Backed by the single high-context GET /api/principal/state (catalog-driven,
 * returns the whole principal surface in one call: identity, campus, autopilot,
 * pendingApprovals, highRisk, delegations, topologyAudit, activePolicies,
 * rolloverPreview, governance, auditTrail, retentionLedger, emergency,
 * campusBlocks). Rendered with the shared 4-tone system (Authority Scope ·
 * Closed-Loop State · Data Source & Freshness · Spatial Privacy) and the
 * universal context inspector (Press for Details).
 *
 * This is a front, not a new page — embedded in the More Modules workbench,
 * exactly like the admin composite modules.
 */
"use client";

import { useState } from "react";
import { usePrincipalState } from "@/hooks/usePrincipalState";
import { UniversalContextInspector, type UniversalContext } from "@/components/sysadmin/UniversalContextInspector";
import { useAuth } from "@/hooks/useAuth";
import { AuthorityTone, ClosedLoopTone, FreshnessTone, SpatialTone } from "@/components/admin/HighContextTones";
import PrincipalMissionControl from "@/components/principal/PrincipalExecutiveMissionControl";

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: "ok" | "warn" | "bad" | "muted" }) {
  const c = tone === "bad" ? "border-red-200 bg-red-50 text-red-700"
    : tone === "warn" ? "border-amber-200 bg-amber-50 text-amber-700"
    : tone === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : "border-neutral-200 bg-neutral-50 text-neutral-700";
  return (
    <div className={`rounded-lg border p-2.5 ${c}`}>
      <div className="text-[11px] opacity-70">{label}</div>
      <div className="text-sm font-semibold">{value}</div>
    </div>
  );
}

export function PrincipalWorkbench() {
  const { user } = useAuth();
  const { state, error } = usePrincipalState();
  const [ctx, setCtx] = useState<UniversalContext | null>(null);

  const onRole = user?.role === "principal" || user?.role === "sysadmin" || user?.role === "admin";
  const s = state;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <div className="text-sm font-semibold">Principal Front (Role-Scoped Command)</div>
          <div className="text-[11px] text-neutral-500">
            Live principal command surface · {onRole ? "you are Principal / Super Admin" : "read-only preview"} · {s ? `catalog v${s.catalogVersion}` : "loading"}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <AuthorityTone scope="meta_rule" />
          <ClosedLoopTone state={s ? "ACTIVE" : "PENDING"} />
          <FreshnessTone source="live_db" ageMs={0} />
          <SpatialTone tier="gate_scoped" />
        </div>
        <button onClick={() => setCtx({ decision: "direct", context: { entity: "principal_state", why: "Catalog-driven principal front. Single GET /api/principal/state returns the entire surface: identity, campus, autopilot outbox, pending approvals, high-risk, delegations, topology audit, active policies, rollover preview, governance matrix, audit trail, retention ledger, emergency lockdown, and strictly-static campus wayfinding blocks (zero GPS / geofence / biometric).", next: "Publish / rollback policies, sign quorum decisions, review escalations, export NAAC/NBA audit packs.", decisionNote: "Universal kernel: principal is a 2-person quorum authority; Immutable Meta-Rule: governance_matrix/RBAC edits always need Principal + SysAdmin." } })} className="text-[11px] underline text-neutral-500">
          Press for Context & Lineage
        </button>
      </div>

      {error && <div className="text-[11px] text-red-600 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

      {s && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Stat label="Campus" value={`${s.campus.totalStudents} students · ${s.campus.departments} depts`} />
            <Stat label="Eligibility" value={`${s.campus.eligibility.eligible} of ${s.campus.eligibility.total} eligible`} tone={s.campus.eligibility.detained > 0 ? "warn" : "ok"} />
            <Stat label="Autopilot outbox" value={`${s.autopilot.outboxPending} pending · ${s.autopilot.outboxDead} dead`} tone={s.autopilot.llmCircuitOpen ? "bad" : "muted"} />
            <Stat label="Emergency" value={s.emergency.lockdownActive ? "LOCKDOWN ACTIVE" : "Normal ops"} tone={s.emergency.lockdownActive ? "bad" : "ok"} />
          </div>

          {s.pendingApprovals.length > 0 && (
            <div>
              <div className="text-xs font-medium text-neutral-700 mb-1.5">Pending approvals ({s.pendingApprovals.length})</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {s.pendingApprovals.slice(0, 6).map((a) => (
                  <button key={a.id} onClick={() => setCtx({ decision: "quorum", context: { entity: "principal_approval", ref: a.id, why: `${a.changeType} → ${a.targetRef}. Drafted by ${a.drafterRole || "unknown"} (${a.draftedBy}). Policy status: ${a.policyStatus || "unresolved"}. Publish is only permitted once DRY_RUN_VERIFIED; the API re-checks server-side.`, next: "Sign the quorum decision via /api/principal/quorum/sign, or roll back via /api/principal/policy/publish-or-rollback.", decisionNote: "2-person quorum (Principal + second approver)." } })}
                    className="text-left rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 hover:bg-amber-100/60">
                    <div className="text-[11px] text-amber-800 font-medium">{a.changeType} · {a.status}</div>
                    <div className="text-[11px] text-neutral-600 mt-0.5">{a.targetRef}{a.summary ? ` — ${a.summary}` : ""}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {s.highRisk.length > 0 && (
            <div>
              <div className="text-xs font-medium text-red-700 mb-1.5">High-risk items ({s.highRisk.length})</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {s.highRisk.slice(0, 4).map((h) => (
                  <button key={h.id} onClick={() => setCtx({ decision: "quorum", context: { entity: "principal_high_risk", ref: h.id, why: `${h.kind}: ${h.subject || h.id}. Quorum action — Principal + a second approver (2-person rule). Requested by ${h.requestedBy || "unknown"}.`, next: "Resolve via /api/principal/quorum/sign; the Immutable Meta-Rule means meta-rules always need Principal + SysAdmin.", decisionNote: "High-risk quorum — 2-person rule." } })}
                    className="text-left rounded-lg border border-red-200 bg-red-50/60 p-2.5 hover:bg-red-100/60">
                    <div className="text-[11px] text-red-700 font-medium">{h.kind} · {h.status}</div>
                    <div className="text-[11px] text-neutral-600 mt-0.5">{h.subject || h.id}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {s.activePolicies.length > 0 && (
            <div>
              <div className="text-xs font-medium text-neutral-700 mb-1.5">Active policies ({s.activePolicies.length})</div>
              <div className="flex flex-wrap gap-1.5">
                {s.activePolicies.slice(0, 8).map((p) => (
                  <button key={p.key} onClick={() => setCtx({ decision: p.hasRollback ? "direct" : "quorum", context: { entity: "principal_policy", ref: p.key, why: `Policy ${p.key} v${p.version} (${p.domain}). Status ${p.status}. Rollback available: ${p.hasRollback ? "yes" : "no"}.`, next: "Roll back via /api/principal/policy/publish-or-rollback (auto-invalidate cache).", decisionNote: p.hasRollback ? "Direct — rollback is a safe inverse." : "Quorum — publish needs DRY_RUN_VERIFIED + second approver." } })}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 border text-[11px] bg-white text-neutral-700 hover:bg-neutral-50">
                    <span className="font-mono">{p.key} v{p.version}</span>
                    <span className="text-neutral-400">{p.status}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-neutral-600">
            <div className="rounded-lg border border-neutral-200 bg-white p-2.5">Delegations: <b className="text-neutral-900">{s.delegations.length}</b></div>
            <div className="rounded-lg border border-neutral-200 bg-white p-2.5">Topology audit: <b className="text-neutral-900">{s.topologyAudit.length}</b> ({s.topologyAudit.filter((t) => !t.acknowledged).length} unack.)</div>
            <div className="rounded-lg border border-neutral-200 bg-white p-2.5">Retention ledger: <b className="text-neutral-900">{s.retentionLedger.length}</b> policies</div>
            <div className="rounded-lg border border-neutral-200 bg-white p-2.5">Audit trail: <b className="text-neutral-900">{s.auditTrail.length}</b> events</div>
          </div>
        </>
      )}

      {!s && !error && <div className="text-[11px] text-neutral-500">Loading principal front…</div>}

      {ctx && <UniversalContextInspector context={ctx} open={!!ctx} onClose={() => setCtx(null)} />}
    </div>
  );
}

/**
 * The full Principal Executive Mission Control front — the 7 high-context
 * workbenches (Command & Pulse, Policy & Rollover, Quorum & Delegates, People &
 * Hierarchy, Institution & Ops, Governance, Telemetry) with press-for-Details,
 * step-up MFA, dry-run drawer, and lockdown controls. Rendered as the
 * principal front in the consolidated dashboard.
 */
export function PrincipalExecutiveFront() {
  const { state, loading } = usePrincipalState();
  return (
    <div>
      <div className="mb-3 flex items-center gap-2 text-[11px] text-neutral-500">
        <span className="font-medium text-neutral-700">Principal Executive Mission Control</span>
        {loading ? <span>connecting to /api/principal/state…</span> : <span>{state ? `catalog v${state.catalogVersion}` : "offline preview"}</span>}
      </div>
      <PrincipalMissionControl live={!!state} principalState={state} />
    </div>
  );
}
