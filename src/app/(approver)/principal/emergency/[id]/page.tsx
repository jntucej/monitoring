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
  Siren,
  User,
  ShieldCheck,
  Clock,
  List,
} from "lucide-react";

interface CommandDetail {
  id: string;
  state: string;
  review_status: string;
  actor_role: string;
  reason: string | null;
  created_at: string;
  updated_at: string | null;
  scopes: string[] | string | null;
}

interface AuditRow {
  id: string;
  action: string;
  user_name: string | null;
  user_role: string | null;
  timestamp: string;
}

interface RecentCommand {
  id: string;
  state: string;
  review_status: string;
  actor_role: string;
  reason: string | null;
  created_at: string;
}

interface EmergencyDetailPayload {
  command: CommandDetail;
  recentCommands: RecentCommand[];
  auditTrail: AuditRow[];
}

type EmergencyDetailResponse = { success?: boolean; data: EmergencyDetailPayload };

const STATE_COLOR: Record<string, string> = {
  NORMAL: "bg-action-success/10 text-action-success",
  ELEVATED: "bg-action-warning/10 text-action-warning",
  CRITICAL: "bg-action-warning/20 text-action-warning",
  EMERGENCY: "bg-action-danger/10 text-action-danger",
  LOCKDOWN: "bg-action-danger/20 text-action-danger",
};

function KVRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-border-1 last:border-0">
      <dt className="text-xs text-text-muted shrink-0">{label}</dt>
      <dd className="text-xs text-text-primary text-right min-w-0 break-words">{children}</dd>
    </div>
  );
}

function stateChip(state: string | null | undefined) {
  if (!state) return null;
  const cls = STATE_COLOR[state] ?? "bg-bg-elevated text-text-muted";
  return (
    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase ${cls}`}>
      {state}
    </span>
  );
}

/**
 * /principal/emergency/[id] — dedicated page for one emergency command.
 * No drawers: full command record, history, and audit trail on this page.
 */
export default function EmergencyCommandDetailPage() {
  const { id } = useParams<{ id: string }>();
  const commandId = id ?? "";

  const { data, loading } = useApiResource<EmergencyDetailResponse>(
    `/api/principal/emergency/${encodeURIComponent(commandId)}`,
    { ttlMs: 30_000, enabled: !!commandId },
  );

  const c = data?.data?.command;

  const scopes = (() => {
    if (!c?.scopes) return [];
    if (Array.isArray(c.scopes)) return c.scopes;
    if (typeof c.scopes === "string") {
      try {
        const parsed = JSON.parse(c.scopes);
        return Array.isArray(parsed) ? parsed : [c.scopes];
      } catch {
        return [c.scopes];
      }
    }
    return [String(c.scopes)];
  })();

  return (
    <div className="space-y-4">
      <PageHeader
        title={c ? "Emergency Command Record" : "Emergency Command"}
        subtitle={c ? `State ${c.state} · ${c.review_status}` : "Loading…"}
      />

      <div className="flex items-center justify-between gap-3">
        <Link
          href="/principal/emergency"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="size-3.5" />
          Back to Emergency Command Plane
        </Link>
        {c && stateChip(c.state)}
      </div>

      <ContextSituationBar
        roleLabel="Principal"
        purpose="One emergency command, fully documented"
        why="A self-contained emergency command record supports post-incident review and institutional memory."
        contextLabel="Emergency Command Record"
        statusSummary={
          c ? `${c.state} · ${c.review_status} · issued by ${c.actor_role}` : "Loading…"
        }
        severity="critical"
        primaryAction={{ label: "Lockdown Console", href: "/admin/lockdown" }}
        secondaryAction={{ label: "Security Incidents", href: "/principal/operations/incidents" }}
      />

      {loading && !c ? (
        <Loading />
      ) : !c ? (
        <EmptyState
          title="Command not found"
          description="This emergency command record does not exist or is not visible to your role."
        />
      ) : (
        <div className="space-y-4">
          {/* Command record */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Siren className="size-4 text-action-primary" />
              Command
            </h2>
            <dl>
              <KVRow label="State">
                <span className="font-mono font-semibold">{c.state}</span>
              </KVRow>
              <KVRow label="Review status">{c.review_status}</KVRow>
              {c.reason && <KVRow label="Reason / context">{c.reason}</KVRow>}
              <KVRow label="Scopes">
                {scopes.length > 0 ? scopes.join(", ") : "All campus"}
              </KVRow>
              <KVRow label="Issued at">
                <Clock className="mr-1 inline size-3 text-text-muted" />
                {formatDateTime(c.created_at)}
              </KVRow>
              {c.updated_at && <KVRow label="Updated at">{formatDateTime(c.updated_at)}</KVRow>}
              <KVRow label="Record ID">
                <span className="font-mono text-[11px]">{c.id}</span>
              </KVRow>
            </dl>
          </section>

          {/* Actor */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <User className="size-4 text-action-primary" />
              Issued By
            </h2>
            <dl>
              <KVRow label="Actor role">
                <span className="capitalize">{c.actor_role.replace(/_/g, " ")}</span>
              </KVRow>
            </dl>
          </section>

          {/* Audit trail */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <ShieldCheck className="size-4 text-action-primary" />
              Emergency / Lockdown Audit Trail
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
              <p className="text-xs text-text-muted">No audit entries recorded for emergency / lockdown.</p>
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

          {/* Recent commands */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <List className="size-4 text-action-primary" />
              Recent Emergency Commands
            </h2>
            {data?.data?.recentCommands && data.data.recentCommands.length > 0 ? (
              <ul className="space-y-1.5">
                {data.data.recentCommands.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/principal/emergency/${r.id}`}
                      className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-xs transition-colors ${
                        r.id === c.id ? "bg-bg-surface ring-1 ring-action-primary/30" : "bg-bg-elevated hover:bg-bg-surface"
                      }`}
                    >
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-mono font-semibold">{r.state}</span>
                        <span className="ml-2 text-text-muted">{r.review_status}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-text-muted tabular-nums">
                        {formatDateTime(r.created_at)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-text-muted">No other emergency commands on record.</p>
            )}
          </section>

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/lockdown"
              className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3 py-1.5 text-xs font-semibold text-text-inverted hover:opacity-90"
            >
              <Siren className="size-3.5" /> Lockdown Console
            </Link>
            <Link
              href="/principal/attention"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
            >
              <ShieldCheck className="size-3.5" /> Attention Queue
            </Link>
          </div>
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/principal/emergency", label: "Emergency Command" },
          { href: "/principal/operations/incidents", label: "Security Incidents" },
          { href: "/principal/operations/gates", label: "Campus Gates" },
          { href: "/principal", label: "Command Center" },
        ]}
      />
    </div>
  );
}
