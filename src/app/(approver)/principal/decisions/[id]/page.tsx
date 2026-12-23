"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useApiResource } from "@/hooks/useApiResource";
import { PageHeader } from "@/components/principal/shared/PrincipalPageHeader";
import { PageLoading as Loading } from "@/components/shared/LoadingStates";
import { EmptyState } from "@/components/shared/EmptyState";
import { formatDateTime, humanizeCode } from "@/lib/utils";
import {
  ArrowLeft,
  FileText,
  User,
  GitBranch,
  ShieldCheck,
  Network,
  Clock,
} from "lucide-react";

interface DecisionDetail {
  id: string;
  decision_no: string;
  case_id: string;
  operation: string;
  actor_id: string;
  actor_role: string;
  role_context: string;
  authority_source: string;
  authority_ids: string | null;
  delegation_id: string | null;
  reason: string;
  evidence: unknown;
  impact: unknown;
  previous_state: string | null;
  resulting_state: string | null;
  timestamp: string;
  created_at: string;
  actor_name: string | null;
  actor_email: string | null;
  delegatee_name: string | null;
  delegator_name: string | null;
  delegation_scope: string | null;
  delegation_expires: string | null;
}

interface RelatedDecision {
  id: string;
  decision_no: string;
  operation: string;
  actor_role?: string;
  resulting_state: string | null;
  reason: string;
  timestamp: string;
}

interface DecisionDetailPayload {
  decision: DecisionDetail;
  sameOperation: RelatedDecision[];
  sameActor: RelatedDecision[];
}

type DecisionDetailResponse = { success?: boolean; data: DecisionDetailPayload };

function fmtVal(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "object") return JSON.stringify(v, null, 2);
  return String(v);
}

function KVRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-border-1 last:border-0">
      <dt className="text-xs text-text-muted shrink-0">{label}</dt>
      <dd className="text-xs text-text-primary text-right min-w-0 break-words">{children}</dd>
    </div>
  );
}

/**
 * /principal/decisions/[id] — dedicated page for one decision record.
 * Full provenance, evidence, impact, delegation context, and related
 * decisions — no drawers, no side panels.
 */
