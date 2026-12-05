"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useCallback } from "react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";

import { useAuthStore } from "@/stores/authStore";
import { getRoleTier } from "@/lib/alert-hierarchy";
import type { Role } from "@/lib/types";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import Link from "next/link";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ApproverDecisionQueue } from "@/components/approver/ApproverDecisionQueue";
import { ShieldCheck, AlertTriangle, ArrowRight, KeyRound } from "lucide-react";

/* response shapes */

interface DataResponse {
  success: boolean;
  data: unknown;
  total?: number;
}

interface ExamAccessRow {
  id?: string;
  ticket_number?: string;
  current_stage?: string;
  status?: string;
  candidate_name?: string | null;
  candidate_unique_id?: string | null;
  roll_number?: string | null;
}

interface StageSummaryRow {
  current_stage?: string | null;
  status?: string;
  count?: number;
}

function ExamSuperintendentAccessInner() {
  const user = useAuthStore((s) => s.user);
  const role = (user?.role ?? "exam_superintendent") as Role;
  const tier = getRoleTier(role);

  const {
    data,
    loading,
    error,
    refresh,
  } = useApiResource<DataResponse>("/api/exam/access", { ttlMs: 30_000 });

  const refreshAll = useCallback(async () => {
    clearCache();
    await refresh();
  }, [refresh]);

  usePolling(refreshAll, { intervalMs: 30_000, enabled: !!user });

  const busy = loading && !data;
  const payload = (data as DataResponse | null)?.data as
    | { authorised?: ExamAccessRow[]; stageSummary?: StageSummaryRow[] }
    | undefined;
  const authorised: ExamAccessRow[] = payload?.authorised ?? [];
  const stageSummary: StageSummaryRow[] = payload?.stageSummary ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 md:px-6 min-w-0">
      {/* Back link */}
      <Link
        href="/exam/superintendent"
        className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-text-secondary transition-colors"
      >
        <ArrowRight className="size-3.5 rotate-180" /> Back to Overview
      </Link>

      {/* Page toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-w-0">
        <div className="min-w-0">
          <p className="text-sm text-text-muted min-w-0">
            Signed in as <span className="font-medium capitalize text-text-secondary">{role.replace(/_/g, " ")}</span>
            {user?.name ? ` · ${user.name}` : ""}
          </p>
        </div>
      </div>

      <ContextSituationBar
        roleLabel="Exam Superintendent"
        purpose="Verify candidate credentials, door clearances, and exam room admittance authorizations."
        contextLabel="Exam Access Desk"
        statusTone={authorised.length > 0 ? "ok" : "info"}
        statusPill={`${authorised.length} cleared`}
        statusSummary={`Tracking ${authorised.length} candidate clearance records authorized for hall access.`}
        primaryAction={{ label: "Today Overview", href: "/exam/superintendent/home" }}
        secondaryActions={[
          { label: "Exam Schedule", href: "/exam/superintendent/schedule" },
          { label: "Incidents", href: "/exam/superintendent/incidents" },
        ]}
      />
      <ApproverDecisionQueue
        roleLabel="Exam Superintendent"
        forwardLabel="Forward to OIE"
        relatedHref="/exam/superintendent/incidents"
        relatedLabel="Exam Incidents"
      />

      {error && (
        <div className="surface-card bg-amber-500/10 p-3 text-sm text-action-warning flex flex-wrap items-center justify-between gap-2 min-w-0">
          <span className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="truncate">Exam access data unavailable: {error}</span>
          </span>
          <button
            type="button"
            onClick={() => void refresh()}
            className="surface-card px-3 py-1 text-xs font-semibold hover:bg-amber-500/20 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      <WidgetBoundary title="Exam Access">
        <div className="rounded-xl border border-border bg-bg-base overflow-hidden min-w-0">
          <div className="surface-card px-4 py-3 flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <KeyRound className="w-4 h-4 text-action-success shrink-0" />
              <span className="text-sm font-semibold text-white">Who Is Authorised for Exam Access</span>
            </div>
            <span className="text-xs text-text-muted shrink-0">
              {authorised.length} active clearance record(s)
            </span>
          </div>

          {/* Stage summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 min-w-0">
            {busy ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-14 animate-pulse rounded-lg bg-bg-elevated/40" />
              ))
            ) : stageSummary.length === 0 ? (
              <div className="surface-card col-span-full bg-bg-surface/30 p-4 text-center min-w-0">
                <ShieldCheck className="w-5 h-5 text-text-muted mx-auto mb-2" />
                <p className="text-sm text-text-muted">No exam workflow records in the clearance pipeline right now.</p>
              </div>
            ) : (
              stageSummary.slice(0, 8).map((s, i) => (
                <div key={`${s.current_stage}-${s.status}-${i}`} className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <p className="text-xs text-text-muted uppercase tracking-wide">
                    {s.current_stage ?? "unknown"} / {s.status ?? "any"}
                  </p>
                  <p className="mt-1 text-lg font-bold text-action-info">{s.count ?? 0}</p>
                  <p className="text-xs text-text-muted">exam clearance requests</p>
                </div>
              ))
            )}
          </div>

          {/* Authorised list */}
          <div className="px-4 pb-4 min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-muted mb-2">Recent Authorisations</p>
            {!busy && authorised.length === 0 && (
              <div className="surface-card bg-bg-surface/30 p-6 text-center min-w-0">
                <p className="text-sm text-text-muted">No authorised exam access records in view.</p>
              </div>
            )}
            {authorised.length > 0 && (
              <div className="overflow-x-auto min-w-0">
                <table className="w-full text-left text-sm min-w140">
                  <thead>
                    <tr className="border-b border-border text-xs text-text-muted uppercase">
                      <th className="py-2 pr-3 font-medium">Candidate</th>
                      <th className="py-2 pr-3 font-medium">Roll / ID</th>
                      <th className="py-2 pr-3 font-medium">Stage</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 font-medium">Updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {authorised.slice(0, 25).map((row, i) => (
                      <tr key={row.id ?? i} className="border-b border-border/50">
                        <td className="py-2 pr-3 text-text-secondary">{row.candidate_name ?? "—"}</td>
                        <td className="py-2 pr-3 text-text-muted">
                          {row.roll_number ?? row.candidate_unique_id ?? "—"}
                        </td>
                        <td className="py-2 pr-3 text-text-muted">{row.current_stage ?? "—"}</td>
                        <td className="py-2 pr-3">
                          <span
                            className={`text-xs font-semibold ${
                              row.status === "APPROVED"
                                ? "text-action-success"
                                : row.status === "ESCALATED"
                                  ? "text-action-warning"
                                  : "text-text-secondary"
                            }`}
                          >
                            {row.status ?? "PENDING"}
                          </span>
                        </td>
                        <td className="py-2 text-text-muted">recent</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </WidgetBoundary>
      <DrillDownNav links={ [
  { href: "/exam/superintendent", label: "Home" },
] } />

    </div>
  );
}

export default function ExamSuperintendentAccessPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <ExamSuperintendentAccessInner />
    </Suspense>
  );
}
