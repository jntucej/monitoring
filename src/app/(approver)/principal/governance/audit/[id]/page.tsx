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
  ShieldCheck,
  User,
  FileText,
  Network,
  Link as LinkIcon,
  Clock,
  GitBranch,
} from "lucide-react";

interface AuditEventDetail {
  event_id: string;
  action: string;
  resource: string | null;
  resource_id: string | null;
  actor_id: string | null;
  actor_name: string | null;
  actor_email: string | null;
  actor_role: string | null;
  role_context: string | null;
  ip_address: string | null;
  latency_ms: number | null;
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  created_at: string;
  decision_no: string | null;
  decision_operation: string | null;
  authority_source: string | null;
  resulting_state: string | null;
  decision_reason: string | null;
  decision_at: string | null;
}

interface StateDiffRow {
  field: string;
  before: unknown;
  after: unknown;
}

interface RelatedEvent {
  event_id: string;
  action: string;
  resource: string | null;
  created_at: string;
  actor_name: string | null;
}

interface ActorRecentEvent {
  event_id: string;
  action: string;
  resource: string | null;
  created_at: string;
}

interface AuditDetailResponse {
  event: AuditEventDetail;
  stateDiff: StateDiffRow[];
  relatedEvents: RelatedEvent[];
  actorRecentEvents: ActorRecentEvent[];
}

function KVPair({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-border-1 last:border-0">
      <dt className="text-xs text-text-muted shrink-0">{label}</dt>
      <dd className="text-xs text-text-primary text-right min-w-0 break-words">{children}</dd>
    </div>
  );
}

