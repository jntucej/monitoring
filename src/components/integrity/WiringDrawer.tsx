"use client";

// WiringDrawer — the "Wire Now / Forward with Context" slide-over.
//
// Lists the caller's scoped open issues. Each issue offers:
//   • Wire Now — only for targets the SERVER allowlisted for that rule
//     (wireable_targets); fields hydrate from useCatalog() (departments) or
//     typed inputs (ids) — zero hardcoded enums.
//   • Forward — judgment/out-of-authority issues get context + reassignment
//     to the exact role (catalog roles), never a dead disabled button.
// After any mutation the shared cache is invalidated so the pill + any
// other shell surface update without a manual refresh.

import { useState } from "react";
import { Drawer } from "@/components/ui/drawer";
import { useCatalog } from "@/hooks/useCatalog";
import {
  useIntegrityInbox,
  useUncategorized,
  wireIssue,
  forwardIssue,
  ruleLabel,
  type InboxIssue,
} from "./useIntegrityInbox";

function SeverityChip({ severity }: { severity: string }) {
  const cls =
    severity === "critical"
      ? "bg-action-danger/20 text-action-danger"
      : severity === "high"
        ? "bg-action-warning/20 text-action-warning"
        : "bg-bg-elevated text-text-secondary";
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${cls}`}>{severity}</span>;
}

function IssueRow({ issue, onDone }: { issue: InboxIssue; onDone: () => void }) {
  const { catalog } = useCatalog();
  const [mode, setMode] = useState<"none" | "wire" | "forward">("none");
  const [kind, setKind] = useState<string>(issue.wireable_targets[0] ?? "");
  const [val, setVal] = useState<Record<string, string>>({});
  const [toRole, setToRole] = useState("");
  const [toScope, setToScope] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const targetKinds = issue.wireable_targets;
  const evidence = (issue.evidence ?? {}) as Record<string, unknown>;

  const submitWire = async () => {
    setBusy(true);
    setErr(null);
    try {
      let target: Record<string, unknown>;
      if (kind === "department") target = { kind, code: val.code ?? "" };
      else if (kind === "class-enrollment") target = { kind, classId: val.classId ?? "" };
      else if (kind === "slot-deactivate") target = { kind, slotId: val.slotId ?? "" };
      else target = { kind, classId: val.classId ?? "", periodNo: Number(val.periodNo), dayOfWeek: Number(val.dayOfWeek) };
      const r = await wireIssue(issue.id, target);
      setResult(r.resolved ? "Wired — detector clean, issue RESOLVED." : `Link written but the detector still flags this entity (still open: ${r.stillOpen.join(", ")}).`);
      if (r.resolved) onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "wire failed");
    } finally {
      setBusy(false);
    }
  };

  const submitForward = async () => {
    setBusy(true);
    setErr(null);
    try {
      await forwardIssue(issue.id, { role: toRole, scope: toScope || null, comment });
      setResult(`Forwarded to ${toRole}${toScope ? " · " + toScope : ""}.`);
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "forward failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-border bg-bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <SeverityChip severity={issue.severity} />
          <span className="font-semibold text-text-primary">{ruleLabel(issue.rule)}</span>
          <span className="font-mono text-text-muted">{issue.entity_id}</span>
        </div>
        <span className="rounded bg-bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
          {issue.detected_source}
          {issue.owner_scope ? ` · ${issue.owner_role ?? "unowned"}/${issue.owner_scope}` : ` · ${issue.owner_role ?? "unowned"}`}
        </span>
      </div>

      {Object.keys(evidence).length > 0 && (
        <pre className="mt-2 max-h-24 overflow-auto rounded bg-bg-elevated p-2 text-[11px] text-text-muted">
          {JSON.stringify(evidence, null, 1)}
        </pre>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => setMode(mode === "wire" ? "none" : "wire")}
          disabled={targetKinds.length === 0}
          className="rounded border border-border bg-bg-elevated px-2 py-1 disabled:cursor-not-allowed disabled:opacity-40"
          title={targetKinds.length === 0 ? "No deterministic wire target — forward instead" : undefined}
        >
          {targetKinds.length > 0 ? "Wire Now" : "Wire-only rule: none"}
        </button>
        <button
          type="button"
          onClick={() => setMode(mode === "forward" ? "none" : "forward")}
          className="rounded border border-border bg-bg-elevated px-2 py-1"
        >
          Forward with context
        </button>
        {busy && <span className="text-text-muted">working…</span>}
      </div>

      {mode === "wire" && (
        <div className="mt-2 space-y-2 rounded border border-action-primary/30 bg-bg-elevated p-2 text-xs">
          <label className="flex items-center gap-2">
            <span className="text-text-muted">target</span>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              className="min-h-8 rounded border border-border bg-bg-surface px-2"
            >
              {targetKinds.map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          </label>
          {kind === "department" && (
            <label className="flex items-center gap-2">
              <span className="text-text-muted">department</span>
              <select value={val.code ?? ""} onChange={(e) => setVal({ code: e.target.value })} className="min-h-8 rounded border border-border bg-bg-surface px-2">
                <option value="">— pick —</option>
                {(catalog?.departments ?? []).map((d) => (
                  <option key={d.code} value={d.code}>{d.name ? `${d.name} (${d.code})` : d.code}</option>
                ))}
              </select>
            </label>
          )}
          {(kind === "class-enrollment" || kind === "period-create") && (
            <input
              value={val.classId ?? ""}
              onChange={(e) => setVal((v) => ({ ...v, classId: e.target.value }))}
              placeholder="class UUID"
              className="w-full rounded border border-border bg-bg-surface px-2 py-1"
            />
          )}
          {kind === "slot-deactivate" && (
            <input
              value={val.slotId ?? ""}
              onChange={(e) => setVal((v) => ({ ...v, slotId: e.target.value }))}
              placeholder="timetable slot UUID to deactivate"
              className="w-full rounded border border-border bg-bg-surface px-2 py-1"
            />
          )}
          {kind === "period-create" && (
            <div className="flex gap-2">
              <input value={val.periodNo ?? ""} onChange={(e) => setVal((v) => ({ ...v, periodNo: e.target.value }))} placeholder="period (1-9)" className="w-24 rounded border border-border bg-bg-surface px-2 py-1" />
              <input value={val.dayOfWeek ?? ""} onChange={(e) => setVal((v) => ({ ...v, dayOfWeek: e.target.value }))} placeholder="day (1-7)" className="w-24 rounded border border-border bg-bg-surface px-2 py-1" />
            </div>
          )}
          <button type="button" onClick={submitWire} disabled={busy} className="rounded bg-action-primary px-3 py-1 font-semibold text-white disabled:opacity-50">
            Write link + re-run detector
          </button>
          <p className="text-[11px] text-text-muted">The write is transactional (outbox + audit); the issue only RESOLVES if the detector is clean afterwards.</p>
        </div>
      )}

      {mode === "forward" && (
        <div className="mt-2 space-y-2 rounded border border-action-primary/30 bg-bg-elevated p-2 text-xs">
          <div className="flex gap-2">
            <select value={toRole} onChange={(e) => setToRole(e.target.value)} className="min-h-8 rounded border border-border bg-bg-surface px-2">
              <option value="">— forward to role —</option>
              {(catalog?.roles ?? []).map((r) => (
                <option key={r.code} value={r.code}>{r.name ?? r.code}</option>
              ))}
            </select>
            <input value={toScope} onChange={(e) => setToScope(e.target.value)} placeholder="scope (dept/block/gate), optional" className="min-w-0 flex-1 rounded border border-border bg-bg-surface px-2 py-1" />
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Context: why, what was tried, what the new owner needs (≥10 chars)"
            rows={2}
            className="w-full rounded border border-border bg-bg-surface px-2 py-1"
          />
          <button type="button" onClick={submitForward} disabled={busy || !toRole || comment.trim().length < 10} className="rounded bg-action-primary px-3 py-1 font-semibold text-white disabled:opacity-50">
            Forward
          </button>
        </div>
      )}

      {err && <p className="mt-2 text-xs text-action-danger">{err}</p>}
      {result && <p className="mt-2 text-xs text-action-success">{result}</p>}
    </div>
  );
}

export function WiringDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const inbox = useIntegrityInbox({ enabled: open });
  const uncategorized = useUncategorized(open);
  const done = () => {
    // Server-side refetch: resolved issues drop out of the open list; the
    // uncategorized bucket updates in the same cache invalidation.
    inbox.refetch();
    uncategorized.refetch();
  };

  const issues = inbox.data?.issues ?? [];

  return (
    <Drawer isOpen={open} onClose={onClose} title="Needs Wiring — your scope" placement="right" className="w-[420px]">
      <div className="space-y-3 p-1">
        {inbox.loading ? (
          <div className="p-3 text-sm text-text-muted">Loading inbox…</div>
        ) : issues.length === 0 ? (
          <div className="rounded-lg border border-action-success/40 bg-bg-surface p-3 text-sm text-text-secondary">
            No open issues in your scope — everything is wired. ✓
          </div>
        ) : (
          issues.map((i) => <IssueRow key={i.id} issue={i} onDone={done} />)
        )}

        {uncategorized.data && uncategorized.data.people.length > 0 && (
          <div>
            <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-text-muted">
              Uncategorized ({uncategorized.data.people.length})
            </h3>
            <ul className="space-y-1">
              {uncategorized.data.people.map((p) => (
                <li key={p.userId} className="rounded border border-border bg-bg-surface px-2 py-1 text-xs">
                  <span className="font-semibold text-text-primary">{p.name ?? p.userId}</span>{" "}
                  <span className="font-mono text-text-muted">({p.role})</span>
                  <span className="text-text-muted"> — missing: {p.missing_fields.map((f) => ruleLabel(f)).join(", ")}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Drawer>
  );
}
