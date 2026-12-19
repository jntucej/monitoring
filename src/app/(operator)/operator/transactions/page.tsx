"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Inbox,
  ListOrdered,
  Loader2,
  SlidersHorizontal,
} from "lucide-react";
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
import { scanInspection } from "@/components/shared/inspectionModels";
import { WhatHappenedReceipt } from "@/components/shared/WhatHappenedReceipt";
import { getAuthHeaders } from "@/lib/utils";

/* ── response shapes (mirror src/app/api/operator/transactions/route.ts) ── */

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
  scan_type: string | null;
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

type DirectionFilter = "ALL" | "IN" | "OUT";

const FILTERS: { id: DirectionFilter; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "IN", label: "Entries" },
  { id: "OUT", label: "Exits" },
];

const INPUT_CLASS =
  "min-h-11 w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring";

function OperatorTransactionsInner() {
  // Stable selector: without `.select((s) => s.user?.id)` the hook returns
  // a fresh object reference on every poll (the auth store's user field
  // is not referentially stable here), which re-triggers useApiResource's
  // effect → new refresh callback → effect re-runs → setState in the
  // effect → re-render → loop (Minified React issue-310).
  const enabled = useAuthStore((s) => !!s.user);

  const { data, loading, error, refresh } = useApiResource<TransactionsResponse>(
    "/api/operator/transactions",
    {
      ttlMs: 30_000,
      enabled,
    }
  );

  const refreshAll = useCallback(async () => {
    clearCache();
    await refresh();
  }, [refresh]);

  usePolling(refreshAll, { intervalMs: 30_000, enabled });

  const [filter, setFilter] = useState<DirectionFilter>("ALL");
  const [activeTxn, setActiveTxn] = useState<TransactionRow | null>(null);
  const [reclassCategory, setReclassCategory] = useState("DAY_OUT");
  const [reclassReason, setReclassReason] = useState("");
  const [reclassBusy, setReclassBusy] = useState(false);
  const [reclassError, setReclassError] = useState<string | null>(null);
  const [reclassReceipt, setReclassReceipt] = useState<string | null>(null);

  const handleReclassify = async () => {
    if (!activeTxn) return;
    if (!reclassReason.trim()) {
      setReclassError("Reason is required to reclassify a scan.");
      return;
    }
    setReclassBusy(true);
    setReclassError(null);
    try {
      const res = await fetch(`/api/operator/scans/${encodeURIComponent(activeTxn.id)}/category`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ category: reclassCategory, reason: reclassReason.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) {
        throw new Error(json?.error?.message || json?.error || `HTTP ${res.status}`);
      }
      setReclassReceipt(
        `Scan ${activeTxn.roll || activeTxn.id} reclassified to ${reclassCategory} (${reclassReason.trim()}).`
      );
      setReclassReason("");
      setActiveTxn(null);
      await refreshAll();
    } catch (err) {
      setReclassError(err instanceof Error ? err.message : "Failed to reclassify scan");
    } finally {
      setReclassBusy(false);
    }
  };
  const busy = loading && !data;
  const rows = data?.data?.transactions ?? [];
  const counts = data?.data?.counts;

  // Indefinite-spinner guard: after ~8s with no data, the loading state stops
  // being a silent "Loading…" and surfaces "taking longer than usual" + Retry.
  // This is the panel's #1 operator-console finding ("indefinite loading, no
  // progress/timeout indicator"). Resets as soon as data (or an error) lands.
  const [slowLoading, setSlowLoading] = useState(false);
  useEffect(() => {
    if (!busy) {
      setSlowLoading(false);
      return;
    }
    const t = setTimeout(() => setSlowLoading(true), 8000);
    return () => clearTimeout(t);
  }, [busy]);

  const filtered = useMemo(() => {
    if (filter === "ALL") return rows;
    return rows.filter((r) => r.direction === filter);
  }, [rows, filter]);

  const fmtTime = (iso: string | null | undefined) =>
    iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—";

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Transactions"
        subtitle="Chronological entry and exit records for your gate shift"
        breadcrumb={[{ label: "Operator", href: "/operator" }]}
        onRefresh={() => void refreshAll()}
        refreshing={loading}
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Review chronological transit history, direction stamps, and operator-verified logs"
        contextLabel="Transit Transactions"
        statusSummary="Audit chronological entry and exit scans processed during the current operational shift."
        why="Transactions provide verifiable chronological audit records to resolve disputed entry/exit times and verify student movement compliance."
        primaryAction={{ label: "Gate Desk", href: "/operator" }}
        secondaryAction={{ label: "Pass Verification", href: "/operator/pass-verification" }}
      />

      {error && (
        <OperatorAlert
          tone="warning"
          action={
            <button
              type="button"
              onClick={() => void refresh()}
              className={operatorButtonClass("secondary", "sm")}
            >
              Retry
            </button>
          }
        >
          Transactions unavailable: {error}
        </OperatorAlert>
      )}

      <OperatorCard
        title="Today's gate transactions"
        description={
          <>
            {data?.data?.gateScoped
              ? "Scoped to your assigned gate · Asia/Kolkata day"
              : "All active gates · Asia/Kolkata day"}
            {" · "}
            {counts ? `${counts.total} records` : "loading"}
          </>
        }
        icon={ListOrdered}
        flush
      >
        {/* Counts strip */}
        <div className="grid grid-cols-2 gap-px border-b border-border bg-border sm:grid-cols-4">
          {[
            { label: "Total", value: counts?.total ?? 0, tone: "text-text-primary" },
            { label: "Entries", value: counts?.entries ?? 0, tone: "text-action-success" },
            { label: "Exits", value: counts?.exits ?? 0, tone: "text-action-danger" },
            { label: "Manual", value: counts?.manual ?? 0, tone: "text-action-warning" },
          ].map((s) => (
            <div key={s.label} className="min-w-0 bg-bg-surface px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                {s.label}
              </p>
              <p className={`mt-0.5 text-xl font-bold tabular-nums ${s.tone}`}>
                {busy ? "—" : s.value}
              </p>
            </div>
          ))}
        </div>

        {/* Direction filter */}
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
            {busy ? "…" : `${filtered.length} shown`}
          </span>
        </div>

        {busy ? (
          <div
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-text-muted"
            role="status"
            aria-busy="true"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Loader2
                className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
              {slowLoading
                ? "Still loading — this is taking longer than usual."
                : "Loading today’s movements…"}
            </span>
            {slowLoading && (
              <button
                type="button"
                onClick={() => void refreshAll()}
                className={operatorButtonClass("secondary", "sm")}
              >
                <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                Retry
              </button>
            )}
          </div>
        ) : filtered.length === 0 ? (
          <div className="space-y-3 px-4 py-8 text-center">
            <Inbox className="mx-auto size-5 text-text-muted" aria-hidden="true" />
            {counts && counts.total > 0 ? (
              <>
                <p className="text-sm text-text-muted">
                  No {filter === "ALL" ? "" : filter === "IN" ? "entry" : "exit"} transactions in
                  this view.
                </p>
                <button
                  type="button"
                  onClick={() => setFilter("ALL")}
                  className="text-xs font-semibold text-action-primary underline underline-offset-2"
                >
                  Show all {counts.total} today
                </button>
              </>
            ) : (
              <>
                <p className="text-sm text-text-muted">No transactions recorded yet today.</p>
                <p className="text-xs text-text-muted">
                  New scans from your gate desk will appear here as they happen.{" "}
                  <Link
                    href="/operator/exceptions"
                    className="font-semibold text-action-primary underline underline-offset-2"
                  >
                    Flag or review exceptions
                  </Link>{" "}
                  in the meantime.
                </p>
              </>
            )}
          </div>
        ) : (
          <>
            {/* Mobile: stacked cards — no horizontal scroll */}
            <ul className="divide-y divide-border sm:hidden">
              {filtered.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => setActiveTxn(r)}
                    className="block w-full min-w-0 space-y-1.5 px-4 py-3 text-left transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring"
                  >
                    <div className="flex min-w-0 items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-text-primary">
                          {r.name || "—"}
                          {r.roll && (
                            <span className="ml-1.5 font-mono text-xs font-normal text-text-muted">
                              {r.roll}
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-text-muted">
                          {fmtTime(r.timestamp)} · {r.location_name || r.location_id || "—"}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {r.direction === "IN" ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-action-success">
                            <ArrowDownLeft className="size-3.5" aria-hidden="true" /> In
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-action-danger">
                            <ArrowUpRight className="size-3.5" aria-hidden="true" /> Out
                          </span>
                        )}
                        {r.scan_type ? (
                          <span className="rounded-full border border-action-warning/25 bg-action-warning/10 px-2 py-0.5 text-[11px] font-semibold text-action-warning">
                            Manual
                          </span>
                        ) : r.is_correction ? (
                          <span className="rounded-full border border-action-danger/25 bg-action-danger/10 px-2 py-0.5 text-[11px] font-semibold text-action-danger">
                            Correction
                          </span>
                        ) : null}
                      </div>
                    </div>
                    {r.reason && <p className="text-xs text-text-muted">Reason: {r.reason}</p>}
                  </button>
                </li>
              ))}
            </ul>

            {/* Desktop: table */}
            <div className={`hidden sm:block ${OPERATOR_TABLE_WRAPPER} rounded-none border-0 border-t`}>
              <table className="w-full min-w-[700px] text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className={OPERATOR_TH_CLASS}>Time</th>
                    <th className={OPERATOR_TH_CLASS}>Person</th>
                    <th className={OPERATOR_TH_CLASS}>Direction</th>
                    <th className={OPERATOR_TH_CLASS}>Reason</th>
                    <th className={OPERATOR_TH_CLASS}>Gate</th>
                    <th className={OPERATOR_TH_CLASS}>Type</th>
                    <th className={OPERATOR_TH_CLASS}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((r) => (
                    <tr
                      key={r.id}
                      className="cursor-pointer transition-colors hover:bg-bg-elevated"
                      onClick={() => setActiveTxn(r)}
                    >
                      <td className={`${OPERATOR_TD_CLASS} whitespace-nowrap text-xs text-text-muted`}>
                        {fmtTime(r.timestamp)}
                      </td>
                      <td className={OPERATOR_TD_CLASS}>
                        <span className="font-semibold">{r.name || "—"}</span>
                        {r.roll && (
                          <span className="ml-1.5 font-mono text-xs text-text-muted">{r.roll}</span>
                        )}
                        {r.person_type && (
                          <span className="ml-1.5 rounded border border-border bg-bg-elevated px-1.5 py-0.5 text-[10px] uppercase text-text-muted">
                            {r.person_type}
                          </span>
                        )}
                      </td>
                      <td className={`${OPERATOR_TD_CLASS} whitespace-nowrap`}>
                        {r.direction === "IN" ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-action-success">
                            <ArrowDownLeft className="size-3.5" aria-hidden="true" /> Entry
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-action-danger">
                            <ArrowUpRight className="size-3.5" aria-hidden="true" /> Exit
                          </span>
                        )}
                      </td>
                      <td className={`${OPERATOR_TD_CLASS} max-w-[220px] truncate text-xs text-text-muted`}>
                        {r.reason || "—"}
                      </td>
                      <td className={`${OPERATOR_TD_CLASS} text-xs text-text-muted`}>
                        {r.location_name || r.location_id || "—"}
                      </td>
                      <td className={`${OPERATOR_TD_CLASS} text-xs`}>
                        {r.scan_type ? (
                          <span className="rounded-full border border-action-warning/25 bg-action-warning/10 px-2 py-0.5 font-semibold text-action-warning">
                            Manual
                          </span>
                        ) : r.is_correction ? (
                          <span className="rounded-full border border-action-danger/25 bg-action-danger/10 px-2 py-0.5 font-semibold text-action-danger">
                            Correction
                          </span>
                        ) : (
                          <span className="text-text-muted">Scan</span>
                        )}
                      </td>
                      <td className={`${OPERATOR_TD_CLASS} text-right`}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTxn(r);
                          }}
                          className={operatorButtonClass("secondary", "sm")}
                          aria-label={`Inspect and reclassify scan for ${r.name || r.roll || r.id}`}
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center gap-1.5 border-t border-border px-4 py-2.5 text-xs text-text-muted sm:px-5">
              <Clock className="size-3.5 shrink-0" aria-hidden="true" />
              Auto-refreshes every 30 seconds.
            </div>
          </>
        )}
      </OperatorCard>

      <EntityInspector
        inspection={activeTxn ? scanInspection(activeTxn) : null}
        onClose={() => setActiveTxn(null)}
      />

      {reclassReceipt ? (
        <WhatHappenedReceipt summary={reclassReceipt} onDismiss={() => setReclassReceipt(null)} />
      ) : null}

      {activeTxn ? (
        <OperatorCard
          title={`Quick reclassify scan: ${activeTxn.name || activeTxn.roll || activeTxn.id}`}
          description="Reclassification writes an audited correction to the movement log"
          icon={SlidersHorizontal}
          action={
            <button
              type="button"
              onClick={() => {
                setActiveTxn(null);
                setReclassError(null);
              }}
              className={operatorButtonClass("ghost", "sm")}
            >
              Close
            </button>
          }
        >
          <div className="space-y-3">
            {reclassError ? (
              <p role="alert" className="text-xs font-medium text-action-danger">
                {reclassError}
              </p>
            ) : null}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[180px_1fr_auto] sm:items-end">
              <label className="block min-w-0">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Category
                </span>
                <select
                  value={reclassCategory}
                  onChange={(e) => setReclassCategory(e.target.value)}
                  aria-label="Scan category"
                  className={INPUT_CLASS}
                >
                  <option value="REGULAR">REGULAR</option>
                  <option value="DAY_OUT">DAY_OUT</option>
                  <option value="LEAVE">LEAVE</option>
                  <option value="EMERGENCY">EMERGENCY</option>
                  <option value="CORRECTION">CORRECTION</option>
                </select>
              </label>
              <label className="block min-w-0">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Reason
                </span>
                <input
                  type="text"
                  value={reclassReason}
                  onChange={(e) => setReclassReason(e.target.value)}
                  placeholder="Mandatory audit reason…"
                  aria-label="Reclassification reason"
                  className={INPUT_CLASS}
                />
              </label>
              <button
                type="button"
                disabled={reclassBusy}
                onClick={handleReclassify}
                className={operatorButtonClass("primary", "md")}
              >
                {reclassBusy ? "Saving…" : "Reclassify scan"}
              </button>
            </div>
          </div>
        </OperatorCard>
      ) : null}

      <DrillDownNav links={[{ href: "/operator", label: "Home" }]} />
    </div>
  );
}

export default function OperatorTransactionsPage() {
  return (
    <Suspense fallback={<OperatorPageLoading />}>
      <OperatorTransactionsInner />
    </Suspense>
  );
}
