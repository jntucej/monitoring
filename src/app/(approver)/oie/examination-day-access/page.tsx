"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useCallback, useState } from "react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";

import { PageLoading, TableSkeleton } from "@/components/shared/LoadingStates";
import { useAuthStore } from "@/stores/authStore";
import { getRoleTier } from "@/lib/alert-hierarchy";
import type { Role } from "@/lib/types";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import Link from "next/link";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ApproverDecisionQueue } from "@/components/approver/ApproverDecisionQueue";
import { useEntityInspector, EntityInspectorPanel } from "@/components/shared/useEntityInspector";
import { buildOieExaminationDayAccessInspection } from "@/lib/role-registers/oieInspections";
import {
  ArrowRight,
  CalendarClock,
  ShieldCheck,
  AlertTriangle,
  Inbox,
} from "lucide-react";
import { ticketRowInspection } from "@/components/approver/wardenConsoleModels";
import type { WorkflowType, PermissionStatus } from "@/lib/types";
import {
  ApproverStageDrawer,
  type StagePivotItem,
} from "@/components/nav/level2/ApproverStageDrawer";

interface DayAccessRow {
  id: string;
  ticket_number: string;
  workflow_type: string;
  current_stage: string;
  status: string;
  sla_deadline?: string | null;
  created_at?: string;
  student?: {
    name: string;
    student_details?: { roll?: string } | null;
  } | null;
}

interface PermissionsResponse {
  success: boolean;
  data: DayAccessRow[];
  total?: number;
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="surface-card bg-bg-base p-8 text-center min-w-0">
      <div className="flex flex-col items-center gap-2">
        <Inbox className="w-5 h-5 text-text-muted" />
        <p className="max-w-md text-sm text-text-muted">{message}</p>
      </div>
    </div>
  );
}

function ErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="surface-card bg-amber-500/10 p-3 text-sm text-action-warning flex flex-wrap items-center justify-between gap-2 min-w-0">
      <span className="flex items-center gap-2 min-w-0">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span className="truncate">{message}</span>
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="surface-card px-3 py-1 text-xs font-semibold hover:bg-amber-500/20 shrink-0"
      >
        Retry
      </button>
    </div>
  );
}

