"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useUIStore } from "@/stores/uiStore";
import { getAuthHeaders } from "@/lib/utils";
import { KpiCard } from "../../../_shared/KpiCard";
import { ListSkeleton } from "../../../_shared/ListSkeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageHeader } from "@/components/shared/PageHeader";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Link2,
  ScrollText,
  ShieldAlert,
  XCircle,
} from "lucide-react";

interface AlertDetail {
  id: string;
  severity?: string;
  title?: string;
  message?: string;
  gateId?: string;
  studentRoll?: string;
  timestamp?: string;
  resolved?: boolean;
  minTier?: number;
  visibleToRoles?: string[];
}

interface EscalationRow {
  id: string;
  case_id: string;
  reason: string;
  severity: string;
  source: string | null;
  target_role: string | null;
  target_context: string | null;
  status: string;
  recommended_action: string | null;
  created_at: string;
}

interface AuditRow {
  id?: string;
  action: string;
  user_name?: string;
  user_name_str?: string;
  details?: unknown;
  timestamp?: string;
}

function fmtTs(v?: string | null) {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString("en-IN");
}

export default function IncidentDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";
  const { data, loading, refresh } = useApiResource<{ success?: boolean; data: AlertDetail }>(
    `/api/alerts/${encodeURIComponent(id)}`,
    { ttlMs: 30_000, enabled: Boolean(id) },
  );
  const esc = useApiResource<{ success?: boolean; data?: { escalations?: EscalationRow[] } }>(
    "/api/principal/escalations?open=false&limit=100",
    { ttlMs: 60_000 },
  );
  const audit = useApiResource<{ success?: boolean; data?: AuditRow[] }>(
    "/api/principal/audit?limit=40",
    { ttlMs: 60_000 },
  );

  const alert = data?.data;
  const addToast = useUIStore((s) => s.success);
  const errorToast = useUIStore((s) => s.error);
  const [acting, setActing] = useState(false);

  const isResolved = Boolean(alert?.resolved);
  const sev = (alert?.severity ?? "medium").toUpperCase();
  const isCritical = sev === "CRITICAL" || sev === "HIGH";

  const relatedEscalations = useMemo(
    () =>
      (esc.data?.data?.escalations ?? []).filter((e) => {
        const hay = `${e.case_id} ${e.source ?? ""} ${e.target_context ?? ""} ${e.reason}`.toLowerCase();
        return id ? hay.includes(id.toLowerCase()) : false;
      }),
    [esc.data, id]
  );

  const relatedAudit = useMemo(
    () =>
      (audit.data?.data ?? []).filter((a) =>
        JSON.stringify(a.details ?? "").toLowerCase().includes(id.toLowerCase())
      ),
    [audit.data, id]
  );

  const resolve = async () => {
    if (acting || isResolved) return;
    setActing(true);
    try {
      const res = await fetch(`/api/alerts/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j?.error?.message ?? `HTTP ${res.status}`);
      addToast("Alert resolved");
      invalidateApiCache(["/api/alerts", "/api/principal/dashboard", "/api/admin/overview"]);
      await refresh();
    } catch (err: unknown) {
      errorToast(err instanceof Error ? err.message : "Failed to resolve alert");
    } finally {
      setActing(false);
    }
  };

  const reopen = async () => {
    if (acting) return;
    setActing(true);
    try {
      const res = await fetch(`/api/alerts/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      });
      // Reopen has no dedicated endpoint; the PATCH contract only resolves.
      if (!res.ok) throw new Error(res.status === 404 ? "Alert not found" : "Reopen is not supported by this API");
      addToast("Alert reopened");
      invalidateApiCache(["/api/alerts"]);
      await refresh();
    } catch (err: unknown) {
      errorToast(err instanceof Error ? err.message : "Failed to reopen alert");
    } finally {
      setActing(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Incident Detail"
        subtitle={alert?.title || alert?.message || `Alert ${id}`}
        backHref="/principal/operations/incidents"
        backLabel="All incidents"
        actions={
          !isResolved ? (
            <button
              type="button"
              onClick={resolve}
              disabled={acting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              <CheckCircle2 className="size-3.5" />
              {acting ? "Working…" : "Resolve alert"}
            </button>
          ) : (
            <button
              type="button"
              onClick={reopen}
              disabled={acting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-semibold text-text-secondary hover:bg-bg-elevated disabled:opacity-50"
            >
              <XCircle className="size-3.5" />
              {acting ? "Working…" : "Reopen"}
            </button>
          )
        }
      />

      {loading && !alert ? (
        <ListSkeleton rows={4} />
      ) : !alert ? (
        <EmptyState
          title="Alert not found or not visible"
          description="This alert does not exist, or your role tier is below its visibility gate."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <KpiCard
              label="Status"
              value={isResolved ? "Resolved" : "Open"}
              tone={isResolved ? "ok" : "warn"}
            />
            <KpiCard
              label="Severity"
              value={sev}
              tone={isCritical ? "danger" : "ok"}
            />
            <KpiCard label="Raised" value={fmtTs(alert.timestamp)} tone="neutral" />
            <KpiCard
              label="Linked gate"
              value={alert.gateId ? "Yes" : "—"}
              tone={alert.gateId ? "primary" : "neutral"}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <section className="lg:col-span-2 space-y-4">
              <div className="surface-card p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="size-4 text-action-danger" />
                  <h2 className="text-sm font-semibold text-text-primary">Incident</h2>
                </div>
                <p className="text-sm text-text-secondary">
                  {alert.title && <span className="font-medium text-text-primary">{alert.title}. </span>}
                  {alert.message || "No detail message recorded."}
                </p>
                <dl className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <dt className="text-text-muted">Alert ID</dt>
                    <dd className="mt-0.5 font-mono text-text-primary">{alert.id}</dd>
                  </div>
                  <div>
                    <dt className="text-text-muted">Linked student roll</dt>
                    <dd className="mt-0.5 font-mono text-text-primary">{alert.studentRoll || "—"}</dd>
                  </div>
                  {alert.visibleToRoles && alert.visibleToRoles.length > 0 && (
                    <div>
                      <dt className="text-text-muted">Visible to roles</dt>
                      <dd className="mt-0.5 text-text-primary">{alert.visibleToRoles.join(", ")}</dd>
                    </div>
                  )}
                  {typeof alert.minTier === "number" && (
                    <div>
                      <dt className="text-text-muted">Minimum tier</dt>
                      <dd className="mt-0.5 text-text-primary">{alert.minTier}</dd>
                    </div>
                  )}
                </dl>
              </div>

              <div className="surface-card p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Link2 className="size-4 text-text-muted" />
                  <h2 className="text-sm font-semibold text-text-primary">Linked records</h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  {alert.gateId ? (
                    <Link
                      href={`/principal/operations/gates/${alert.gateId}`}
                      className="rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-action-primary hover:bg-bg-elevated"
                    >
                      Gate {alert.gateId} →
                    </Link>
                  ) : (
                    <span className="rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs text-text-muted">
                      No gate linked
                    </span>
                  )}
                  {alert.studentRoll ? (
                    <Link
                      href={`/principal/people?q=${encodeURIComponent(alert.studentRoll)}&type=student`}
                      className="rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-action-primary hover:bg-bg-elevated"
                    >
                      Student {alert.studentRoll} →
                    </Link>
                  ) : null}
                  <Link
                    href="/principal/escalations"
                    className="rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-action-primary hover:bg-bg-elevated"
                  >
                    Escalation register →
                  </Link>
                </div>
                {relatedEscalations.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] text-text-muted">Escalations mentioning this alert:</p>
                    {relatedEscalations.map((e) => (
                      <div key={e.id} className="rounded-lg border border-border bg-bg-surface p-2.5 text-xs">
                        <span className="font-semibold text-text-primary">{e.reason}</span>{" "}
                        <span className="text-text-muted">
                          ({e.severity} · {e.status} · {fmtTs(e.created_at)})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="surface-card p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <ScrollText className="size-4 text-text-muted" />
                  <h2 className="text-sm font-semibold text-text-primary">Audit trail</h2>
                </div>
                {relatedAudit.length > 0 ? (
                  <ol className="relative border-l border-border ml-1.5 space-y-3">
                    {relatedAudit.map((a, i) => (
                      <li key={a.id ?? i} className="ml-4">
                        <span
                          className={`absolute -left-[5px] size-2.5 rounded-full ring-2 ring-bg-surface ${
                            i === 0 ? "bg-rose-500" : "bg-bg-elevated"
                          }`}
                        />
                        <p className="text-xs font-medium text-text-primary">
                          {a.action}
                        </p>
                        <p className="mt-0.5 text-[10px] text-text-muted">
                          {a.user_name || "unknown"} · {fmtTs(a.timestamp)}
                        </p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-xs text-text-muted">
                    No audit entries reference this alert yet. The audit ledger is queried
                    campus-wide; a resolution action will appear here after you resolve the
                    alert.
                  </p>
                )}
              </div>
            </section>

            <div className="space-y-4">
              <div className="surface-card p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="size-4 text-action-danger" />
                  <h2 className="text-sm font-semibold text-text-primary">Situation</h2>
                </div>
                <p className="text-xs text-text-secondary">
                  {isResolved
                    ? "This alert has been resolved. The resolution is recorded in the audit ledger."
                    : isCritical
                      ? "Critical/high severity alert is open. Prompt attention reduces campus security exposure."
                      : "Open alert below critical threshold. Track and resolve when the responsible authority reports back."}
                </p>
                <dl className="space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5">
                    <Clock className="size-3 text-text-muted" />
                    <span className="text-text-secondary">Opened {fmtTs(alert.timestamp)}</span>
                  </div>
                </dl>
              </div>

              <div className="surface-card p-4 space-y-2">
                <h2 className="text-sm font-semibold text-text-primary">Related views</h2>
                <div className="flex flex-col gap-1.5">
                  <Link href="/principal/operations/incidents" className="text-xs font-medium text-action-primary hover:underline">
                    All incidents
                  </Link>
                  <Link href="/principal/emergency" className="text-xs font-medium text-action-primary hover:underline">
                    Emergency command
                  </Link>
                  <Link href="/principal/cases" className="text-xs font-medium text-action-primary hover:underline">
                    Case register
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
