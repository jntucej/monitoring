"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  DoorOpen,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Sliders,
  Zap,
} from "lucide-react";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OPERATOR_TABLE_WRAPPER,
  OPERATOR_TD_CLASS,
  OPERATOR_TH_CLASS,
  OperatorAlert,
  OperatorCard,
  OperatorInlineLoading,
  OperatorStatCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";

interface AdvancedScan {
  id: string;
  studentName?: string;
  rollNumber?: string;
  direction?: string;
  time?: string;
  status?: string;
}

interface AdvancedTool {
  id: string;
  label: string;
  active?: boolean;
}

interface AdvancedResponse {
  success: boolean;
  data: {
    operator?: {
      id?: string;
      name?: string;
      locationName?: string;
      shiftTime?: string;
      status?: string;
    };
    metrics?: {
      scansToday?: number;
      successfulIn?: number;
      successfulOut?: number;
      flaggedExceptions?: number;
      slaAdherence?: string;
    };
    recentScans?: AdvancedScan[];
    quickTools?: AdvancedTool[];
  };
}

export default function AdvancedOperatorDashboard() {
  const { data, refresh, loading, error } = useApiResource<AdvancedResponse>(
    "/api/operator/advanced",
    { ttlMs: 15_000 }
  );
  const [actionLoading, setActionLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [inspectedId, setInspectedId] = useState<string | null>(null);

  const payload = data?.data;
  const op = payload?.operator;
  const metrics = payload?.metrics;
  const scans = useMemo(() => payload?.recentScans ?? [], [payload]);
  const tools = payload?.quickTools ?? [];

  const handleResolve = async (scanId: string) => {
    setActionLoading(true);
    setActionError(null);
    try {
      const res = await fetch("/api/operator/advanced", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resolve_exception",
          scanId,
          reason: "Operator verified physical pass",
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message || json?.error || `HTTP ${res.status}`);
      }
      setToast(`Exception ${scanId} cleared.`);
      await refresh();
      window.setTimeout(() => setToast(null), 3500);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to resolve exception");
    } finally {
      setActionLoading(false);
    }
  };

  const numberOrDash = (value: number | undefined) =>
    typeof value === "number" ? value : "—";

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Operator Advanced Desk"
        subtitle="Shift telemetry, hardware tools, and scan exception review"
        onRefresh={() => void refresh()}
        refreshing={loading}
        actions={
          <button
            type="button"
            onClick={() => void refresh()}
            className={operatorButtonClass("secondary", "md")}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Sync gate
          </button>
        }
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Inspect advanced shift telemetry and resolve flagged gate scans"
        contextLabel="Advanced Console"
        statusTone={error ? "critical" : "info"}
        statusPill={op?.status ?? (loading ? "Loading" : "Not reported")}
        statusSummary={
          op?.locationName || op?.shiftTime
            ? [op.locationName ? `Gate: ${op.locationName}` : null, op.shiftTime ? `Shift: ${op.shiftTime}` : null]
                .filter(Boolean)
                .join(" · ")
            : "This console reports only fields returned by the advanced operator endpoint."
        }
        primaryAction={{ label: "Gate Desk", href: "/operator" }}
        secondaryAction={{ label: "Transactions", href: "/operator/transactions" }}
      />

      <OperatorAlert tone="info">
        Metrics here are shown only as reported by the advanced console endpoint. Unreported
        values are marked “—”.
      </OperatorAlert>

      {error && (
        <OperatorAlert
          tone="danger"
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
          Advanced console unavailable: {error}
        </OperatorAlert>
      )}

      {toast && (
        <OperatorAlert tone="success">
          <CheckCircle2 className="inline size-4" aria-hidden="true" /> {toast}
        </OperatorAlert>
      )}

      {actionError && <OperatorAlert tone="danger">{actionError}</OperatorAlert>}

      {/* KPI metrics */}
      <section aria-label="Shift metrics" className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <OperatorStatCard
          label="Scans today"
          value={numberOrDash(metrics?.scansToday)}
          helper="Total gate scans"
          icon={ScanLine}
          loading={loading && !payload}
        />
        <OperatorStatCard
          label="IN / OUT flow"
          value={
            metrics?.successfulIn === undefined && metrics?.successfulOut === undefined
              ? "—"
              : `${numberOrDash(metrics?.successfulIn)} IN / ${numberOrDash(metrics?.successfulOut)} OUT`
          }
          helper="Successful movements"
          icon={DoorOpen}
          tone="success"
          loading={loading && !payload}
        />
        <OperatorStatCard
          label="Flagged exceptions"
          value={numberOrDash(metrics?.flaggedExceptions)}
          helper="Awaiting operator clearance"
          icon={AlertTriangle}
          tone="warning"
          loading={loading && !payload}
        />
        <OperatorStatCard
          label="SLA adherence"
          value={metrics?.slaAdherence ?? "—"}
          helper="Scan processing target"
          icon={Zap}
          tone="info"
          loading={loading && !payload}
        />
      </section>

      {/* Operator + tools */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <OperatorCard title="On-duty operator" icon={ShieldCheck}>
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                Operator
              </dt>
              <dd className="mt-0.5 truncate font-medium text-text-primary">
                {op?.name ?? "—"}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                Gate
              </dt>
              <dd className="mt-0.5 truncate font-medium text-text-primary">
                {op?.locationName ?? "—"}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                Shift
              </dt>
              <dd className="mt-0.5 truncate font-medium text-text-primary">
                {op?.shiftTime ?? "—"}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                Status
              </dt>
              <dd className="mt-0.5 truncate font-medium text-text-primary">
                {op?.status ?? "—"}
              </dd>
            </div>
          </dl>
        </OperatorCard>

        <OperatorCard title="Tools & hardware" icon={Sliders}>
          {loading && !payload ? (
            <OperatorInlineLoading label="Loading tools…" />
          ) : tools.length === 0 ? (
            <p className="text-sm text-text-muted">No advanced tools reported by the endpoint.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {tools.map((t) => (
                <li
                  key={t.id}
                  className="flex min-h-14 min-w-0 items-center justify-between gap-3 rounded-xl border border-border bg-bg-elevated p-3"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-text-primary">
                      {t.label}
                    </span>
                    <span
                      className={`mt-0.5 block text-xs font-medium ${
                        t.active ? "text-action-success" : "text-text-muted"
                      }`}
                    >
                      {t.active ? "Enabled & active" : "Standby"}
                    </span>
                  </span>
                  <span
                    className={`size-3 shrink-0 rounded-full ${
                      t.active ? "bg-action-success" : "bg-border-strong"
                    }`}
                    aria-hidden="true"
                  />
                </li>
              ))}
            </ul>
          )}
        </OperatorCard>
      </div>

      {/* Scan stream */}
      <OperatorCard
        title="Live gate scan stream & exceptions"
        description="Review recent scans and clear flagged exceptions"
        icon={ScanLine}
      >
        {loading && !payload ? (
          <OperatorInlineLoading label="Loading recent scans…" />
        ) : scans.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-muted">No recent scans reported.</p>
        ) : (
          <>
            {/* Mobile cards */}
            <ul className="divide-y divide-border sm:hidden">
              {scans.map((s) => {
                const flagged = s.status?.includes("Flagged") ?? false;
                const open = inspectedId === s.id;
                return (
                  <li key={s.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-text-primary">
                        {s.studentName ?? "—"}
                      </span>
                      {s.rollNumber && (
                        <span className="font-mono text-xs text-text-muted">({s.rollNumber})</span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          s.direction === "IN"
                            ? "bg-action-success/10 text-action-success"
                            : "bg-action-primary/10 text-action-primary"
                        }`}
                      >
                        {s.direction ?? "—"}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          flagged
                            ? "bg-action-warning/10 text-action-warning"
                            : "bg-bg-elevated text-text-muted"
                        }`}
                      >
                        {s.status ?? "—"}
                      </span>
                    </div>
                    <p className="font-mono text-xs text-text-muted">{s.time ?? "—"}</p>
                    <div className="flex flex-wrap gap-2">
                      {flagged && (
                        <button
                          type="button"
                          onClick={() => void handleResolve(s.id)}
                          disabled={actionLoading}
                          className={operatorButtonClass("primary", "sm")}
                        >
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          Override & clear
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setInspectedId(open ? null : s.id)}
                        aria-expanded={open}
                        className={operatorButtonClass("secondary", "sm")}
                      >
                        {open ? "Hide details" : "Inspect pass"}
                      </button>
                    </div>
                    {open && (
                      <dl className="rounded-lg border border-border bg-bg-elevated p-3 text-xs">
                        <div className="flex justify-between gap-2 py-0.5">
                          <dt className="text-text-muted">Name</dt>
                          <dd className="text-right font-medium text-text-primary">
                            {s.studentName ?? "—"}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2 py-0.5">
                          <dt className="text-text-muted">Roll</dt>
                          <dd className="font-mono text-right text-text-primary">
                            {s.rollNumber ?? "—"}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2 py-0.5">
                          <dt className="text-text-muted">Direction</dt>
                          <dd className="text-right text-text-primary">{s.direction ?? "—"}</dd>
                        </div>
                        <div className="flex justify-between gap-2 py-0.5">
                          <dt className="text-text-muted">Time</dt>
                          <dd className="text-right font-mono text-text-primary">{s.time ?? "—"}</dd>
                        </div>
                        <div className="flex justify-between gap-2 py-0.5">
                          <dt className="text-text-muted">Status</dt>
                          <dd className="text-right text-text-primary">{s.status ?? "—"}</dd>
                        </div>
                      </dl>
                    )}
                  </li>
                );
              })}
            </ul>

            {/* Desktop table */}
            <div className={`hidden sm:block ${OPERATOR_TABLE_WRAPPER}`}>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className={OPERATOR_TH_CLASS}>Person</th>
                    <th className={OPERATOR_TH_CLASS}>Direction</th>
                    <th className={OPERATOR_TH_CLASS}>Status</th>
                    <th className={OPERATOR_TH_CLASS}>Time</th>
                    <th className={OPERATOR_TH_CLASS}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {scans.map((s) => {
                    const flagged = s.status?.includes("Flagged") ?? false;
                    const open = inspectedId === s.id;
                    return (
                      <tr key={s.id} className="align-top">
                        <td className={OPERATOR_TD_CLASS}>
                          <span className="block font-semibold">{s.studentName ?? "—"}</span>
                          <span className="font-mono text-xs text-text-muted">
                            {s.rollNumber ?? "—"}
                          </span>
                        </td>
                        <td className={OPERATOR_TD_CLASS}>{s.direction ?? "—"}</td>
                        <td className={OPERATOR_TD_CLASS}>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              flagged
                                ? "bg-action-warning/10 text-action-warning"
                                : "bg-bg-elevated text-text-muted"
                            }`}
                          >
                            {s.status ?? "—"}
                          </span>
                        </td>
                        <td className={`${OPERATOR_TD_CLASS} font-mono text-xs`}>{s.time ?? "—"}</td>
                        <td className={OPERATOR_TD_CLASS}>
                          <div className="flex flex-wrap items-center gap-2">
                            {flagged && (
                              <button
                                type="button"
                                onClick={() => void handleResolve(s.id)}
                                disabled={actionLoading}
                                className={operatorButtonClass("primary", "sm")}
                              >
                                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                                Override & clear
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setInspectedId(open ? null : s.id)}
                              aria-expanded={open}
                              className={operatorButtonClass("secondary", "sm")}
                            >
                              {open ? "Hide details" : "Inspect pass"}
                            </button>
                          </div>
                          {open && (
                            <p className="mt-2 text-xs text-text-muted">
                              {s.studentName ?? "—"} · {s.rollNumber ?? "—"} · {s.direction ?? "—"} ·{" "}
                              {s.time ?? "—"} · {s.status ?? "—"}
                            </p>
                          )}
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

      <DrillDownNav
        links={[
          { href: "/operator", label: "Home" },
          { href: "/operator/transactions", label: "Transactions" },
          { href: "/operator/exceptions", label: "Exceptions" },
        ]}
      />
    </div>
  );
}
