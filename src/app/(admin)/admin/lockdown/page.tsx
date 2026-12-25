"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useState } from "react";
import { ShieldAlert, ShieldOff, Loader2, Clock, Ban, CheckCircle2 } from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { SectionCard } from "@/components/admin/shared/SectionCard";
import { ConfirmDialog } from "@/components/admin/shared/ConfirmDialog";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuthHeaders } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { StepUpModal } from "@/components/shared/StepUpModal";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

interface LockdownRule {
  id: string;
  scope_type: string;
  target_values: string[];
  direction: string;
  status: "ACTIVE" | "PENDING_PRINCIPAL" | "LIFTED" | "EXPIRED" | string;
  public_message: string | null;
  expires_at: string | null;
  evacuation: boolean;
  initiated_by: string | null;
  approved_by: string | null;
}

const SCOPE_HUMAN: Record<string, string> = {
  campus: "Entire campus",
  gate: "Gate(s)",
  role: "Role",
  persona: "Persona",
  department: "Department",
  hostel_block: "Hostel block",
  class_section: "Class / section",
  user: "Individual",
};

/** Roles that may create a lockdown request (server: CREATE_ROLES). */
const CREATE_ROLES = ["admin", "sysadmin", "principal", "supervisor"];
/** Roles that may lift (server: LIFT_ROLES) — everything else can only request. */
const LIFT_ROLES = ["principal", "vice_principal", "sysadmin"];

/**
 * Admin Lockdown — emergency rule control for the admin console.
 *
 * Contract (enforced in /api/admin/lockdown, not by this page):
 *   GET     → data: rules[] (active + pending + auto-expired)
 *   POST    → { scope_type, target_values, direction, public_message,
 *               expires_at, evacuation } ; a campus-wide rule created by
 *             admin/supervisor parks as PENDING_PRINCIPAL (two-person
 *             sign-off) — the page must say so, not "in effect".
 *   DELETE  → { id, lift_reason }; lift authority is principal /
 *             delegated vice_principal / sysadmin, with step-up re-auth.
 * The page never implies a physical gate is locked by a UI switch: it
 * reports the rule's backend status and where enforcement actually happens.
 */