export default function DecisionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const decisionId = id ?? "";

  const { data, loading } = useApiResource<DecisionDetailResponse>(
    `/api/principal/decisions/${encodeURIComponent(decisionId)}`,
    { ttlMs: 30_000, enabled: !!decisionId },
  );

  const d = data?.data?.decision;

  return (
    <div className="space-y-4">
      <PageHeader
        title={d ? `Decision · ${d.decision_no}` : "Decision Record"}
        subtitle={d ? `${d.operation} · ${formatDateTime(d.timestamp)}` : "Loading…"}
      />

      <div className="flex items-center justify-between gap-3">
        <Link
          href="/principal/decisions"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="size-3.5" />
          Back to Decision Ledger
        </Link>
        {d?.delegation_id && (
          <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-600">
            Delegation-linked
          </span>
        )}
      </div>

      <ContextSituationBar
        roleLabel="Principal"
        purpose="Complete record of one institutional decision — provenance, evidence, impact, and context"
        why="A self-contained decision record supports audit, dispute resolution, and institutional memory."
        contextLabel="Decision Record"
        statusSummary={
          d
            ? `${d.operation} by ${d.actor_name ?? humanizeCode(d.actor_role)} — ${d.resulting_state ?? "no state recorded"}.`
            : "Loading record…"
        }
        primaryAction={{ label: "Audit Ledger", href: "/principal/governance/audit" }}
        secondaryAction={{ label: "Escalations", href: "/principal/escalations" }}
      />

      {loading && !d ? (
        <Loading />
      ) : !d ? (
        <EmptyState
          title="Decision not found"
          description="This record does not exist or is not visible to your role."
        />
      ) : (
        <div className="space-y-4">
          {/* Decision core */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <FileText className="size-4 text-action-primary" />
              Decision
            </h2>
            <dl>
              <KVRow label="Decision no">
                <span className="font-mono text-[11px] text-action-primary">{d.decision_no}</span>
              </KVRow>
              <KVRow label="Operation">
                <span className="font-mono text-[11px]">{d.operation}</span>
              </KVRow>
              <KVRow label="Case">
                <span className="font-mono text-[11px]">{d.case_id}</span>
              </KVRow>
              <KVRow label="Recorded at">
                <Clock className="mr-1 inline size-3 text-text-muted" />
                {formatDateTime(d.timestamp)}
              </KVRow>
              <KVRow label="State transition">
                <span className="font-mono text-[11px]">
                  {d.previous_state ?? "∅"} → <strong>{d.resulting_state ?? "?"}</strong>
                </span>
              </KVRow>
            </dl>
          </section>

          {/* Actor */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <User className="size-4 text-action-primary" />
              Actor &amp; Authority
            </h2>
            <dl>
              <KVRow label="Name">{d.actor_name ?? "System"}</KVRow>
              <KVRow label="Role">
                <span className="capitalize">{humanizeCode(d.actor_role)}</span>
              </KVRow>
              <KVRow label="Role context">
                <span className="capitalize">{humanizeCode(d.role_context)}</span>
              </KVRow>
              <KVRow label="Authority source">
                <span className="font-mono text-[11px] text-action-primary">{d.authority_source}</span>
              </KVRow>
            </dl>
          </section>

          {/* Reason */}
          {d.reason && (
            <section className="surface-card p-4 space-y-2">
              <h2 className="text-sm font-semibold text-text-primary">Reason</h2>
              <p className="text-xs text-text-secondary leading-relaxed">{d.reason}</p>
            </section>
          )}

          {/* Evidence + impact */}
          <div className="grid gap-4 sm:grid-cols-2">
            <section className="surface-card p-4 space-y-2">
              <h2 className="text-sm font-semibold text-text-primary">Evidence</h2>
              <pre className="whitespace-pre-wrap rounded-lg bg-bg-elevated p-3 text-[11px] text-text-secondary max-h-64 overflow-auto">
                {fmtVal(d.evidence)}
              </pre>
            </section>
            <section className="surface-card p-4 space-y-2">
              <h2 className="text-sm font-semibold text-text-primary">Impact</h2>
              <pre className="whitespace-pre-wrap rounded-lg bg-bg-elevated p-3 text-[11px] text-text-secondary max-h-64 overflow-auto">
                {fmtVal(d.impact)}
              </pre>
            </section>
          </div>

          {/* Delegation context */}
          {d.delegation_id && (
            <section className="surface-card border-l-4 border-l-amber-500 p-4 space-y-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <GitBranch className="size-4 text-amber-500" />
                Delegation
              </h2>
              <dl>
                {d.delegator_name && <KVRow label="Delegated by">{d.delegator_name}</KVRow>}
                {d.delegatee_name && <KVRow label="Acted by (delegatee)">{d.delegatee_name}</KVRow>}
                {d.delegation_scope && <KVRow label="Scope">{d.delegation_scope}</KVRow>}
                {d.delegation_expires && (
                  <KVRow label="Expiry">
                    {new Date(d.delegation_expires).toLocaleString()}
                  </KVRow>
                )}
              </dl>
              <div className="pt-1">
                <Link
                  href="/principal/governance/delegations"
                  className="text-xs font-semibold text-action-primary hover:underline"
                >
                  Open delegations desk →
                </Link>
              </div>
            </section>
          )}

          {/* Related decisions: same operation */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Network className="size-4 text-action-primary" />
              Same Operation · Recent
            </h2>
            {data?.data?.sameOperation && data.data.sameOperation.length > 0 ? (
              <ul className="space-y-1.5">
                {data.data.sameOperation.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/principal/decisions/${r.id}`}
                      className="flex items-center justify-between gap-3 rounded-lg bg-bg-elevated px-3 py-2 text-xs hover:bg-bg-surface transition-colors"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="font-mono text-[11px] text-text-primary">{r.decision_no}</span>
                        {r.actor_role && (
                          <span className="ml-2 text-text-muted capitalize">{humanizeCode(r.actor_role)}</span>
                        )}
                      </span>
                      <span className="shrink-0 text-[11px] text-text-muted tabular-nums">
                        {formatDateTime(r.timestamp)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-text-muted">No other recent decisions on this operation.</p>
            )}
          </section>

          {/* Cross references */}
          <div className="flex flex-wrap gap-2">
            <Link
              href="/principal/governance/audit"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
            >
              <ShieldCheck className="size-3.5" /> Audit Ledger
            </Link>
            <Link
              href="/principal/escalations"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
            >
              <GitBranch className="size-3.5" /> Escalations
            </Link>
            <Link
              href="/principal/cases"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
            >
              <FileText className="size-3.5" /> Case Register
            </Link>
          </div>
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/principal/decisions", label: "Decision Ledger" },
          { href: "/principal/governance/audit", label: "Audit Ledger" },
          { href: "/principal", label: "Command Center" },
        ]}
      />
    </div>
  );
}
