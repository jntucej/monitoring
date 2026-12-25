"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useApiResource } from "@/hooks/useApiResource";
import { PageHeader } from "@/components/principal/shared/PrincipalPageHeader";
import { PageLoading as Loading } from "@/components/shared/LoadingStates";
import { EmptyState } from "@/components/shared/EmptyState";
import { formatDateTime } from "@/lib/utils";
import {
  ArrowLeft,
  GitBranch,
  User,
  ShieldCheck,
  Clock,
  FileText,
  Network,
} from "lucide-react";

interface DelegationDetail {
  id: string;
  delegator_role: string | null;
  delegatee_role: string | null;
  scope: string | null;
  note: string | null;
  created_at: string;
  expires_at: string | null;
  delegator_name: string | null;
  delegatee_name: string | null;
  is_active: boolean;
}

interface AuditRow {
  id: string;
  action: string;
  user_name: string | null;
  user_role: string | null;
  timestamp: string;
}

interface RelatedDelegation {
  id: string;
  delegatee_role: string | null;
  scope: string | null;
  created_at: string;
  expires_at: string | null;
  is_active: boolean;
}

interface DelegationDetailPayload {
  delegation: DelegationDetail;
  auditTrail: AuditRow[];
  relatedDelegations: RelatedDelegation[];
}

type DelegationDetailResponse = { success?: boolean; data: DelegationDetailPayload };

function KVRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-border-1 last:border-0">
      <dt className="text-xs text-text-muted shrink-0">{label}</dt>
      <dd className="text-xs text-text-primary text-right min-w-0 break-words">{children}</dd>
    </div>
  );
}

/**
 * /principal/governance/delegations/[id] — dedicated page for one delegation.
 * No drawers: the full delegation record, audit trail, and related
 * delegations are all on this page.
 */