function fmtState(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/**
 * /principal/governance/audit/[id] — the dedicated forensic page for one
 * audit event. No drawers, no side panels: the complete record (event,
 * state diff, linked decision, related events, actor history) is all
 * here on one page.
 */
export default function AuditEventPage() {
  const { id } = useParams<{ id: string }>();
  const eventId = id ?? "";

  const { data, loading } = useApiResource<AuditDetailResponse>(
    `/api/principal/audit/${encodeURIComponent(eventId)}`,
    { ttlMs: 30_000, enabled: !!eventId },
  );

  const ev = data?.event;

  return (
    <div className="space-y-4">
      <PageHeader
        title={ev ? `Audit Event · ${ev.action}` : "Audit Event"}
        subtitle={ev ? `Recorded ${formatDateTime(ev.created_at)} — full forensic record` : "Loading…"}
      />

      <div className="flex items-center justify-between gap-3">
        <Link
          href="/principal/governance/audit"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="size-3.5" />
          Back to Audit Ledger
        </Link>
        {ev?.decision_no && (
          <span className="rounded-full bg-action-primary/10 px-2.5 py-1 text-[11px] font-semibold text-action-primary">
            Linked decision {ev.decision_no}
          </span>
        )}
      </div>

      <ContextSituationBar
        roleLabel="Principal"
        purpose="Complete forensic record of one consequential institutional action"
        why="A self-contained audit record supports board review, regulatory inspection, and dispute resolution."
        contextLabel="Audit Event Record"
        statusSummary={
          ev
            ? `Action ${ev.action} on ${ev.resource ?? "unknown"} by ${ev.actor_name ?? ev.actor_role ?? "system"}.`
            : "Loading record…"
        }
        primaryAction={{ label: "Decision Ledger", href: "/principal/decisions" }}
        secondaryAction={{ label: "Governance Reports", href: "/principal/governance/reports" }}
      />

      {loading && !ev ? (
        <Loading />
      ) : !ev ? (
        <EmptyState
          title="Audit event not found"
          description="This event does not exist or is not visible to your role."
        />
      ) : (
        <div className="space-y-4">
          {/* ── Event core ── */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <ShieldCheck className="size-4 text-action-primary" />
              Event
            </h2>
            <dl>
              <KVPair label="Event ID">
                <span className="font-mono text-[11px]">{ev.event_id}</span>
              </KVPair>
              <KVPair label="Action">
                <span className="rounded-full bg-bg-elevated px-2 py-0.5 font-mono text-[11px]">
                  {ev.action}
                </span>
              </KVPair>
              <KVPair label="Resource">{ev.resource ?? "—"}</KVPair>
              {ev.resource_id && (
                <KVPair label="Resource ID">
                  <span className="font-mono text-[11px]">{ev.resource_id}</span>
                </KVPair>
              )}
              <KVPair label="Recorded at">
                <Clock className="mr-1 inline size-3 text-text-muted" />
                {formatDateTime(ev.created_at)}
              </KVPair>
              {ev.latency_ms !== null && ev.latency_ms !== undefined && (
                <KVPair label="Latency">{ev.latency_ms} ms</KVPair>
              )}
              {ev.ip_address && <KVPair label="IP">{ev.ip_address}</KVPair>}
              {ev.role_context && (
                <KVPair label="Role context">
                  <span className="capitalize">{ev.role_context}</span>
                </KVPair>
              )}
            </dl>
          </section>

          {/* ── Actor ── */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <User className="size-4 text-action-primary" />
              Actor
            </h2>
            <dl>
              <KVPair label="Name">{ev.actor_name ?? "System process"}</KVPair>
              {ev.actor_role && (
                <KVPair label="Role">
                  <span className="capitalize">{ev.actor_role}</span>
                </KVPair>
              )}
              {ev.actor_email && <KVPair label="Email">{ev.actor_email}</KVPair>}
              <KVPair label="Actor ID">
                {ev.actor_id ? <span className="font-mono text-[11px]">{ev.actor_id}</span> : "—"}
              </KVPair>
            </dl>
          </section>

          {/* ── Linked decision ── */}
          {ev.decision_no && (
            <section className="surface-card border-l-4 border-l-action-primary p-4 space-y-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <FileText className="size-4 text-action-primary" />
                Linked Decision
              </h2>
              <dl>
                <KVPair label="Decision no">
                  <span className="font-mono text-[11px] text-action-primary">{ev.decision_no}</span>
                </KVPair>
                {ev.decision_operation && (
                  <KVPair label="Operation">
                    <span className="font-mono text-[11px]">{ev.decision_operation}</span>
                  </KVPair>
                )}
                {ev.decision_reason && (
                  <KVPair label="Reason">{ev.decision_reason}</KVPair>
                )}
                {ev.authority_source && (
                  <KVPair label="Authority source">
                    <span className="font-mono text-[11px]">{ev.authority_source}</span>
                  </KVPair>
                )}
                {ev.resulting_state && (
                  <KVPair label="Resulting state">
                    <span className="capitalize">{ev.resulting_state}</span>
                  </KVPair>
                )}
                {ev.decision_at && (
                  <KVPair label="Decided at">{formatDateTime(ev.decision_at)}</KVPair>
                )}
              </dl>
              <div className="pt-2">
                <Link
                  href="/principal/decisions"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-action-primary hover:underline"
                >
                  <LinkIcon className="size-3.5" />
                  Open decision ledger
                </Link>
              </div>
            </section>
          )}

          {/* ── State diff ── */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <GitBranch className="size-4 text-action-primary" />
              State Change
            </h2>
            {data?.stateDiff && data.stateDiff.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-xs">
                  <thead>
                    <tr className="border-b border-border text-left text-text-muted">
                      <th className="py-1.5 pr-3 font-medium">Field</th>
                      <th className="py-1.5 pr-3 font-medium">Before</th>
                      <th className="py-1.5 font-medium">After</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.stateDiff.map((d) => (
                      <tr key={d.field} className="border-b border-border-1 last:border-0">
                        <td className="py-1.5 pr-3 font-mono text-[11px] text-text-primary">
                          {d.field}
                        </td>
                        <td className="py-1.5 pr-3 text-text-secondary break-words">
                          {fmtState(d.before)}
                        </td>
                        <td className="py-1.5 text-text-primary break-words">
                          {fmtState(d.after)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : ev.before_state || ev.after_state ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-bg-elevated p-3">
                  <p className="mb-1 text-[11px] font-semibold text-text-muted">BEFORE</p>
                  <pre className="whitespace-pre-wrap text-[11px] text-text-secondary">
                    {fmtState(ev.before_state)}
                  </pre>
                </div>
                <div className="rounded-lg bg-emerald-500/5 p-3">
                  <p className="mb-1 text-[11px] font-semibold text-emerald-600">AFTER</p>
                  <pre className="whitespace-pre-wrap text-[11px] text-text-primary">
                    {fmtState(ev.after_state)}
                  </pre>
                </div>
              </div>
            ) : (
              <p className="text-xs text-text-muted">
                No state snapshot captured for this event type.
              </p>
            )}
          </section>

          {/* ── Related events (same resource, 24h) ── */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Network className="size-4 text-action-primary" />
              Related Events · Same Resource · 24h
            </h2>
            {data?.relatedEvents && data.relatedEvents.length > 0 ? (
              <ul className="space-y-1.5">
                {data.relatedEvents.map((r) => (
                  <li key={r.event_id}>
                    <Link
                      href={`/principal/governance/audit/${r.event_id}`}
                      className="flex items-center justify-between gap-3 rounded-lg bg-bg-elevated px-3 py-2 text-xs hover:bg-bg-surface transition-colors"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="font-mono text-[11px] text-text-primary">{r.action}</span>
                        <span className="ml-2 text-text-muted">{r.actor_name ?? "system"}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-text-muted tabular-nums">
                        {formatDateTime(r.created_at)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-text-muted">
                No other events on this resource in the last 24 hours.
              </p>
            )}
          </section>

          {/* ── Actor's recent events ── */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="text-sm font-semibold text-text-primary">
              Recent Activity · {ev.actor_name ?? "Same Actor"}
            </h2>
            {data?.actorRecentEvents && data.actorRecentEvents.length > 0 ? (
              <ul className="space-y-1.5">
                {data.actorRecentEvents.map((r) => (
                  <li key={r.event_id}>
                    <Link
                      href={`/principal/governance/audit/${r.event_id}`}
                      className="flex items-center justify-between gap-3 rounded-lg bg-bg-elevated px-3 py-2 text-xs hover:bg-bg-surface transition-colors"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="font-mono text-[11px] text-text-primary">{r.action}</span>
                        {r.resource && <span className="ml-2 text-text-muted">· {r.resource}</span>}
                      </span>
                      <span className="shrink-0 text-[11px] text-text-muted tabular-nums">
                        {formatDateTime(r.created_at)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-text-muted">No other recent events by this actor.</p>
            )}
          </section>

          {/* ── Cross references ── */}
          <div className="flex flex-wrap gap-2">
            <Link
              href="/principal/decisions"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
            >
              <FileText className="size-3.5" /> Decision Ledger
            </Link>
            <Link
              href="/principal/governance/reports"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
            >
              <ShieldCheck className="size-3.5" /> Governance Reports
            </Link>
            <Link
              href="/principal/escalations"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
            >
              <GitBranch className="size-3.5" /> Escalations
            </Link>
          </div>
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/principal/governance/audit", label: "Audit Ledger" },
          { href: "/principal/decisions", label: "Decision Ledger" },
          { href: "/principal/governance", label: "Governance" },
          { href: "/principal", label: "Command Center" },
        ]}
      />
    </div>
  );
}
