"use client";
//
// Intelligence Center — the remaining 12 panels, all bound to the real
// /api/sysadmin/intelligence BFF. Every panel shows an explicit empty /
// unavailable state when the engine has no live data — no fabricated
// progress, statistics or mock records.
//
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  useIntelligenceResource,
  intelligenceAction,
  type ProcessingRun,
  type ProposedOperation,
  type ValidationFinding,
  type ChangeSet,
} from "./useIntelligence";
import {
  StatusPill, EmptyState, LoadingRows, OperationRow, ValidationFindingRow, StageTracker, DiffRow,
} from "./primitives";

function DocShell({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <div>
        <h2 className="text-sm font-semibold text-text-primary">{title}</h2>
        {sub && <p className="mt-0.5 text-xs text-text-muted">{sub}</p>}
      </div>
      {children}
    </section>
  );
}

// ── 2. Document Explorer ───────────────────────────────────────────────────
export function DocumentExplorer({ docId, onSelect }: { docId?: string; onSelect: (id: string) => void }) {
  const { data, error, loading } = useIntelligenceResource("document", docId, !!docId);
  const doc = (data as { data?: Record<string, unknown> })?.data ?? data as Record<string, unknown> | null;
  if (!docId) return <DocShell title="Document Explorer"><EmptyState title="Select a document" hint="Upload a document first; it appears here with its live lifecycle." /></DocShell>;
  if (loading) return <DocShell title="Document Explorer"><LoadingRows /></DocShell>;
  if (error || !doc) return <DocShell title="Document Explorer"><EmptyState title="No document" hint={error ?? "Not found"} /></DocShell>;
  return (
    <DocShell title="Document Explorer" sub={String(doc.filename ?? "")}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
        <KV k="ID" v={String(doc.id ?? "—")} mono />
        <KV k="Status" v={<StatusPill status={String(doc.status)} />} />
        <KV k="MIME" v={String(doc.mime_type ?? "—")} />
        <KV k="Pages" v={String(doc.page_count ?? 0)} />
        <KV k="SHA-256" v={String(doc.sha256 ?? "—").slice(0, 20) + "…"} mono />
        <KV k="Retention" v={`${doc.retention_days ?? "—"} days`} />
      </dl>
    </DocShell>
  );
}

// ── 3. Processing Dashboard ───────────────────────────────────────────────
export function ProcessingDashboard({ docId, onProcess }: { docId?: string; onProcess?: () => void }) {
  const { data, error, loading, reload } = useIntelligenceResource("status", docId, !!docId);
  const status = (data as { data?: { document?: Record<string, unknown>; latest_run?: ProcessingRun | null; processing_runs?: number } })?.data ?? (data as { document?: Record<string, unknown>; latest_run?: ProcessingRun | null; processing_runs?: number } | null);
  const run = status?.latest_run;
  const busy = run?.status === "running" || run?.status === "pending";

  const process = async () => {
    if (!docId) return;
    const r = await intelligenceAction("process", { id: docId });
    if (r.ok) { reload(); onProcess?.(); }
  };

  return (
    <DocShell title="Processing Dashboard" sub="Real per-stage progress from the engine — no simulated bars.">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="text-text-muted">Runs:</span>
          <span className="font-mono text-text-primary">{(status as { processing_runs?: number })?.processing_runs ?? 0}</span>
          <StatusPill status={run?.status} />
        </div>
        {docId && !busy && (
          <Button size="sm" variant="secondary" onClick={() => void process()}>Re-process</Button>
        )}
      </div>
      {loading ? <LoadingRows /> : error ? <EmptyState title="No run" hint={error} /> : <StageTracker run={run ?? undefined} />}
    </DocShell>
  );
}

// ── 4. OCR & Evidence Viewer ──────────────────────────────────────────────
export function EvidenceViewer({ docId }: { docId?: string }) {
  const { data, error, loading } = useIntelligenceResource("evidenceViewer", docId, !!docId);
  const ev = (data as { data?: Record<string, unknown> })?.data ?? data;
  if (!docId) return <DocShell title="OCR & Evidence Viewer"><EmptyState title="No document selected" /></DocShell>;
  if (loading) return <DocShell title="OCR & Evidence Viewer"><LoadingRows n={2} /></DocShell>;
  if (error || !ev) return <DocShell title="OCR & Evidence Viewer"><EmptyState title="No evidence yet" hint={error ?? "Processing has not produced evidence links."} /></DocShell>;
  const items = (ev as { items?: unknown[]; links?: unknown[] }).items ?? (ev as { links?: unknown[] }).links ?? [];
  return (
    <DocShell title="OCR & Evidence Viewer" sub="Page-level evidence returned by the engine.">
      {Array.isArray(items) && items.length === 0 ? <EmptyState title="No evidence links" /> : (
        <ul className="flex flex-col gap-2">
          {(items as Array<Record<string, unknown>>).map((it, i) => (
            <li key={i} className="rounded-lg border border-border/30 p-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono text-text-primary">{String(it.page ?? it.page_number ?? i + 1)}</span>
                <StatusPill status={String(it.status ?? it.type ?? "artifact")} />
              </div>
              {typeof it.content === "string" && <pre className="mt-1.5 max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-text-muted">{it.content.slice(0, 600)}</pre>}
            </li>
          ))}
        </ul>
      )}
    </DocShell>
  );
}

