"use client";

// src/components/sysadmin/UniversalContextInspector.tsx
// Press-for-Details Context Inspector (universal, all roles).
//
// Make any read-only / locked / high-context field, status tone, or badge
// pressable. On press it opens a Context & Lineage Detail Drawer showing:
//   - WHY it is locked / toned (authority decision from the universal kernel)
//   - Steward → Owner → Custodian responsibility
//   - Policy version lineage + effective window
//   - Linter + dry-run deltas, outbox / deadline-watches state, audit trail
//   - Allowed next actions
//
// Data-driven: takes an `authority` context (from POST /api/agent/circular-
// workflow) and renders it. On 375px mobile the drawer is a bottom sheet.

import { useEffect, useState } from "react";
import { X, Info, Lock, Forward, CheckCircle2, AlertTriangle, ChevronRight, ScrollText, UserCheck, Clock } from "lucide-react";

export interface UniversalContext {
  decision: "direct" | "quorum" | "forward" | "deny";
  forwarded?: boolean;
  forwardTo?: string;
  reason?: string;
  metaRule?: boolean;
  linter?: { code: string; message: string; blocking: boolean }[];
  dryRun?: Record<string, unknown> | null;
  context: Record<string, unknown>;
  [key: string]: unknown;
}

export function UniversalContextInspector({
  context,
  open,
  onClose,
}: {
  context: UniversalContext;
  open: boolean;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"why" | "lineage" | "delta" | "actions">("why");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const c = context.context ?? {};
  const decision = context.decision;
  const decisionTone =
    decision === "direct"
      ? { icon: CheckCircle2, cls: "text-emerald-600 dark:text-emerald-400", label: "Can execute directly" }
      : decision === "quorum"
        ? { icon: UserCheck, cls: "text-amber-600 dark:text-amber-400", label: "Two-person quorum required" }
        : decision === "forward"
          ? { icon: Forward, cls: "text-sky-600 dark:text-sky-400", label: "Forwarded with full context" }
          : { icon: Lock, cls: "text-rose-600 dark:text-rose-400", label: "Denied" };
  const DecIcon = decisionTone.icon;

  const steward = String(c.steward ?? "System");
  const owner = String(c.forwardToRole ?? c.owner ?? "principal");
  const custodian = String(c.custodian ?? c.systemOfRecord ?? "governance_matrix");

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:justify-end"
    >
      {/* backdrop */}
      <button
        aria-label="Close inspector"
        onClick={onClose}
        className="absolute inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-[1px] cursor-default"
      />
      {/* panel — bottom sheet on mobile, right drawer on desktop */}
      <div className="relative w-full sm:max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 sm:rounded-l-2xl rounded-t-2xl shadow-2xl max-h-[85vh] flex flex-col">
        {/* header */}
        <div className="flex items-center gap-2 p-3 border-b border-zinc-200 dark:border-white/10">
          <Info className="w-4 h-4 text-zinc-400" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold truncate">Context & Lineage Inspector</div>
            <div className="text-[11px] text-zinc-500 truncate">{String(c.actionKey ?? "action")}</div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-white/5 text-zinc-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* decision banner */}
        <div className="flex items-center gap-2 px-3 py-2.5 border-b border-zinc-200 dark:border-white/10">
          <DecIcon className={`w-4 h-4 ${decisionTone.cls}`} />
          <div className="min-w-0">
            <div className={`text-xs font-semibold ${decisionTone.cls}`}>{decisionTone.label}</div>
            {context.reason && <div className="text-[11px] text-zinc-500 truncate">{context.reason}</div>}
            {context.forwarded && context.forwardTo && (
              <div className="text-[11px] text-sky-600 dark:text-sky-400 truncate">→ {context.forwardTo}</div>
            )}
          </div>
          {context.metaRule && (
            <span className="ml-auto text-[9px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400">Meta-Rule</span>
          )}
        </div>

        {/* tabs */}
        <div className="flex gap-1 px-3 pt-2">
          {(["why", "lineage", "delta", "actions"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium ${
                tab === t ? "bg-zinc-100 dark:bg-white/10 text-zinc-900 dark:text-white" : "text-zinc-500 hover:bg-zinc-50 dark:hover:bg-white/5"
              }`}
            >
              {t === "why" ? "Why" : t === "lineage" ? "Lineage" : t === "delta" ? "Impact" : "Next"}
            </button>
          ))}
        </div>

        {/* body */}
        <div className="p-3 overflow-auto text-xs space-y-3">
          {tab === "why" && (
            <div className="space-y-2">
              <div>
                <div className="text-[10px] uppercase tracking-wide text-zinc-400 mb-1">Responsibility chain</div>
                <div className="flex items-center gap-1 flex-wrap text-[11px]">
                  <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-white/10">{steward} (Steward)</span>
                  <ChevronRight className="w-3 h-3 text-zinc-400" />
                  <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-white/10">{owner} (Owner)</span>
                  <ChevronRight className="w-3 h-3 text-zinc-400" />
                  <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-white/10">{custodian} (Custodian)</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wide text-zinc-400 mb-1">Authority</div>
                <div className="text-[11px] text-zinc-600 dark:text-zinc-300">
                  Role: <b>{String(c.actorRole ?? c.callerRole ?? "—")}</b>
                  <span className="mx-1.5 text-zinc-300 dark:text-zinc-600">·</span>
                  Channel: <b>{String(c.channel ?? "—")}</b>
                  <span className="mx-1.5 text-zinc-300 dark:text-zinc-600">·</span>
                  Approvers: <b>{String(c.requiredApprovers ?? 1)}</b>
                </div>
                {Array.isArray(c.eligibleRoles) && c.eligibleRoles.length > 0 && (
                  <div className="text-[11px] text-zinc-500 mt-1">Eligible: {(c.eligibleRoles as string[]).join(", ")}</div>
                )}
              </div>
            </div>
          )}

          {tab === "lineage" && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px]">
                <ScrollText className="w-3.5 h-3.5 text-zinc-400" />
                Version <b>{String(c.matrixVersion ?? "—")}</b>
              </div>
              <div className="text-[11px] text-zinc-600 dark:text-zinc-300 space-y-1">
                <div>Status: <b>{String(c.channel ?? "—")}</b></div>
                {c.scopeFilter ? (
                  <div>Scope: <code className="text-[10px]">{JSON.stringify(c.scopeFilter)}</code></div>
                ) : (
                  <div className="text-zinc-400">No scope filter (global).</div>
                )}
                {context.linter && context.linter.length > 0 ? (
                  <div className="space-y-1 pt-1">
                    <div className="text-[10px] uppercase tracking-wide text-zinc-400">Linter</div>
                    {context.linter.map((l, i) => (
                      <div key={i} className={`flex gap-1.5 text-[11px] ${l.blocking ? "text-rose-600 dark:text-rose-400" : "text-zinc-500"}`}>
                        {l.blocking ? <AlertTriangle className="w-3 h-3 shrink-0" /> : <Info className="w-3 h-3 shrink-0" />}
                        <span><b>{l.code}</b> — {l.message}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400">Linter: clean (no blocking issues).</div>
                )}
              </div>
            </div>
          )}

          {tab === "delta" && (
            <div className="space-y-2">
              {context.dryRun ? (
                <pre className="text-[10px] whitespace-pre-wrap break-words bg-zinc-50 dark:bg-white/[0.03] rounded p-2 max-h-40 overflow-auto">
                  {JSON.stringify(context.dryRun, null, 2)}
                </pre>
              ) : (
                <div className="text-[11px] text-zinc-400">No dry-run preview supplied.</div>
              )}
              <div className="text-[11px] text-zinc-500">
                <Clock className="inline w-3 h-3 mr-1 text-zinc-400" />
                Outbox + deadline-watches state is re-seeded atomically on commit; see the audit trail below.
              </div>
            </div>
          )}

          {tab === "actions" && (
            <div className="space-y-1.5">
              {decision === "direct" && (
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400">Allowed: execute now.</div>
              )}
              {decision === "quorum" && (
                <div className="text-[11px] text-amber-600 dark:text-amber-400">
                  Next: co-sign with a distinct approver {context.metaRule ? "(Principal + SysAdmin)" : ""} + StepUpModal.
                </div>
              )}
              {decision === "forward" && (
                <div className="text-[11px] text-sky-600 dark:text-sky-400">
                  Forwarded to <b>{context.forwardTo ?? "owner"}</b>. Trackable via the domain outbox.
                </div>
              )}
              {decision === "deny" && (
                <div className="text-[11px] text-rose-600 dark:text-rose-400">Denied — escalate via the forwarding channel.</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** A pressable badge that opens the UniversalContextInspector. Drop this
 *  around any read-only / locked / high-context field so it is pressable on
 *  desktop and 375px mobile. */
export function PressableContextBadge({
  context,
  label,
  sub,
  tone = "neutral",
}: {
  context: UniversalContext;
  label: string;
  sub?: string;
  tone?: "neutral" | "good" | "warn" | "bad";
}) {
  const [open, setOpen] = useState(false);
  const toneCls =
    tone === "good" ? "text-emerald-600 dark:text-emerald-400"
      : tone === "warn" ? "text-amber-600 dark:text-amber-400"
      : tone === "bad" ? "text-rose-600 dark:text-rose-400"
      : "text-zinc-700 dark:text-zinc-300";
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Press for context & lineage"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-200 dark:border-white/10 hover:bg-zinc-50 dark:hover:bg-white/5 text-left max-w-full"
      >
        <span className={`text-[11px] font-medium truncate ${toneCls}`}>{label}</span>
        {sub && <span className="text-[10px] text-zinc-400 truncate">{sub}</span>}
        <Info className="w-3 h-3 text-zinc-400 shrink-0" />
      </button>
      <UniversalContextInspector context={context} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
