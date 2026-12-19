"use client";

import { Suspense, useCallback, useMemo, useState } from "react";
import { AlertTriangle, Clock, Inbox, Loader2, ShieldAlert } from "lucide-react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OPERATOR_TABLE_WRAPPER,
  OPERATOR_TD_CLASS,
  OPERATOR_TH_CLASS,
  OperatorAlert,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { useAuthStore } from "@/stores/authStore";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { EntityInspector } from "@/components/shared/EntityInspector";
import {
  exceptionInspection,
  passTicketInspection,
  useRoleInspectorHost,
  type ExceptionTag,
} from "@/components/shared/roleInspectors";

/* ── response shapes ── */

interface TransactionRow {
  id: string;
  roll: string | null;
  name: string | null;
  person_type: string | null;
  direction: string;
  reason: string | null;
  location_id: string | null;
  location_name: string | null;
  timestamp: string;
  scan_type: boolean | null;
  is_correction: boolean | null;
  created_at: string | null;
}

interface TransactionsResponse {
  success: boolean;
  data: {
    transactions: TransactionRow[];
    counts: { total: number; entries: number; exits: number; manual: number; flagged: number };
    gateScoped: boolean;
    gateId: string | null;
  };
}

interface PermissionsResponse {
  success: boolean;
  data: Array<{
    id: string;
    ticket_number?: string;
    workflow_type?: string;
    status?: string;
    created_at?: string;
    student?: { name?: string; unique_id?: string } | null;
  }>;
  total?: number;
}

type Filter = "ALL" | "FLAGGED" | "DENIED" | "MANUAL";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "ALL", label: "All exceptions" },
  { id: "FLAGGED", label: "Flagged" },
  { id: "DENIED", label: "Denied" },
  { id: "MANUAL", label: "Manual" },
];

function safeText(v: string | number | null | undefined, fallback = "—"): string {
  const s = String(v ?? "").trim();
  if (!s || s === "undefined" || s === "NaN" || s.toLowerCase() === "null") return fallback;
  return s;
}

function tagTone(tag: ExceptionTag): string {
  switch (tag) {
    case "Denied":
      return "border-action-danger/25 bg-action-danger/10 text-action-danger";
    case "Flagged":
    case "Correction":
      return "border-action-warning/25 bg-action-warning/10 text-action-warning";
    case "Manual":
      return "border-action-info/25 bg-action-info/10 text-action-info";
    default:
      return "border-border bg-bg-elevated text-text-muted";
  }
}

