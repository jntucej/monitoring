"use client";
//
// Intelligence Center — shared primitives (status pills, empty states,
// diff rows, risk badges). Reused by the panel set so every screen shows
// real engine data with honest empty/unavailable states.
//
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProcessingRun, ProposedOperation, ValidationFinding } from "./useIntelligence";

export function StatusPill({ status }: { status?: string }) {
  if (!status) return <span className="text-xs text-text-muted">—</span>;
  const s = status.toLowerCase();
  const variant =
    ["completed", "ok", "passed", "eligible", "approved", "executed", "accepted"].includes(s) ? "success"
    : ["failed", "error", "critical", "blocked", "rejected"].includes(s) ? "error"
    : ["running", "processing", "pending", "queued", "verifying", "executing"].includes(s) ? "entry"
    : ["warn", "warning", "needs_review", "changes_requested", "partial_failure", "reconciliation_required"].includes(s) ? "dayout"
    : "leave";
  return <Badge variant={variant as "success" | "error" | "entry" | "dayout" | "leave"}>{s}</Badge>;
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-border/50 p-8 text-center">
      <p className="text-sm font-medium text-text-primary">{title}</p>
      {hint && <p className="max-w-sm text-xs text-text-muted">{hint}</p>}
    </div>
  );
}

export function LoadingRows({ n = 3 }: { n?: number }) {
  return (
    <div className="space-y-2" aria-busy="true">
      {Array.from({ length: n }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
    </div>
  );
}

export function RiskBadge({ level }: { level?: string }) {
  if (!level) return null;
  const v = level.toLowerCase();
  return (
    <Badge variant={(v === "high" ? "error" : v === "medium" ? "dayout" : "success") as "error" | "dayout" | "success"}>
      {v} risk
    </Badge>
  );
}

export function OperationRow({ op }: { op: ProposedOperation }) {
  const opType = op.operation_type?.toUpperCase();
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/40 bg-bg-surface/40 p-2.5 text-xs">
      <span className={`font-mono font-semibold ${opType === "DELETE" ? "text-action-danger" : opType === "CREATE" ? "text-action-success" : "text-action-warning"}`}>
        {opType ?? "—"}
      </span>
      <span className="text-text-primary">{op.target_module}/{op.target_entity}</span>
      {op.target_id && <span className="font-mono text-text-muted">{op.target_id}</span>}
      <StatusPill status={op.conflict_status === "conflict" ? "conflict" : op.status} />
      {op.conflict_status === "conflict" && <Badge variant="error">conflict</Badge>}
      <RiskBadge level={op.risk_level} />
    </div>
  );
}

export function ValidationFindingRow({ f }: { f: ValidationFinding }) {
  const sev = f.severity?.toLowerCase();
  const tone =
    sev === "critical" || sev === "error" ? "text-action-danger" :
    sev === "warning" ? "text-action-warning" : "text-text-muted";
  return (
    <li className="flex items-start gap-2.5 rounded-lg border border-border/30 p-2.5 text-xs">
      <StatusPill status={f.result} />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-text-primary">{f.message || f.rule_id}</p>
        {f.field_path && <p className="mt-0.5 font-mono text-[11px] text-text-muted">{f.field_path}</p>}
        {(f.actual_value !== undefined || f.expected_value !== undefined) && (
          <p className={`mt-1 font-mono text-[11px] ${tone}`}>
            {f.actual_value !== undefined && <>actual: {JSON.stringify(f.actual_value)}</>}
            {f.actual_value !== undefined && f.expected_value !== undefined && " → "}
            {f.expected_value !== undefined && <>expected: {JSON.stringify(f.expected_value)}</>}
          </p>
        )}
      </div>
      {f.evidence_ref && <span className="shrink-0 font-mono text-[10px] text-text-muted">e:{f.evidence_ref.slice(0, 8)}</span>}
    </li>
  );
}

/** Real stage progress for a processing run. No invented percentages — a stage
    only shows "complete" when the engine marks it so. */
export function StageTracker({ run }: { run?: ProcessingRun | null }) {
  if (!run) return <EmptyState title="No processing run yet" hint="Trigger processing to see real per-stage progress." />;
  const stages = Object.entries(run.stages ?? {});
  return (
    <ol className="space-y-2" aria-label="Processing stages">
      {stages.map(([key, s]) => {
        const st = String(s?.status ?? "pending").toLowerCase();
        const done = st === "complete" || st === "skipped";
        const failed = st === "failed" || st === "blocked";
        return (
          <li key={key} className="flex items-center gap-2.5 text-xs">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${done ? "bg-action-success" : failed ? "bg-action-danger" : st === "running" ? "animate-pulse bg-action-info" : "bg-border"}`} />
            <span className="font-mono text-[11px] text-text-muted">{key}</span>
            <span className={done ? "text-action-success" : failed ? "text-action-danger" : "text-text-muted"}>{st}</span>
            {"detail" in (s ?? {}) && String(s.detail) && <span className="truncate text-text-muted">{String(s.detail)}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** Before/after diff for one field. */
export function DiffRow({ field, before, after }: { field: string; before?: unknown; after?: unknown }) {
  const b = JSON.stringify(before ?? null);
  const a = JSON.stringify(after ?? null);
  const changed = b !== a;
  return (
    <div className="grid grid-cols-[minmax(60px,0.6fr)_1fr_1fr] gap-2 border-b border-border/20 py-1.5 text-xs last:border-0">
      <span className="font-mono text-[11px] text-text-muted">{field}</span>
      <span className={`break-all font-mono text-[11px] ${changed ? "text-action-danger" : "text-text-muted"}`}>{b === "null" ? "∅" : b}</span>
      <span className={`break-all font-mono text-[11px] ${changed ? "text-action-success" : "text-text-muted"}`}>{a === "null" ? "∅" : a}</span>
    </div>
  );
}
