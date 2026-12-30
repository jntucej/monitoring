"use client";

// FieldDetailDrawer — the "PressableReadOnlyField" inspector.
//
// A locked / policy-governed value in any workbench is never a dead disabled
// input. It renders a pressable chip; clicking opens THIS drawer, which
// explains why the value is read-only for the caller, shows the
// Steward → Owner → Custodian chain, and offers Forward-with-context to the
// authorized role. No business constants — everything comes from the issue
// + catalog passed in.

import { useState } from "react";
import { Drawer } from "@/components/ui/drawer";
import { useCatalog } from "@/hooks/useCatalog";
import { forwardIssue, ruleLabel } from "./useIntegrityInbox";

export interface LockedFieldInfo {
  /** Human field name (e.g. "department"). */
  label: string;
  /** What the value is pinned to, if anything. */
  value?: string | null;
  /** The integrity rule that governs this field, when applicable. */
  rule?: string;
  /** The issue id (enables Forward CTA). */
  issueId?: string;
  /** Which role/scope owns the write. */
  ownerRole?: string | null;
  ownerScope?: string | null;
  /** Approval tier, e.g. "quorum", "admin", "principal". */
  approval?: string | null;
  /** Policy version / window, when the value is policy-pinned. */
  policyVersion?: string | null;
  /** Provenance: API | IMPORT | DB_TRIGGER | RECONCILER. */
  source?: string;
}

/** The pressable chip used inline anywhere a field is read-only-for-you. */
export function PressableReadOnlyField({
  info,
  onInspect,
}: {
  info: LockedFieldInfo;
  onInspect: (i: LockedFieldInfo) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onInspect(info)}
      title="Read-only for your role — click for provenance + forward"
      className="inline-flex items-center gap-1.5 rounded border border-border bg-bg-elevated px-2 py-1 text-xs text-text-secondary hover:text-text-primary"
    >
      <span aria-hidden>🔒</span>
      <span className="font-mono">{info.value ?? "—"}</span>
      <span className="text-text-muted">{info.label}</span>
    </button>
  );
}

export function FieldDetailDrawer({
  info,
  open,
  onClose,
}: {
  info: LockedFieldInfo | null;
  open: boolean;
  onClose: () => void;
}) {
  const { catalog } = useCatalog();
  const [comment, setComment] = useState("");
  const [toRole, setToRole] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!info) return <Drawer isOpen={false} onClose={onClose}>{null}</Drawer>;

  const ownerName = catalog?.roles?.find((r) => r.code === info.ownerRole)?.name ?? info.ownerRole;

  const forward = async () => {
    if (!info.issueId || !toRole) return;
    setBusy(true);
    setMsg(null);
    try {
      await forwardIssue(info.issueId, { role: toRole, scope: info.ownerScope ?? null, comment });
      setMsg("Forwarded with context.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "forward failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer isOpen={open} onClose={onClose} title={`Why is "${info.label}" locked?`} placement="right" className="w-[380px]">
      <div className="space-y-3 p-1 text-sm">
        <div className="rounded-lg border border-border bg-bg-surface p-3">
          <div className="text-xs text-text-muted">Value</div>
          <div className="font-mono text-text-primary">{info.value ?? "(unset)"}</div>
          {info.rule && (
            <div className="mt-2 text-xs text-text-muted">
              Governed by <span className="font-semibold text-text-primary">{ruleLabel(info.rule)}</span>
            </div>
          )}
          {info.policyVersion && (
            <div className="mt-1 text-xs text-text-muted">Policy: <span className="font-mono">{info.policyVersion}</span></div>
          )}
          {info.source && (
            <div className="mt-1 text-xs text-text-muted">Provenance: <span className="font-mono">{info.source}</span></div>
          )}
        </div>

        <div className="rounded-lg border border-border bg-bg-surface p-3">
          <div className="text-xs font-bold uppercase tracking-wide text-text-muted">Authority chain</div>
          <ol className="mt-2 space-y-1 text-xs">
            <li><span className="text-text-secondary">Steward</span> — maintains the code/config taxonomy</li>
            <li>
              <span className="font-semibold text-text-primary">Owner</span> — {ownerName ?? info.ownerRole ?? "unowned"}
              {info.ownerScope ? <span className="font-mono text-text-muted"> ({info.ownerScope})</span> : null}
            </li>
            <li><span className="text-text-secondary">Custodian</span> — final sign-off {info.approval ? <span className="font-mono">({info.approval})</span> : null}</li>
          </ol>
          <p className="mt-2 text-[11px] text-text-muted">
            Your role isn't in this chain, so the field is pressable-but-locked for you. Forward it with context instead of editing.
          </p>
        </div>

        {info.issueId && (
          <div className="space-y-2 rounded-lg border border-action-primary/30 bg-bg-elevated p-3 text-xs">
            <div className="flex gap-2">
              <select value={toRole} onChange={(e) => setToRole(e.target.value)} className="min-h-8 rounded border border-border bg-bg-surface px-2">
                <option value="">— forward to —</option>
                {(catalog?.roles ?? []).map((r) => (
                  <option key={r.code} value={r.code}>{r.name ?? r.code}</option>
                ))}
              </select>
            </div>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={2}
              placeholder="Context for the new owner (≥10 chars)"
              className="w-full rounded border border-border bg-bg-surface px-2 py-1"
            />
            <button type="button" disabled={busy || !toRole || comment.trim().length < 10} onClick={forward} className="rounded bg-action-primary px-3 py-1 font-semibold text-white disabled:opacity-50">
              Forward with context
            </button>
            {msg && <p className="text-action-success">{msg}</p>}
          </div>
        )}
      </div>
    </Drawer>
  );
}