function AccessDayTable({
  rows,
  onInspect,
}: {
  rows: DayAccessRow[];
  onInspect: (r: DayAccessRow) => void;
}) {
  if (rows.length === 0) {
    return (
      <EmptyState message="No exam-day access exceptions detected today. All candidates cleared the gate as expected." />
    );
  }
  return (
    <div className="overflow-x-auto min-w-0">
      <table className="w-full text-sm min-w160">
        <thead>
          <tr className="border-b border-border text-text-muted text-xs uppercase tracking-wide">
            <th className="text-left px-4 py-3">Ticket</th>
            <th className="text-left px-4 py-3">Candidate</th>
            <th className="text-left px-4 py-3">Stage</th>
            <th className="text-left px-4 py-3">Status</th>
            <th className="text-left px-4 py-3">SLA</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/60">
          {rows.slice(0, 20).map((r) => (
            <tr
              key={r.id}
              onClick={() => onInspect(r)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onInspect(r);
                }
              }}
              tabIndex={0}
              role="button"
              aria-label={`Inspect exam-day access ticket ${r.ticket_number}`}
              className="hover:bg-bg-elevated/30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
            >
              <td className="px-4 py-3">
                <a
                  href={`/permissions/${r.ticket_number}`}
                  onClick={(e) => e.stopPropagation()}
                  className="text-white font-mono text-xs whitespace-nowrap hover:text-action-success"
                >
                  {r.ticket_number}
                </a>
              </td>
              <td className="px-4 py-3 text-text-secondary min-w-0">
                {r.student?.name || "—"}
                {r.student?.student_details?.roll ? ` · ${r.student.student_details.roll}` : ""}
              </td>
              <td className="px-4 py-3 text-text-muted capitalize whitespace-nowrap">
                {r.current_stage?.replace(/_/g, " ")}
              </td>
              <td className="px-4 py-3">
                <span className="surface-card inline-block px-2 py-0.5 text-xs font-medium bg-sky-400/10 text-action-info whitespace-nowrap">
                  {r.status}
                </span>
              </td>
              <td className="px-4 py-3 text-text-muted text-xs whitespace-nowrap">
                {r.sla_deadline ? (
                  new Date(r.sla_deadline).getTime() < Date.now() ? (
                    <span className="text-action-danger">
                      Breached · {new Date(r.sla_deadline).toLocaleString()}
                    </span>
                  ) : (
                    new Date(r.sla_deadline).toLocaleString()
                  )
                ) : (
                  "—"
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ExaminationDayAccessInner() {
  const user = useAuthStore((s) => s.user);
  const role = (user?.role ?? "oie") as Role;
  const tier = getRoleTier(role);
  const { inspection, inspect, closeInspection } = useEntityInspector();
  const [stageItem, setStageItem] = useState<StagePivotItem | null>(null);

  const {
    data: accessData,
    loading,
    error,
    refresh: refreshAccess,
  } = useApiResource<PermissionsResponse>(
    "/api/permissions?workflow_type=exam&status=PENDING",
    { ttlMs: 30_000 }
  );

  const refresh = useCallback(async () => {
    clearCache();
    await refreshAccess();
  }, [refreshAccess]);

  usePolling(refresh, { intervalMs: 30_000, enabled: !!user });

  const rows = accessData?.data ?? [];
  const breachedCount = rows.filter((r) => {
    if (!r.sla_deadline) return false;
    const ts = new Date(r.sla_deadline).getTime();
    return !Number.isNaN(ts) && ts < Date.now();
  }).length;

  return (
    <div className="mx-auto max-w-7xl w-full min-w-0 overflow-x-hidden space-y-6 px-4 py-6 md:px-6">
      <Link
        href="/oie"
        className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-text-secondary transition-colors"
      >
        <ArrowRight className="size-3.5 rotate-180" /> Back to Overview
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-w-0">
        <div className="min-w-0">
          <p className="mt-1 text-sm text-text-muted">
            Signed in as <span className="font-medium capitalize text-text-secondary">{role.replace(/_/g, " ")}</span>
            {user?.name ? ` · ${user.name}` : ""}
          </p>
        </div>
      </div>

      <ContextSituationBar
        roleLabel="Officer In-Charge of Examinations"
        purpose="Verify candidate campus and hall entry authorization for examination sessions."
        why="Verifying candidate credentials at security turnstiles guarantees authorized hall entry and prevents impersonation."
        contextLabel="Examination Day Access"
        statusTone={rows.length > 0 ? "info" : "ok"}
        statusPill={`${rows.length} records`}
        statusSummary={`Tracking ${rows.length} exam-day gate access and hall entry permissions.`}
        primaryAction={{ label: "Candidate Attendance", href: "/oie/candidate-attendance" }}
        secondaryActions={[
          { label: "OIE Overview", href: "/oie" },
          { label: "Exceptions", href: "/oie/access-exceptions" },
        ]}
      />
      <ApproverDecisionQueue
        roleLabel="OIE"
        forwardLabel="Forward to Principal"
        relatedHref="/oie/access-exceptions"
        relatedLabel="Access Exceptions"
      />

      {error && (
        <ErrorBanner
          message={`Exam-day access data failed to load: ${error}`}
          onRetry={() => void refreshAccess()}
        />
      )}

      {/* KPI strip */}
      <WidgetBoundary title="Examination Day Access KPIs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 min-w-0">
          <div className="surface-card bg-bg-base p-4 min-w-0">
            <div className="flex items-center gap-2 text-text-muted text-xs font-semibold uppercase tracking-wide">
              <CalendarClock className="w-4 h-4 shrink-0" />
              <span>Exam-day Queue</span>
            </div>
            <p className="text-2xl font-bold text-action-success mt-2">{rows.length}</p>
          </div>
          <div className="surface-card bg-bg-base p-4 min-w-0">
            <div className="flex items-center gap-2 text-text-muted text-xs font-semibold uppercase tracking-wide">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>SLA Breached</span>
            </div>
            <p className="text-2xl font-bold text-action-danger mt-2">{breachedCount}</p>
          </div>
          <div className="surface-card bg-bg-base p-4 min-w-0">
            <div className="flex items-center gap-2 text-text-muted text-xs font-semibold uppercase tracking-wide">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Workflow</span>
            </div>
            <p className="text-2xl font-bold text-white mt-2">exam</p>
          </div>
          <div className="surface-card bg-bg-base p-4 min-w-0">
            <div className="flex items-center gap-2 text-text-muted text-xs font-semibold uppercase tracking-wide">
              <Inbox className="w-4 h-4 shrink-0" />
              <span>Stage</span>
            </div>
            <p className="text-2xl font-bold text-action-info mt-2">oie</p>
          </div>
        </div>
      </WidgetBoundary>

      <WidgetBoundary title="Examination-Day Access Records">
        <div className="rounded-xl border border-border bg-bg-base overflow-hidden min-w-0">
          <div className="surface-card px-4 py-3 flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-action-success shrink-0" />
            <span className="text-sm font-semibold text-white truncate">
              Exam-day Access Exceptions
            </span>
          </div>
          {loading ? (
            <div className="p-4">
              <TableSkeleton rows={4} />
            </div>
          ) : (
            <AccessDayTable
              rows={rows}
              onInspect={(r) => {
                inspect(buildOieExaminationDayAccessInspection(r));
                setStageItem({
                  ticketId: r.id,
                  ticketNumber: r.ticket_number,
                  workflowType: r.workflow_type,
                  currentStage: r.current_stage,
                  status: r.status,
                  studentName: r.student?.name,
                  studentRoll: r.student?.student_details?.roll,
                  stages: ["student", "oie", "exam_branch", "vice_principal"],
                });
              }}
            />
          )}
        </div>
      </WidgetBoundary>

      <EntityInspectorPanel
        inspection={inspection}
        onClose={() => {
          closeInspection();
          setStageItem(null);
        }}
      />
      <ApproverStageDrawer item={stageItem} onClose={() => setStageItem(null)} />
    </div>
  );
}
export default function ExaminationDayAccessPage() {
  return (
    <AuthGuard allowedRoles={['oie', 'exam_branch', 'exam_superintendent', 'vice_principal', 'principal', 'admin', 'sysadmin']}>
      <Suspense fallback={<PageLoading />}>
        <ExaminationDayAccessInner />
      </Suspense>
    <DrillDownNav links={[
  { href: "/oie", label: "Approvals" },
  { href: "/oie/examination-day-access", label: "Exam Day Access" },
  { href: "/oie/queue/pending", label: "Pending Queue" }
]} />
</AuthGuard>
  );
}