export default function DelegationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const delegationId = id ?? "";

  const { data, loading } = useApiResource<DelegationDetailResponse>(
    `/api/principal/delegations/${encodeURIComponent(delegationId)}`,
    { ttlMs: 30_000, enabled: !!delegationId },
  );

  const d = data?.data?.delegation;

  const roleLabel = (r: string | null | undefined) =>
    r ? r.replace(/_/g, " ") : "—";

  return (
    <div className="space-y-4">
      <PageHeader
        title={d ? `Delegation · ${roleLabel(d.delegatee_role)}` : "Delegation Record"}
        subtitle={
          d
            ? `${d.is_active ? "Active" : "Expired"} · issued ${formatDateTime(d.created_at)}`
            : "Loading…"
        }
      />

      <div className="flex items-center justify-between gap-3">
        <Link
          href="/principal/governance/delegations"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="size-3.5" />
          Back to Delegations Desk
        </Link>
        {d && (
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              d.is_active
                ? "bg-emerald-500/15 text-emerald-600"
                : "bg-bg-elevated text-text-muted"
            }`}
          >
            {d.is_active ? "Active" : "Expired"}
          </span>
        )}
      </div>

      <ContextSituationBar
        roleLabel="Principal"
        purpose="Complete record of one delegation of executive authority"
        why="A self-contained delegation record supports institutional memory, audit readiness, and accountability for delegated power."
        contextLabel="Delegation Record"
        statusSummary={
          d
            ? `${roleLabel(d.delegatee_role)} holding ${d.scope ?? "all workflows"} since ${formatDateTime(d.created_at)}.`
            : "Loading delegation…"
        }
        primaryAction={{ label: "Decision Ledger", href: "/principal/decisions" }}
        secondaryAction={{ label: "Audit Ledger", href: "/principal/governance/audit" }}
      />

      {loading && !d ? (
        <Loading />
      ) : !d ? (
        <EmptyState
          title="Delegation not found"
          description="This record does not exist or is not visible to your role."
        />
      ) : (
        <div className="space-y-4">
          {/* Core record */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <GitBranch className="size-4 text-action-primary" />
              Delegation
            </h2>
            <dl>
              <KVRow label="Delegated to">
                <span className="font-semibold">{roleLabel(d.delegatee_role)}</span>
                {d.delegatee_name && (
                  <span className="ml-1.5 text-text-muted">({d.delegatee_name})</span>
                )}
              </KVRow>
              <KVRow label="Scope">{d.scope ?? "All workflows"}</KVRow>
              <KVRow label="Issued at">
                <Clock className="mr-1 inline size-3 text-text-muted" />
                {formatDateTime(d.created_at)}
              </KVRow>
              <KVRow label="Expires">
                {d.expires_at ? formatDateTime(d.expires_at) : "Indefinite"}
              </KVRow>
              {d.note && <KVRow label="Reason / note">{d.note}</KVRow>}
              <KVRow label="Record ID">
                <span className="font-mono text-[11px]">{d.id}</span>
              </KVRow>
            </dl>
          </section>

          {/* Issued by */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <User className="size-4 text-action-primary" />
              Issued By
            </h2>
            <dl>
              <KVRow label="Delegator">{d.delegator_name ?? "Principal"}</KVRow>
              {d.delegator_role && (
                <KVRow label="Role">
                  <span className="capitalize">{roleLabel(d.delegator_role)}</span>
                </KVRow>
              )}
            </dl>
          </section>

          {/* Audit trail */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <ShieldCheck className="size-4 text-action-primary" />
              Delegation Audit Trail
            </h2>
            {data?.data?.auditTrail && data.data.auditTrail.length > 0 ? (
              <ul className="space-y-1.5">
                {data.data.auditTrail.map((a) => (
                  <li
                    key={a.id}
                    className="flex items-center justify-between gap-3 rounded-lg bg-bg-elevated px-3 py-2 text-xs"
                  >
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-mono text-[11px] text-text-primary">{a.action}</span>
                      {a.user_name && <span className="ml-2 text-text-muted">{a.user_name}</span>}
                    </span>
                    <span className="shrink-0 text-[11px] text-text-muted tabular-nums">
                      {formatDateTime(a.timestamp)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-text-muted">No audit entries recorded for this delegation.</p>
            )}
            <div className="pt-1">
              <Link
                href="/principal/governance/audit"
                className="text-xs font-semibold text-action-primary hover:underline"
              >
                Open full audit ledger →
              </Link>
            </div>
          </section>

          {/* Related delegations */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Network className="size-4 text-action-primary" />
              Other Delegations · Same Delegator
            </h2>
            {data?.data?.relatedDelegations && data.data.relatedDelegations.length > 0 ? (
              <ul className="space-y-1.5">
                {data.data.relatedDelegations.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/principal/governance/delegations/${r.id}`}
                      className="flex items-center justify-between gap-3 rounded-lg bg-bg-elevated px-3 py-2 text-xs hover:bg-bg-surface transition-colors"
                    >
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-semibold text-text-primary">
                          {roleLabel(r.delegatee_role)}
                        </span>
                        {r.scope && <span className="ml-2 text-text-muted">· {r.scope}</span>}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          r.is_active
                            ? "bg-emerald-500/15 text-emerald-600"
                            : "bg-bg-elevated text-text-muted"
                        }`}
                      >
                        {r.is_active ? "Active" : "Expired"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-text-muted">No other delegations by this delegator.</p>
            )}
          </section>

          {/* Cross references */}
          <div className="flex flex-wrap gap-2">
            <Link
              href="/principal/decisions"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
            >
              <FileText className="size-3.5" /> Decision Ledger
            </Link>
            <Link
              href="/principal/escalations"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
            >
              <GitBranch className="size-3.5" /> Escalations
            </Link>
            <Link
              href="/principal/governance/reports"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
            >
              <ShieldCheck className="size-3.5" /> Governance Reports
            </Link>
          </div>
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/principal/governance/delegations", label: "Delegations Desk" },
          { href: "/principal/decisions", label: "Decision Ledger" },
          { href: "/principal/governance", label: "Governance" },
          { href: "/principal", label: "Command Center" },
        ]}
      />
    </div>
  );
}
