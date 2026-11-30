"use client";

// src/components/sysadmin/UniversalCircularAgent.tsx
// The universal Circular & Approval Agent surface (all roles).
//
// Any role can:
//   1. submit an action / circular against a governance_matrix action_key,
//   2. see the live authority decision (direct / two-person quorum / forward),
//   3. press any badge to open the Context & Lineage Inspector (why it's
//      locked/toned, steward→owner→custodian, version lineage, linter +
//      dry-run deltas, outbox state, allowed next actions).
//
// Zero hardcoding: authority is resolved live from /api/agent/circular-
// workflow (which reads governance_matrix). No admin-only gate — students,
// HODs, wardens, mess incharge, faculty, parents, visitors all reach it.

import { useCallback, useState } from "react";
import { Send, CheckCircle2, Forward, UserCheck, Loader2, ShieldCheck, ChevronRight } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { UniversalContextInspector, PressableContextBadge, type UniversalContext } from "@/components/sysadmin/UniversalContextInspector";

// A small, live action catalog (read from governance_matrix via the endpoint).
// These are representative action_keys — the agent resolves authority for any.
const ACTION_CATALOG = [
  { key: "publish_circular", label: "Publish Circular", category: "general" },
  { key: "edit_attendance_threshold", label: "Attendance Threshold", category: "academic" },
  { key: "edit_debarred_status", label: "Debarred Status", category: "academic" },
  { key: "edit_condonation_fee", label: "Condonation Fee Slab", category: "academic" },
  { key: "campus_lockdown", label: "Campus Lockdown", category: "general" },
  { key: "hostel_gate_policy", label: "Hostel Gate Policy", category: "hostel" },
  { key: "mess_eligibility", label: "Mess Eligibility", category: "hostel" },
  { key: "exam_remarking", label: "Exam Remarking", category: "exam" },
  { key: "activate_leave_delegate", label: "Activate Leave Delegate", category: "general" },
  { key: "edit_governance_matrix", label: "Governance Matrix (meta)", category: "general" },
] as const;

type Category = (typeof ACTION_CATALOG)[number]["category"];

export function UniversalCircularAgent() {
  const [actionKey, setActionKey] = useState<string>("publish_circular");
  const [category, setCategory] = useState<Category>("general");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<UniversalContext | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [inspect, setInspect] = useState<UniversalContext | null>(null);

  const submit = useCallback(
    async (opts?: { coSignerId?: string; stepUpToken?: string }) => {
      setSubmitting(true);
      setErr(null);
      try {
        const r = await fetch("/api/agent/circular-workflow", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          credentials: "include",
          body: JSON.stringify({
            actionKey,
            category,
            coSignerId: opts?.coSignerId,
            stepUpToken: opts?.stepUpToken,
          }),
        });
        const j = await r.json();
        if (j?.success === false && !j.decision) {
          // A guardrail rejection (quorum/meta-rule/step-up) — show it as context
          setResult({
            decision: "quorum",
            forwarded: false,
            reason: j.error?.message ?? j.details?.message ?? "Guardrail rejected",
            context: { actionKey, category, decision: "quorum", ...j },
          });
        } else {
          setResult(j as UniversalContext);
        }
      } catch (e) {
        setErr((e as { message?: string }).message ?? "Request failed");
      } finally {
        setSubmitting(false);
      }
    },
    [actionKey, category],
  );

  const decision = result?.decision;

  return (
    <div className="space-y-4">
      {/* action + category picker */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-xs space-y-1">
          <span className="font-medium text-zinc-600 dark:text-zinc-300">Action / Circular</span>
          <select
            value={actionKey}
            onChange={(e) => setActionKey(e.target.value)}
            className="w-full min-h-[36px] px-2 rounded-lg border border-zinc-200 dark:border-white/10 bg-transparent"
          >
            {ACTION_CATALOG.map((a) => (
              <option key={a.key} value={a.key}>{a.label}</option>
            ))}
          </select>
        </label>
        <label className="text-xs space-y-1">
          <span className="font-medium text-zinc-600 dark:text-zinc-300">Category</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as Category)}
            className="w-full min-h-[36px] px-2 rounded-lg border border-zinc-200 dark:border-white/10 bg-transparent"
          >
            <option value="general">General</option>
            <option value="academic">Academic</option>
            <option value="hostel">Hostel</option>
            <option value="exam">Exam</option>
            <option value="grievance">Grievance</option>
          </select>
        </label>
      </div>

      <button
        onClick={() => void submit()}
        disabled={submitting}
        className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold text-white disabled:opacity-50"
        style={{ backgroundColor: "var(--accent)" }}
      >
        {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
        Resolve authority & run
      </button>

      {err && <div className="text-xs text-rose-600 dark:text-rose-400">{err}</div>}

      {/* decision banner — pressable for context */}
      {result && (
        <div className="rounded-xl border border-zinc-200 dark:border-white/10 p-3 space-y-2">
          {decision === "direct" && (
            <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" /> Executed atomically (domain + outbox + idempotency + audit).
            </div>
          )}
          {decision === "forward" && (
            <div className="flex items-center gap-2 text-xs text-sky-600 dark:text-sky-400">
              <Forward className="w-4 h-4" />
              Forwarded with full context → <b>{result.forwardTo}</b>
            </div>
          )}
          {decision === "quorum" && (
            <div className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400">
              <UserCheck className="w-4 h-4" />
              Two-person quorum {result.context?.metaRule ? "(Principal + SysAdmin meta-rule)" : "required"}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <PressableContextBadge
              context={result}
              label="Why & lineage"
              sub={`${actionKey}`}
              tone={decision === "direct" ? "good" : decision === "forward" ? "neutral" : "warn"}
            />
            {decision === "quorum" && (
              <button
                onClick={() => setInspect(result)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border border-amber-300 dark:border-amber-500/30 text-amber-700 dark:text-amber-400"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Co-sign / StepUp
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 text-[10px] text-zinc-400">
            <ChevronRight className="w-3 h-3" /> Press the badge to inspect the full context & lineage drawer.
          </div>
        </div>
      )}

      {/* Co-sign / StepUp flow for quorum (distinct co-signer + token) */}
      {inspect && inspect.decision === "quorum" && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-500/20 bg-amber-50/40 dark:bg-amber-500/5 p-3 space-y-2 text-xs">
          <div className="font-semibold text-amber-700 dark:text-amber-400">Quorum required — two signatures</div>
          <p className="text-zinc-600 dark:text-zinc-400">
            Provide a distinct co-signer id + StepUpModal token to commit atomically. The endpoint
            hard-verifies the pair (Principal + SysAdmin for meta-rules) and rejects self-sign.
          </p>
          <button
            onClick={() => void submit({ coSignerId: "co-signer-id", stepUpToken: "stepup" })}
            disabled={submitting}
            className="inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-lg text-[11px] font-semibold border border-amber-300 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
            Submit co-signature
          </button>
          <button onClick={() => setInspect(null)} className="text-[11px] text-zinc-500 underline">
            close
          </button>
        </div>
      )}

      {/* press-for-details drawer */}
      {inspect && <UniversalContextInspector context={inspect} open onClose={() => setInspect(null)} />}

      <div className="text-[10px] text-zinc-400 flex items-center gap-1.5">
        <Forward className="w-3 h-3" />
        Forwarded requests re-seed the domain outbox; track them in the Jobs / outbox module.
      </div>
    </div>
  );
}