// ── 5. Extracted Data Inspector ──────────────────────────────────────────
export function ExtractedDataInspector({ docId }: { docId?: string }) {
  const { data, error, loading } = useIntelligenceResource("pages", docId, !!docId);
  const pages = (data as { data?: Array<Record<string, unknown>> })?.data ?? data;
  if (!docId) return <DocShell title="Extracted Data Inspector"><EmptyState title="No document selected" /></DocShell>;
  if (loading) return <DocShell title="Extracted Data Inspector"><LoadingRows /></DocShell>;
  if (error || !pages) return <DocShell title="Extracted Data Inspector"><EmptyState title="No extracted artifacts" hint={error ?? undefined} /></DocShell>;
  const list = (Array.isArray(pages) ? pages : []) as Array<Record<string, unknown>>;
  return (
    <DocShell title="Extracted Data Inspector" sub="Per-page artifacts (text / table / layout).">
      {list.length === 0 ? <EmptyState title="Nothing extracted yet" /> : (
        <div className="flex flex-col gap-2">
          {list.map((p, i) => (
            <details key={i} className="rounded-lg border border-border/30">
              <summary className="flex cursor-pointer items-center justify-between p-2.5 text-xs">
                <span className="font-mono text-text-primary">page {String(p.page_number ?? i + 1)} · {String(p.artifact_type ?? "artifact")}</span>
                <StatusPill status={String(p.run_status ?? "artifact")} />
              </summary>
              <pre className="max-h-48 overflow-auto border-t border-border/20 p-3 font-mono text-[11px] text-text-muted">{JSON.stringify(p.content ?? p, null, 2).slice(0, 1200)}</pre>
            </details>
          ))}
        </div>
      )}
    </DocShell>
  );
}