function ExceptionsInner() {
  const user = useAuthStore((s) => s.user);
  const { inspection, inspect, closeInspection, role } = useRoleInspectorHost();
  const [filter, setFilter] = useState<Filter>("ALL");

  const {
    data: transactions,
    loading: txLoading,
    error: txError,
    refresh: refreshTransactions,
  } = useApiResource<TransactionsResponse>("/api/operator/transactions", {
    ttlMs: 30_000,
  });

  // Rejected permissions that touched the main-gate stage today — the
  // operator's denied-entries source.
  const {
    data: deniedPerms,
    loading: permLoading,
    error: permError,
    refresh: refreshPerms,
  } = useApiResource<PermissionsResponse>(
    "/api/permissions?workflow_type=hostel&status=REJECTED",
    { ttlMs: 60_000 }
  );

  const refreshAll = useCallback(async () => {
    clearCache();
    await Promise.all([refreshTransactions(), refreshPerms()]);
  }, [refreshTransactions, refreshPerms]);

  usePolling(refreshAll, { intervalMs: 30_000, enabled: !!user });

  const rows = transactions?.data?.transactions ?? [];
  const busy = txLoading && !transactions;

  const isFlagged = (r: TransactionRow) =>
    Boolean(r.is_correction) ||
    (r.reason !== null &&
      r.reason !== undefined &&
      /denied|rejected|blocked|violation|exception|correction|hold/i.test(String(r.reason)));

  const isDenied = (r: TransactionRow) =>
    r.reason !== null &&
    r.reason !== undefined &&
    /denied|rejected|blocked/i.test(String(r.reason));

  const isManual = (r: TransactionRow) => r.scan_type === true;

  const filtered = useMemo(() => {
    switch (filter) {
      case "FLAGGED":
        return rows.filter(isFlagged);
      case "DENIED":
        return rows.filter(isDenied);
      case "MANUAL":
        return rows.filter(isManual);
      default:
        return rows.filter((r) => isFlagged(r) || isDenied(r) || isManual(r));
    }
  }, [rows, filter]);

  const deniedPermissionRows = useMemo(() => {
    const cutoff = new Date().setHours(0, 0, 0, 0);
    return (deniedPerms?.data ?? []).filter((p) => {
      const created = p.created_at ? new Date(p.created_at).getTime() : 0;
      return created >= cutoff;
    });
  }, [deniedPerms]);

  const fmtTime = (iso: string | null | undefined) =>
    iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—";

  const tagsForRow = (r: TransactionRow): ExceptionTag[] => {
    const tags: ExceptionTag[] = [];
    if (isDenied(r)) tags.push("Denied");
    if (isFlagged(r)) tags.push("Flagged");
    if (isManual(r)) tags.push("Manual");
    if (Boolean(r.is_correction)) tags.push("Correction");
    return tags;
  };

  const openException = (r: TransactionRow) => {
    inspect(exceptionInspection(r, tagsForRow(r), role));
  };

  const openRejectedPass = (p: PermissionsResponse["data"][number]) => {
    inspect(
      passTicketInspection({
        id: p.id,
        ticket_number: p.ticket_number,
        workflow_type: p.workflow_type,
        status: p.status ?? "REJECTED",
        current_stage: "main_gate",
        student: p.student
          ? {
              name: p.student.name,
              unique_id: p.student.unique_id,
            }
          : null,
      })
    );
  };

  const errors = [txError, permError].filter(Boolean).join(" · ");

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Exceptions"
        subtitle="Denied scans, invalid passes, and manual overrides from today"
        breadcrumb={[{ label: "Operator", href: "/operator" }]}
        onRefresh={() => void refreshAll()}
        refreshing={txLoading || permLoading}
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Review denied scans, invalid pass alerts, curfew overrides, and gate transit discrepancies"
        contextLabel="Exceptions Register"
        statusSummary="Investigate gate scan rejections, expired pass attempts, and perimeter security anomalies."
        why="Reviewing failed or blocked scan attempts prevents repeat gate bottlenecks and flags unauthorized perimeter movements."
        severity="warn"
        primaryAction={{ label: "Manual Entry", href: "/operator/manual-entry" }}
        secondaryAction={{ label: "Transit Log", href: "/operator/transactions" }}
      />

      {errors && (
        <OperatorAlert
          tone="warning"
          action={
            <button
              type="button"
              onClick={() => void refreshAll()}
              className={operatorButtonClass("secondary", "sm")}
            >
              Retry
            </button>
          }
        >
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            {errors}
          </span>
        </OperatorAlert>
      )}

      <OperatorCard
        title="Today&apos;s exceptions"
        description="Tap a row to inspect the full scan record"
        flush
      >
        {/* Filter controls */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3 sm:px-5">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f.id)}
                className={operatorButtonClass(active ? "primary" : "secondary", "sm")}
              >
                {f.label}
              </button>
            );
          })}
          <span className="ml-auto shrink-0 text-xs text-text-muted">
            {busy ? "Loading…" : `${filtered.length} shown`}
          </span>
        </div>

        {busy ? (
          <div
            className="flex items-center gap-2 px-4 py-6 text-sm text-text-muted"
            role="status"
          >
            <Loader2 className="size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Loading exceptions…
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <Inbox className="mx-auto mb-2 size-5 text-text-muted" aria-hidden="true" />
            <p className="text-sm text-text-muted">
              No exceptions {filter === "ALL" ? "" : filter.toLowerCase()} recorded in the selected
              filter today.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile: stacked rows */}
            <ul className="divide-y divide-border sm:hidden">
              {filtered.map((r) => {
                const tags = tagsForRow(r);
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => openException(r)}
                      className="block w-full min-w-0 space-y-1.5 px-4 py-3 text-left transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring"
                    >
                      <div className="flex min-w-0 items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-text-primary">
                            {r.name || "—"}
                            {r.roll && (
                              <span className="ml-1.5 font-mono text-xs text-text-muted">
                                {r.roll}
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 text-xs text-text-muted">
                            {fmtTime(r.timestamp)} · {safeText(r.location_name ?? r.location_id)}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-wrap justify-end gap-1">
                          {tags.map((t) => (
                            <span
                              key={t}
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tagTone(t)}`}
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                      {r.reason && (
                        <p className="break-words text-xs text-text-muted">Reason: {r.reason}</p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>

            {/* Desktop: table */}
            <div className={`hidden sm:block ${OPERATOR_TABLE_WRAPPER} rounded-none border-0 border-t`}>
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className={OPERATOR_TH_CLASS}>Time</th>
                    <th className={OPERATOR_TH_CLASS}>Person</th>
                    <th className={OPERATOR_TH_CLASS}>Tag</th>
                    <th className={OPERATOR_TH_CLASS}>Reason</th>
                    <th className={OPERATOR_TH_CLASS}>Gate</th>
                    <th className={OPERATOR_TH_CLASS}>
                      <span className="sr-only">Inspect</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((r) => {
                    const tags = tagsForRow(r);
                    return (
                      <tr
                        key={r.id}
                        className="cursor-pointer transition-colors hover:bg-bg-elevated"
                        onClick={() => openException(r)}
                      >
                        <td className={`${OPERATOR_TD_CLASS} whitespace-nowrap text-xs text-text-muted`}>
                          {fmtTime(r.timestamp)}
                        </td>
                        <td className={OPERATOR_TD_CLASS}>
                          <span className="font-semibold">{r.name || "—"}</span>
                          {r.roll && (
                            <span className="ml-1.5 font-mono text-xs text-text-muted">{r.roll}</span>
                          )}
                        </td>
                        <td className={OPERATOR_TD_CLASS}>
                          <div className="flex flex-wrap gap-1">
                            {tags.length ? (
                              tags.map((t) => (
                                <span
                                  key={t}
                                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tagTone(t)}`}
                                >
                                  {t}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-text-muted">—</span>
                            )}
                          </div>
                        </td>
                        <td className={`${OPERATOR_TD_CLASS} max-w-[220px] truncate text-xs text-text-muted`}>
                          {r.reason || "—"}
                        </td>
                        <td className={`${OPERATOR_TD_CLASS} whitespace-nowrap text-xs text-text-muted`}>
                          {safeText(r.location_name ?? r.location_id)}
                        </td>
                        <td className={`${OPERATOR_TD_CLASS} text-right`}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openException(r);
                            }}
                            className={operatorButtonClass("secondary", "sm")}
                            aria-label={`Inspect exception for ${r.name || "unknown person"}`}
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </OperatorCard>

      {/* Denied hostel passes (workflow) */}
      <OperatorCard
        title="Rejected passes today"
        description="Hostel passes rejected at the main-gate stage today"
        icon={ShieldAlert}
        flush
      >
        {permLoading && !deniedPerms ? (
          <div className="flex items-center gap-2 px-4 py-6 text-sm text-text-muted" role="status">
            <Loader2 className="size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Loading rejected passes…
          </div>
        ) : deniedPermissionRows.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <Clock className="mx-auto mb-2 size-5 text-text-muted" aria-hidden="true" />
            <p className="text-xs text-text-muted">
              No hostel passes were rejected at the main-gate stage today.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {deniedPermissionRows.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => openRejectedPass(p)}
                  className="flex min-h-14 w-full min-w-0 flex-wrap items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-text-primary">
                      {p.student?.name || "Unknown applicant"}
                      {p.student?.unique_id && (
                        <span className="ml-1.5 font-mono text-xs text-text-muted">
                          {p.student.unique_id}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block font-mono text-xs text-text-muted">
                      {p.ticket_number || p.id}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full border border-action-danger/25 bg-action-danger/10 px-2 py-0.5 text-[11px] font-semibold text-action-danger">
                    REJECTED
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </OperatorCard>

      <EntityInspector inspection={inspection} onClose={closeInspection} />
      <DrillDownNav links={[{ href: "/operator", label: "Home" }]} />
    </div>
  );
}

export default function OperatorExceptionsPage() {
  return (
    <Suspense fallback={<OperatorPageLoading />}>
      <ExceptionsInner />
    </Suspense>
  );
}