function AdminLockdownInner() {
  const { role } = useAuth();
  const [rules, setRules] = useState<LockdownRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({
    scope: "campus",
    direction: "BOTH",
    targets: "",
    message: "",
    expiryMinutes: 60,
    evacuation: false,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [formOk, setFormOk] = useState<string | null>(null);
  const [liftingId, setLiftingId] = useState<string | null>(null);
  const [liftReason, setLiftReason] = useState("");
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [pendingLift, setPendingLift] = useState<{ id: string; reason: string } | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const canCreate = !!role && CREATE_ROLES.includes(role);
  const canLift = !!role && LIFT_ROLES.includes(role);

  const load = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await fetch("/api/admin/lockdown", { headers: getAuthHeaders(), cache: "no-store" });
      const body = await res.json();
      if (!res.ok || !body?.success) {
        setApiError(typeof body?.error?.message === "string" ? body.error.message : `HTTP ${res.status}`);
        setRules([]);
      } else {
        setRules(Array.isArray(body.data) ? body.data : []);
      }
    } catch (e) {
      setApiError(e instanceof Error ? e.message : "Failed to load lockdown state");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    // 15s poll keeps pending/active state visible while a Principal approves.
    const t = setInterval(() => {
      if (!document.hidden) void load();
    }, 15_000);
    return () => clearInterval(t);
  }, [load]);

  const active = rules.filter((r) => r.status === "ACTIVE");
  const pending = rules.filter((r) => r.status === "PENDING_PRINCIPAL");

  const createRule = async () => {
    setBusy(true);
    setFormError(null);
    setFormOk(null);
    const target_values =
      draft.scope === "campus" ? [] : draft.targets.split(",").map((s) => s.trim()).filter(Boolean);
    const res = await fetch("/api/admin/lockdown", {
      method: "POST",
      headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({
        scope_type: draft.scope,
        target_values,
        direction: draft.direction,
        public_message: draft.message.trim(),
        expires_at:
          draft.scope === "campus"
            ? null
            : new Date(Date.now() + draft.expiryMinutes * 60_000).toISOString(),
        evacuation: draft.evacuation,
      }),
    }).catch(() => null);
    setBusy(false);
    if (!res) {
      setFormError("Network error — the request did not reach the server.");
      return;
    }
    const body = await res.json().catch(() => null);
    if (res.ok && body?.success) {
      const status: string = body.data?.status ?? "ACTIVE";
      setFormOk(
        status === "PENDING_PRINCIPAL"
          ? "Request recorded. A campus-wide lockdown created by your role requires Principal approval before it takes effect."
          : `Lockdown rule created and active for ${SCOPE_HUMAN[draft.scope] ?? draft.scope}.`,
      );
      setDraft((d) => ({ ...d, message: "", targets: "" }));
      await load();
    } else {
      setFormError(
        (typeof body?.error?.message === "string" ? body.error.message : "Failed to create lockdown rule") +
          ` (HTTP ${res.status})`,
      );
    }
  };

  const doLift = async (id: string, reason: string): Promise<boolean> => {
    const res = await fetch("/api/admin/lockdown", {
      method: "DELETE",
      headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ id, lift_reason: reason }),
    }).catch(() => null);
    if (!res) return false;
    const body = await res.json().catch(() => null);
    if (res.ok && body?.success) {
      setLiftingId(null);
      setLiftReason("");
      await load();
      return true;
    }
    if (body?.error?.code === "STEP_UP_REQUIRED" || res.status === 401) {
      setPendingLift({ id, reason });
      setStepUpOpen(true);
      return false;
    }
    alert(`Lift failed: ${body?.error?.message ?? `HTTP ${res.status}`}`);
    return false;
  };

  const onStepUpSuccess = () => {
    setStepUpOpen(false);
    if (pendingLift) {
      void doLift(pendingLift.id, pendingLift.reason);
      setPendingLift(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 p-4 md:p-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader
        title="Emergency Lockdown"
        subtitle="Create, track, and lift lockdown rules — backend-enforced state"
        onRefresh={load}
      />

      <ContextSituationBar
        roleLabel={role ?? "Admin"}
        purpose="Broadcast or lift a campus-wide gate lockdown"
        why="A lockdown rule blocks unauthorized movement at the gate scan layer; the rule's backend status is the source of truth, not the UI."
        contextLabel="Emergency lockdown control"
        statusTone={active.length > 0 ? "critical" : pending.length > 0 ? "warn" : "ok"}
        statusPill={`${active.length} active · ${pending.length} pending`}
        statusSummary={
          active.length > 0
            ? `${active.length} lockdown rule${active.length === 1 ? "" : "s"} currently in effect.`
            : pending.length > 0
              ? `${pending.length} request awaiting Principal approval.`
              : "No lockdown in effect — gates are in normal operation."
        }
      />

      {apiError && (
        <div className="surface-card bg-rose-500/5 p-3 text-sm" role="alert">
          <p className="font-medium text-action-danger">Lockdown state unavailable: {apiError}</p>
          <p className="text-xs text-text-muted mt-0.5">
            Until this clears, do not assume no lockdown is in effect — check with the Principal&rsquo;s office.
          </p>
        </div>
      )}

      {/* Active rules */}
      <WidgetBoundary title="Active lockdowns">
        {active.length === 0 ? (
          <SectionCard title="No active lockdown" description="All gates are in normal operation" icon={ShieldOff} iconTone="default">
            <p className="text-sm text-text-secondary">
              No ACTIVE lockdown rule exists in the backend. Gate movement is unblocked.
            </p>
          </SectionCard>
        ) : (
          <div className="space-y-3">
            {active.map((r) => (
              <SectionCard
                key={r.id}
                title={`Lockdown in effect — ${SCOPE_HUMAN[r.scope_type] ?? r.scope_type}`}
                description={`${r.direction}${r.evacuation ? " · evacuation mode" : ""}${r.target_values.length ? ` · ${r.target_values.join(", ")}` : ""}`}
                icon={ShieldAlert}
                iconTone="accent"
              >
                <div className="space-y-2.5">
                  {r.public_message && (
                    <p className="text-sm text-text-secondary">
                      <strong>Message:</strong> {r.public_message}
                    </p>
                  )}
                  <div className="text-xs text-text-muted flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      {r.expires_at
                        ? `Auto-expires ${new Date(r.expires_at).toLocaleString("en-IN")}`
                        : "No auto-expiry"}
                    </span>
                    <span>Enforced at the gate scan layer while this rule is ACTIVE.</span>
                  </div>
                  {canLift ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setLiftingId(r.id);
                          setLiftReason("");
                        }}
                        className="surface-card inline-flex items-center gap-2 px-4 py-2.5 bg-action-danger hover:bg-action-danger text-white text-xs font-bold disabled:opacity-50"
                      >
                        <Ban className="w-4 h-4" /> Lift this rule
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-text-muted">
                      Lift authority: Principal (or a delegated Vice-Principal / SysAdmin break-glass).
                      Your role (<b>{role}</b>) can create and monitor but not lift.
                    </p>
                  )}
                </div>
              </SectionCard>
            ))}
          </div>
        )}
      </WidgetBoundary>

      {/* Pending Principal approval */}
      {pending.length > 0 && (
        <WidgetBoundary title="Awaiting Principal approval">
          <div className="space-y-3">
            {pending.map((r) => (
              <SectionCard
                key={r.id}
                title={`Pending co-sign — ${SCOPE_HUMAN[r.scope_type] ?? r.scope_type} lockdown`}
                description={r.public_message ?? "No public message"}
                icon={Clock}
                iconTone="accent"
              >
                <p className="text-xs text-text-secondary">
                  This rule is <b>not yet in effect</b>. Campus-wide lockdowns requested by
                  Admin/Supervisor park here until the Principal approves (two-person sign-off).
                  {r.expires_at && <> It auto-expires {new Date(r.expires_at).toLocaleString("en-IN")} if unapproved.</>}
                </p>
              </SectionCard>
            ))}
          </div>
        </WidgetBoundary>
      )}

      {/* Create form — only for initiator roles */}
      {canCreate && (
        <WidgetBoundary title="Create lockdown rule">
          <SectionCard
            title="Initiate lockdown"
            description="Creates a rule in the backend; status is decided by your role, not by this form."
            icon={ShieldAlert}
            iconTone="accent"
          >
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-text-secondary block mb-1">Scope</span>
                  <select
                    value={draft.scope}
                    onChange={(e) => setDraft((d) => ({ ...d, scope: e.target.value }))}
                    className="surface-card w-full px-3 py-2.5 bg-bg-elevated text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
                  >
                    {Object.entries(SCOPE_HUMAN).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-text-secondary block mb-1">Direction</span>
                  <select
                    value={draft.direction}
                    onChange={(e) => setDraft((d) => ({ ...d, direction: e.target.value }))}
                    className="surface-card w-full px-3 py-2.5 bg-bg-elevated text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
                  >
                    <option value="BOTH">Both IN and OUT</option>
                    <option value="IN">IN (entry) only</option>
                    <option value="OUT">OUT (exit) only</option>
                  </select>
                </label>
                {draft.scope !== "campus" ? (
                  <label className="block">
                    <span className="text-xs font-semibold text-text-secondary block mb-1">
                      Targets (comma-separated, required)
                    </span>
                    <input
                      value={draft.targets}
                      onChange={(e) => setDraft((d) => ({ ...d, targets: e.target.value }))}
                      placeholder={
                        draft.scope === "gate" ? "e.g. main, back" : draft.scope === "hostel_block" ? "e.g. B2, C1" : "target value(s)"
                      }
                      className="surface-card w-full px-3 py-2.5 bg-bg-elevated text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
                    />
                  </label>
                ) : (
                  <div className="self-end text-xs text-text-muted">Campus scope needs no targets.</div>
                )}
              </div>
              <label className="block">
                <span className="text-xs font-semibold text-text-secondary block mb-1">
                  Public message (required — shown to operators & affected users)
                </span>
                <input
                  value={draft.message}
                  onChange={(e) => setDraft((d) => ({ ...d, message: e.target.value }))}
                  placeholder="e.g. Emergency: seal campus until further notice"
                  className="surface-card w-full px-3 py-2.5 bg-bg-elevated text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
                />
              </label>
              {draft.scope !== "campus" && (
                <label className="block w-full sm:w-48">
                  <span className="text-xs font-semibold text-text-secondary block mb-1">
                    Auto-expiry (minutes, required for scoped holds)
                  </span>
                  <input
                    type="number"
                    min={5}
                    value={draft.expiryMinutes}
                    onChange={(e) => setDraft((d) => ({ ...d, expiryMinutes: Number(e.target.value) || 0 }))}
                    className="surface-card w-full px-3 py-2.5 bg-bg-elevated text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
                  />
                </label>
              )}
              <label className="flex items-center gap-2 text-sm text-text-secondary">
                <input
                  type="checkbox"
                  checked={draft.evacuation}
                  onChange={(e) => setDraft((d) => ({ ...d, evacuation: e.target.checked }))}
                  className="accent-action-danger"
                />
                Evacuation mode — allow OUT (egress) while blocking IN
              </label>

              {formError && (
                <div className="surface-card bg-rose-500/10 p-2.5 text-xs text-action-danger">{formError}</div>
              )}
              {formOk && (
                <div className="surface-card bg-emerald-500/10 p-2.5 text-xs text-action-success flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {formOk}
                </div>
              )}

              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-amber-600/90">
                  A campus-wide rule from your role needs Principal approval before it takes effect.
                </p>
                <button
                  type="button"
                  onClick={() => void createRule()}
                  disabled={
                    busy ||
                    !draft.message.trim() ||
                    (draft.scope !== "campus" && (!draft.targets.trim() || !draft.expiryMinutes))
                  }
                  className="surface-card inline-flex items-center gap-2 px-4 py-2.5 bg-action-danger hover:bg-rose-600 text-white text-xs font-bold disabled:opacity-50 shrink-0"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldAlert className="w-4 h-4" />}
                  Create rule
                </button>
              </div>
            </div>
          </SectionCard>
        </WidgetBoundary>
      )}

      {/* Lift reason dialog */}
      <ConfirmDialog
        open={liftingId !== null}
        onClose={() => {
          setLiftingId(null);
          setLiftReason("");
        }}
        title="Lift lockdown rule?"
        body={
          <div className="space-y-3">
            <p>
              The rule returns the scope to normal operation for everyone it covered.
              A reason is mandatory and is written to the audit trail; lifting may
              require step-up re-authentication.
            </p>
            <textarea
              value={liftReason}
              onChange={(e) => setLiftReason(e.target.value)}
              rows={3}
              placeholder="Lift reason (required)"
              className="w-full rounded-lg border border-border bg-bg-base p-2.5 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
            />
          </div>
        }
        confirmText="Lift rule"
        onConfirm={() => {
          if (!liftingId || !liftReason.trim()) return;
          void doLift(liftingId, liftReason.trim());
        }}
        variant="destructive"
      />

      <StepUpModal open={stepUpOpen} onClose={() => setStepUpOpen(false)} onSuccess={onStepUpSuccess} />
      <DrillDownNav links={[
        { href: "/admin/overview", label: "Overview" },
        { href: "/admin/gates", label: "Gates" },
        { href: "/admin/audit-logs", label: "Audit Logs" },
      ]} />
    </div>
  );
}

export default function AdminLockdownPage() {
  return <AdminLockdownInner />;
}