// ── 6. Module Mapping Interface ──────────────────────────────────────────
export function ModuleMapping({ docId, onMapped }: { docId?: string; onMapped?: () => void }) {
  const modules = useIntelligenceResource("modules", undefined, true);
  const [selected, setSelected] = React.useState<string>("");
  const [mapping, setMapping] = React.useState(false);
  const map = async () => {
    if (!docId || !selected) return;
    setMapping(true);
    const r = await intelligenceAction("map", { id: docId, module: selected });
    setMapping(false);
    if (r.ok) onMapped?.();
  };
  const list = ((modules.data as { data?: Array<Record<string, unknown>> })?.data ?? modules.data) as Array<Record<string, unknown>> | null;
  return (
    <DocShell title="Module Mapping Interface" sub="Bind this document to a UniversityOS module.">
      {modules.loading ? <LoadingRows n={2} /> : !list || list.length === 0 ? <EmptyState title="No modules registered" /> : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Target module">
            {list.map((m) => (
              <button
                key={String(m.id ?? m.module_id ?? m.name)}
                role="radio"
                aria-checked={selected === String(m.id ?? m.module_id)}
                onClick={() => setSelected(String(m.id ?? m.module_id))}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${selected === String(m.id ?? m.module_id) ? "bg-action-primary text-white" : "bg-bg-surface text-text-secondary hover:bg-bg-elevated"}`}
              >
                {String(m.name ?? m.id ?? m.module_id)}
              </button>
            ))}
          </div>
          {selected && (
            <Button size="sm" disabled={!docId || mapping} onClick={() => void map()}>
              {mapping ? "Mapping…" : docId ? "Map document to module" : "Select a document first"}
            </Button>
          )}
        </div>
      )}
    </DocShell>
  );
}

// ── 7. Validation Findings ────────────────────────────────────────────────
export function ValidationFindings({ docId }: { docId?: string }) {
  const { data, error, loading } = useIntelligenceResource("validation", docId, !!docId);
  const findings = ((data as { data?: ValidationFinding[] })?.data ?? data) as ValidationFinding[] | null;
  if (!docId) return <DocShell title="Validation Findings"><EmptyState title="No document selected" /></DocShell>;
  if (loading) return <DocShell title="Validation Findings"><LoadingRows /></DocShell>;
  if (error || !findings) return <DocShell title="Validation Findings"><EmptyState title="No validation yet" hint={error ?? undefined} /></DocShell>;
  const arr = Array.isArray(findings) ? findings : (findings as { findings?: ValidationFinding[] }).findings ?? [];
  const open = arr.filter((f) => !f.resolved && f.result !== "pass");
  return (
    <DocShell title="Validation Findings" sub={`${arr.length} findings · ${open.length} open`}>
      {arr.length === 0 ? <EmptyState title="No validation findings" hint="Validation has not run on this document." /> : (
        <ul className="flex flex-col gap-2">{arr.map((f) => <ValidationFindingRow key={f.id} f={f} />)}</ul>
      )}
    </DocShell>
  );
}

// ── 8. Configuration Preview ──────────────────────────────────────────────
export function ConfigurationPreview() {
  const providers = useIntelligenceResource("providers", undefined, true);
  const policies = useIntelligenceResource("policies", undefined, true);
  const loading = providers.loading || policies.loading;
  const prov = ((providers.data as { data?: unknown[] })?.data ?? providers.data) as unknown[] | null;
  const pol = ((policies.data as { data?: unknown[] })?.data ?? policies.data) as unknown[] | null;
  return (
    <DocShell title="Configuration Preview" sub="Live provider and policy configuration.">
      {loading ? <LoadingRows /> : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <CfgList label="Providers" items={prov} empty="No providers configured" />
          <CfgList label="Policies" items={pol} empty="No policies configured" />
        </div>
      )}
    </DocShell>
  );
}
function CfgList({ label, items, empty }: { label: string; items: unknown[] | null; empty: string }) {
  return (
    <div className="rounded-lg border border-border/30 p-3">
      <h3 className="text-xs font-semibold text-text-primary">{label}</h3>
      {!items || items.length === 0 ? <p className="mt-2 text-xs text-text-muted">{empty}</p> : (
        <ul className="mt-2 flex flex-col gap-1">
          {items.slice(0, 20).map((it, i) => {
            const o = it as Record<string, unknown>;
            return <li key={i} className="text-xs text-text-secondary">{String(o.name ?? o.id ?? o.provider ?? o.key ?? JSON.stringify(o).slice(0, 60))}</li>;
          })}
        </ul>
      )}
    </div>
  );
}

// ── 9. Before/After Diff ──────────────────────────────────────────────────
export function BeforeAfterDiff({ csId }: { csId?: string }) {
  const { data, error, loading } = useIntelligenceResource("diff", csId, !!csId);
  const diff = (data as { data?: Record<string, unknown> })?.data ?? data;
  if (!csId) return <DocShell title="Before/After Diff"><EmptyState title="No change-set selected" hint="Approvals or a mapped document produce a change-set to diff." /></DocShell>;
  if (loading) return <DocShell title="Before/After Diff"><LoadingRows n={4} /></DocShell>;
  if (error || !diff) return <DocShell title="Before/After Diff"><EmptyState title="No diff" hint={error ?? undefined} /></DocShell>;
  const ops = ((diff as { operations?: ProposedOperation[] }).operations) ?? [];
  return (
    <DocShell title="Before/After Diff" sub={`${ops.length} operations`}>
      {ops.length === 0 ? <EmptyState title="No operations in this change-set" /> : (
        <div className="flex flex-col gap-3">
          {ops.map((op) => (
            <div key={op.id} className="rounded-lg border border-border/30 p-3">
              <OperationRow op={op} />
              <div className="mt-2 grid grid-cols-3 gap-1 border-b border-border/30 pb-1 text-[10px] font-medium uppercase text-text-muted">
                <span>Field</span><span>Before</span><span>After</span>
              </div>
              {Object.keys(op.after_json ?? {}).slice(0, 40).map((k) => (
                <DiffRow key={k} field={k} before={op.before_json?.[k]} after={(op.after_json ?? {})[k]} />
              ))}
            </div>
          ))}
        </div>
      )}
    </DocShell>
  );
}

// ── 10. Approval Inbox ────────────────────────────────────────────────────
export function ApprovalInbox({ onDecide }: { onDecide?: () => void }) {
  const { data, error, loading, reload } = useIntelligenceResource("approvals", undefined, true);
  const list = ((data as { data?: Array<Record<string, unknown>> })?.data ?? data) as Array<Record<string, unknown>> | null;
  const act = async (id: string, a: "approve" | "reject") => {
    const r = await intelligenceAction(a, { id });
    if (r.ok) { reload(); onDecide?.(); }
  };
  if (loading) return <DocShell title="Approval Inbox"><LoadingRows /></DocShell>;
  if (error || !list) return <DocShell title="Approval Inbox"><EmptyState title="No approvals" hint={error ?? undefined} /></DocShell>;
  const pending = list.filter((a) => String(a.status).toLowerCase() === "pending");
  return (
    <DocShell title="Approval Inbox" sub={`${pending.length} pending of ${list.length} total`}>
      {list.length === 0 ? <EmptyState title="No approvals" hint="Submitted change-sets appear here for two-person review." /> : (
        <ul className="flex flex-col gap-2">
          {list.map((a) => (
            <li key={String(a.id)} className="flex items-center justify-between gap-2 rounded-lg border border-border/30 p-2.5 text-xs">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-text-primary">{String(a.id ?? "—").slice(0, 12)}…</span>
                  <StatusPill status={String(a.status)} />
                </div>
                <p className="mt-0.5 truncate text-text-muted">{String(a.action ?? a.resource ?? "approval request")}</p>
              </div>
              {String(a.status).toLowerCase() === "pending" && (
                <div className="flex gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => void act(String(a.id), "reject")}>Reject</Button>
                  <Button size="sm" variant="primary" onClick={() => void act(String(a.id), "approve")}>Approve</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </DocShell>
  );
}

// ── 11/12. Execution Confirmation + Results ───────────────────────────────
export function ExecutionConfirmation({ csId, onExecuted }: { csId?: string; onExecuted?: (execId?: string) => void }) {
  const cs = useIntelligenceResource("changeSet", csId, !!csId);
  const [busy, setBusy] = React.useState(false);
  const changeSet = (cs.data as { data?: ChangeSet })?.data ?? cs.data as ChangeSet | null;
  const ops = changeSet?.operations ?? [];
  const counts = React.useMemo(() => {
    const c = { create: 0, update: 0, delete: 0 };
    for (const op of ops) if (op.operation_type in c) c[op.operation_type]++;
    return c;
  }, [ops]);

  const execute = async () => {
    if (!csId) return;
    setBusy(true);
    const r = await intelligenceAction("execute", { id: csId });
    setBusy(false);
    if (r.ok) onExecuted?.(String((r.data as { execution_id?: string })?.execution_id ?? ""));
  };

  return (
    <DocShell title="Execution Confirmation" sub="Exact operations to be applied.">
      {!csId ? <EmptyState title="No change-set" hint="An approved change-set is required before execution." /> :
        cs.loading ? <LoadingRows /> : !changeSet ? <EmptyState title="Change-set unavailable" hint={cs.error ?? "Not found"} /> : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-bg-surface/50 p-3 text-xs">
            <span className="font-semibold text-text-primary">{ops.length} total operations</span>
            <Badge variant="success">{counts.create} create</Badge>
            <Badge variant="entry">{counts.update} update</Badge>
            <Badge variant="error">{counts.delete} delete</Badge>
            <StatusPill status={String(changeSet.status)} />
          </div>
          <div className="flex flex-col gap-1.5">{ops.map((op) => <OperationRow key={op.id} op={op} />)}</div>
          <Button disabled={busy} onClick={() => void execute()}>
            {busy ? "Executing…" : `Execute ${ops.length} operations`}
          </Button>
        </div>
      )}
    </DocShell>
  );
}

export function ExecutionResults({ execId }: { execId?: string }) {
  const { data, error, loading } = useIntelligenceResource("executionResults", execId, !!execId);
  const res = (data as { data?: Record<string, unknown> })?.data ?? data;
  if (!execId) return <DocShell title="Execution Results"><EmptyState title="No execution" hint="Run a change-set to see verified results." /></DocShell>;
  if (loading) return <DocShell title="Execution Results"><LoadingRows n={2} /></DocShell>;
  if (error || !res) return <DocShell title="Execution Results"><EmptyState title="No results" hint={error ?? undefined} /></DocShell>;
  const o = res as Record<string, unknown>;
  return (
    <DocShell title="Execution Results" sub="Verified outcome — success, partial, reconciliation or failure.">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-mono text-text-primary">{String(execId).slice(0, 12)}…</span>
        <StatusPill status={String(o.status ?? o.state ?? "unknown")} />
        {typeof o.executed === "number" && <span className="text-text-muted">{o.executed} executed</span>}
        {typeof o.failed === "number" && <span className="text-text-muted">{o.failed} failed</span>}
      </div>
      {"operations" in o && Array.isArray((o as { operations?: unknown[] }).operations) && (
        <ol className="mt-2 flex flex-col gap-1.5">
          {((o as { operations?: ProposedOperation[] }).operations ?? []).slice(0, 50).map((op, i) => (
            <OperationRow key={op?.id ?? i} op={op} />
          ))}
        </ol>
      )}
    </DocShell>
  );
}

// ── 13. Audit History ─────────────────────────────────────────────────────
export function AuditHistory({ docId }: { docId?: string }) {
  const { data, error, loading } = useIntelligenceResource("history", docId, !!docId);
  const ev = ((data as { data?: Array<Record<string, unknown>> })?.data ?? data) as Array<Record<string, unknown>> | null;
  if (!docId) return <DocShell title="Audit History"><EmptyState title="No document selected" /></DocShell>;
  if (loading) return <DocShell title="Audit History"><LoadingRows n={2} /></DocShell>;
  if (error || !ev) return <DocShell title="Audit History"><EmptyState title="No audit events" hint={error ?? undefined} /></DocShell>;
  return (
    <DocShell title="Audit History" sub={`${ev.length} events`}>
      {ev.length === 0 ? <EmptyState title="No events yet" /> : (
        <ol className="flex flex-col gap-1.5">
          {ev.slice(0, 40).map((e, i) => (
            <li key={i} className="flex items-center justify-between rounded-lg border border-border/30 p-2 text-xs">
              <span className="font-mono text-text-primary">{String(e.action ?? e.event_type ?? e.action_type ?? "event")}</span>
              <span className="text-text-muted">{String(e.timestamp ?? e.created_at ?? "")}</span>
            </li>
          ))}
        </ol>
      )}
    </DocShell>
  );
}

// ── 14. Schema Registry + 15. Intelligence Administration ────────────────
export function SchemaRegistry() {
  const modules = useIntelligenceResource("modules", undefined, true);
  const list = ((modules.data as { data?: Array<Record<string, unknown>> })?.data ?? modules.data) as Array<Record<string, unknown>> | null;
  return (
    <DocShell title="Schema Registry" sub="Modules and their registered entity schemas.">
      {modules.loading ? <LoadingRows n={2} /> : !list || list.length === 0 ? <EmptyState title="No modules registered" /> : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {list.map((m) => {
            const o = m as Record<string, unknown>;
            const entities = (o.entities ?? o.schemas ?? []) as unknown[];
            return (
              <div key={String(o.id ?? o.name)} className="rounded-lg border border-border/30 p-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-text-primary">{String(o.name ?? o.id)}</h3>
                  <StatusPill status={String(o.status ?? "active")} />
                </div>
                {Array.isArray(entities) && entities.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-1">
                    {entities.slice(0, 12).map((e, i) => (
                      <li key={i} className="rounded bg-bg-surface px-2 py-0.5 font-mono text-[10px] text-text-muted">
                        {String((e as Record<string, unknown>).name ?? (e as Record<string, unknown>).entity ?? e)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </DocShell>
  );
}

export function IntelligenceAdministration() {
  const metrics = useIntelligenceResource("metrics", undefined, true);
  const m = ((metrics.data as { data?: Record<string, unknown> })?.data ?? metrics.data) as Record<string, unknown> | null;
  return (
    <DocShell title="Intelligence Administration" sub="Engine health, security posture and configuration surface.">
      {metrics.loading ? <LoadingRows n={2} /> : !m ? <EmptyState title="No metrics" hint={metrics.error ?? "Engine not reachable"} /> : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Object.entries(m).slice(0, 8).map(([k, v]) => (
            <div key={k} className="rounded-lg border border-border/30 p-3">
              <p className="text-[10px] font-medium uppercase text-text-muted">{k.replace(/([A-Z])/g, " $1")}</p>
              <p className="mt-0.5 font-mono text-sm text-text-primary">{typeof v === "object" ? JSON.stringify(v).slice(0, 40) : String(v)}</p>
            </div>
          ))}
        </div>
      )}
      <p className="text-[11px] text-text-muted">
        Security: RBAC-gated, tenant-scoped, quarantined uploads, untrusted-input handling, protected evidence, and strict two-person approval are enforced by the engine — document content can never modify policy or grant permission.
      </p>
    </DocShell>
  );
}

function KV({ k, v, mono }: { k: string; v: React.ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-medium uppercase tracking-wide text-text-muted">{k}</dt>
      <dd className={`mt-0.5 break-all ${mono ? "font-mono text-[11px]" : "text-xs"} text-text-primary`}>{v}</dd>
    </div>
  );
}
