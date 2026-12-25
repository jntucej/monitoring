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
  TrendingUp,
  User,
  ShieldCheck,
  Clock,
  FileText,
} from "lucide-react";

interface EscalationDetail {
  id: string;
  case_id: string | null;
  target_role: string | null;
  target_context: string | null;
  severity: string;
  reason: string;
  source: string | null;
  status: string;
  recommended_action: string | null;
  created_at: string;
  updated_at: string | null;
  case_title: string | null;
  case_subject: string | null;
  case_category: string | null;
  case_urgency: string | null;
  case_status: string | null;
}

interface AuditRow {
  id: string;
  action: string;
  user_name: string | null;
  user_role: string | null;
  details: Record<string, unknown> | null;
  timestamp: string;
}

interface RelatedCase {
  id: string;
  title: string;
  status: string;
  urgency: string | null;
  subject_ref: string | null;
  category: string | null;
  created_at: string;
}

interface EscalationDetailPayload {
  escalation: EscalationDetail;
  auditTrail: AuditRow[];
  relatedCases: RelatedCase[];
}

type EscalationDetailResponse = { success?: boolean; data: EscalationDetailPayload };

function KVRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-border-1 last:border-0">
      <dt className="text-xs text-text-muted shrink-0">{label}</dt>
      <dd className="text-xs text-text-primary text-right min-w-0 break-words">{children}</dd>
    </div>
  );
}

function sevChip(sev: string | null | undefined) {
  if (!sev) return null;
  const s = sev.toUpperCase();
  const map: Record<string, string> = {
    CRITICAL: "bg-red-500/15 text-red-600",
    HIGH: "bg-amber-500/15 text-amber-600",
    MEDIUM: "bg-sky-500/15 text-sky-600",
    LOW: "bg-emerald-500/15 text-emerald-600",
    INFO: "bg-bg-elevated text-text-muted",
  };
  const cls = map[s] ?? "bg-bg-elevated text-text-secondary";
  return (
    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${cls}`}>
      {s}
    </span>
  );
}

/**
 * /principal/escalations/[id] — dedicated page for one escalation record.
 * No drawers: full record, linked case, audit trail, and related cases.
 */
export default function EscalationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const escalationId = id ?? "";

  const { data, loading } = useApiResource<EscalationDetailResponse>(
    `/api/principal/escalations/${encodeURIComponent(escalationId)}`,
    { ttlMs: 30_000, enabled: !!escalationId },
  );

  const e = data?.data?.escalation;

  return (
    <div className="space-y-4">
      <PageHeader
        title={e ? "Escalation Record" : "Escalation"}
        subtitle={e ? `Sev ${e.severity} · ${e.status}` : "Loading…"}
      />

      <div className="flex items-center justify-between gap-3">
        <Link
          href="/principal/escalations"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="size-3.5" />
          Back to Escalations
        </Link>
        {e && sevChip(e.severity)}
      </div>

      <ContextSituationBar
        roleLabel="Principal"
        purpose="One escalation, fully documented"
        why="A self-contained escalation record supports executive review and institutional memory."
        contextLabel="Escalation Record"
        statusSummary={
          e ? `${e.reason} · target ${e.target_role ?? "ladder"} · ${e.status}` : "Loading…"
        }
        severity={e?.severity?.toUpperCase() === "CRITICAL" ? "critical" : "warn"}
        primaryAction={{ label: "Attention Queue", href: "/principal/attention" }}
        secondaryAction={{ label: "Cases Ledger", href: "/principal/cases" }}
      />

      {loading && !e ? (
        <Loading />
      ) : !e ? (
        <EmptyState
          title="Escalation not found"
          description="This record does not exist or is not visible to your role."
        />
      ) : (
        <div className="space-y-4">
          {/* Escalation record */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <TrendingUp className="size-4 text-action-primary" />
              Escalation
            </h2>
            <p className="text-sm text-text-primary">{e.reason}</p>
            <dl>
              <KVRow label="Status">
                <span className="rounded-full bg-bg-elevated px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                  {e.status}
                </span>
              </KVRow>
              <KVRow label="Source">
                <span className="font-mono text-[11px]">{e.source ?? "policy"}</span>
              </KVRow>
              {e.recommended_action && (
                <KVRow label="Recommended action">{e.recommended_action}</KVRow>
              )}
              <KVRow label="Created">
                <Clock className="mr-1 inline size-3 text-text-muted" />
                {formatDateTime(e.created_at)}
              </KVRow>
              {e.updated_at && <KVRow label="Updated">{formatDateTime(e.updated_at)}</KVRow>}
              <KVRow label="Record ID">
                <span className="font-mono text-[11px]">{e.id}</span>
              </KVRow>
            </dl>
          </section>

          {/* Target authority */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <User className="size-4 text-action-primary" />
              Target Authority
            </h2>
            <dl>
              <KVRow label="Target role">{e.target_role ?? "Ladder"}</KVRow>
              <KVRow label="Target context">{e.target_context ?? "—"}</KVRow>
            </dl>
          </section>

          {/* Linked case */}
          {(e.case_id || e.case_title) && (
            <section className="surface-card p-4 space-y-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <FileText className="size-4 text-action-primary" />
                Linked Case
              </h2>
              <dl>
                {e.case_title && <KVRow label="Title">{e.case_title}</KVRow>}
                {e.case_subject && (
                  <KVRow label="Subject">
                    <span className="font-mono text-[11px]">{e.case_subject}</span>
                  </KVRow>
                )}
                {e.case_category && <KVRow label="Category">{e.case_category}</KVRow>}
                {e.case_urgency && (
                  <KVRow label="Urgency">{sevChip(e.case_urgency)}</KVRow>
                )}
                {e.case_status && (
                  <KVRow label="Case status">{e.case_status}</KVRow>
                )}
              </dl>
              {e.case_id && (
                <Link
                  href={`/principal/cases/${e.case_id}`}
                  className="text-xs font-semibold text-action-primary hover:underline"
                >
                  Open full case record →
                </Link>
              )}
            </section>
          )}

          {/* Audit trail */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <ShieldCheck className="size-4 text-action-primary" />
              Audit Trail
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
              <p className="text-xs text-text-muted">No audit entries recorded for this escalation.</p>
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

          {/* Related open cases */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="text-sm font-semibold text-text-primary">Other Open Cases</h2>
            {data?.data?.relatedCases && data.data.relatedCases.length > 0 ? (
              <ul className="space-y-1.5">
                {data.data.relatedCases.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/principal/cases/${c.id}`}
                      className="flex items-center justify-between gap-3 rounded-lg bg-bg-elevated px-3 py-2 text-xs hover:bg-bg-surface transition-colors"
                    >
                      <span className="min-w-0 flex-1 truncate font-medium text-text-primary">
                        {c.title}
                      </span>
                      <span className="shrink-0 text-[11px] text-text-muted">
                        {c.status}
                        {c.urgency ? ` · ${c.urgency}` : ""}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-text-muted">No other open cases.</p>
            )}
          </section>

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            <Link
              href="/principal/attention"
              className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3 py-1.5 text-xs font-semibold text-text-inverted hover:opacity-90"
            >
              <ShieldCheck className="size-3.5" /> Open in Attention Queue
            </Link>
            <Link
              href="/principal/governance/audit"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
            >
              <FileText className="size-3.5" /> Audit Ledger
            </Link>
          </div>
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/principal/escalations", label: "Escalations" },
          { href: "/principal/attention", label: "Attention Queue" },
          { href: "/principal/cases", label: "Cases" },
          { href: "/principal", label: "Command Center" },
        ]}
      />
    </div>
  );
}
