"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

import { Suspense } from "react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { useApiResource } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { Inbox, UserX, Clock4, Flag, AlertTriangle } from "lucide-react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { useEntityInspector, EntityInspectorPanel } from "@/components/shared/useEntityInspector";
import { vpExceptionPersonInspection } from "@/components/approver/wardenConsoleModels";


interface ExceptionRecord {
  id: string;
  uniqueId?: string;
  fullName: string;
  department?: string;
  designation?: string;
  status?: string;
  firstInTime?: string | null;
  punctualityStatus?: string;
  flagStatus?: string | null;
}

interface AttendanceExceptionsResponse {
  success: boolean;
  data?: {
    summary: {
      totalStaff: number;
      absentCount: number;
      lateCount: number;
      flaggedCount: number;
    };
    exceptions: {
      absent: ExceptionRecord[];
      late: ExceptionRecord[];
      flagged: ExceptionRecord[];
    };
  };
}

function VpAttendanceExceptionsInner() {
  const { inspection, inspect, closeInspection } = useEntityInspector();

  const inspectException = (e: ExceptionRecord, kind: "absent" | "late" | "flagged") => {
    inspect(
      vpExceptionPersonInspection(
        {
          id: e.id,
          name: e.fullName,
          role: e.designation ?? undefined,
          designation: e.designation,
          department: e.department,
          reason: e.flagStatus ?? undefined,
          minutesLate: undefined,
        },
        kind,
      ),
    );
  };

  const {
    data: resp,
    loading,
    error,
    refresh,
  } = useApiResource<AttendanceExceptionsResponse>(
    "/api/staff/attendance-exceptions",
    { ttlMs: 30_000 }
  );

  usePolling(refresh, { intervalMs: 30_000, enabled: true });

  const exceptions = resp?.data?.exceptions;
  const summary = resp?.data?.summary;

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-5 px-4 py-5 sm:px-6 sm:py-6">
      <ContextSituationBar
        roleLabel="Vice Principal"
        purpose="Review severe student attendance deficits, shortage warnings, and condonation appeals"
        why="Evaluating attendance shortages safeguards student exam eligibility and enforces institutional attendance thresholds."
        contextLabel="Attendance Exceptions Ledger"
        statusSummary="Monitor students with critical attendance shortages and assess eligibility for exam condonation."
        severity="warn"
        primaryAction={{ label: "Exam Coordination", href: "/vice-principal/examination-coordination" }}
        secondaryAction={{ label: "Department Performance", href: "/vice-principal/department-performance" }}
      />
      <WidgetBoundary title="Attendance Exceptions">
        <div className="surface-card min-w-0 bg-bg-surface p-4">
          <div className="mb-3 flex min-w-0 items-center gap-2 text-text-muted">
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            <span className="text-xs font-bold uppercase tracking-wide">
              Today&apos;s Staff Attendance Exceptions
            </span>
          </div>

          {error && (
            <div role="alert" className="mb-3 rounded-xl border border-action-warning/25 bg-action-warning/10 p-3 text-sm text-action-warning">
              Exception data unavailable: {error}
            </div>
          )}

          {loading && !resp ? (
            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-lg bg-bg-elevated/60 motion-reduce:animate-none" />
              ))}
            </div>
          ) : !exceptions ? (
            <div className="p-6 text-center">
              <Inbox className="mx-auto mb-2 size-6 text-text-muted" aria-hidden="true" />
              <p className="text-sm text-text-muted">No exception data recorded yet.</p>
            </div>
          ) : (
            <>
              {/* KPI row */}
              <div className="mb-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="surface-card min-w-0 bg-bg-elevated/40 p-3">
                  <div className="flex items-center gap-2 text-text-muted">
                    <UserX className="size-4 text-action-danger" aria-hidden="true" />
                    <span className="text-[11px] font-bold uppercase tracking-wide">Absent</span>
                  </div>
                  <p className="mt-1 text-xl font-bold tabular-nums text-action-danger">{summary?.absentCount ?? 0}</p>
                </div>
                <div className="surface-card min-w-0 bg-bg-elevated/40 p-3">
                  <div className="flex items-center gap-2 text-text-muted">
                    <Clock4 className="size-4 text-action-warning" aria-hidden="true" />
                    <span className="text-[11px] font-bold uppercase tracking-wide">Late Check-ins</span>
                  </div>
                  <p className="mt-1 text-xl font-bold tabular-nums text-action-warning">{summary?.lateCount ?? 0}</p>
                </div>
                <div className="surface-card min-w-0 bg-bg-elevated/40 p-3">
                  <div className="flex items-center gap-2 text-text-muted">
                    <Flag className="size-4 text-action-info" aria-hidden="true" />
                    <span className="text-[11px] font-bold uppercase tracking-wide">Flagged Staff</span>
                  </div>
                  <p className="mt-1 text-xl font-bold tabular-nums text-action-info">{summary?.flaggedCount ?? 0}</p>
                </div>
              </div>

              {(exceptions.absent.length > 0 || exceptions.late.length > 0 || exceptions.flagged.length > 0) ? (
                <div className="min-w-0 space-y-4">
                  {exceptions.absent.length > 0 && (
                    <div>
                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-action-danger">
                        Absent ({exceptions.absent.length})
                      </p>
                      <ul className="space-y-1.5">
                        {exceptions.absent.map((e) => (
                          <li key={`a-${e.id}`}>
                            <button
                              type="button"
                              onClick={() => inspectException(e, "absent")}
                              className="surface-card flex min-h-11 w-full min-w-0 flex-wrap items-center gap-2 bg-bg-surface px-3 py-2 text-left text-sm transition-colors hover:bg-bg-elevated/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                            >
                              <span className="min-w-0 flex-1 truncate font-medium text-text-primary">{e.fullName}</span>
                              <span className="text-xs text-text-muted">{e.department}</span>
                              <span className="font-mono text-xs text-text-muted">{e.uniqueId}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {exceptions.late.length > 0 && (
                    <div>
                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-action-warning">
                        Late ({exceptions.late.length})
                      </p>
                      <ul className="space-y-1.5">
                        {exceptions.late.map((e) => (
                          <li key={`l-${e.id}`}>
                            <button
                              type="button"
                              onClick={() => inspectException(e, "late")}
                              className="surface-card flex min-h-11 w-full min-w-0 flex-wrap items-center gap-2 bg-bg-surface px-3 py-2 text-left text-sm transition-colors hover:bg-bg-elevated/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                            >
                              <span className="min-w-0 flex-1 truncate font-medium text-text-primary">{e.fullName}</span>
                              <span className="text-xs text-text-muted">{e.department}</span>
                              <span className="text-xs font-semibold text-action-warning">
                                in at {e.firstInTime || "—"}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {exceptions.flagged.length > 0 && (
                    <div>
                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-action-info">
                        Flagged ({exceptions.flagged.length})
                      </p>
                      <ul className="space-y-1.5">
                        {exceptions.flagged.map((e) => (
                          <li key={`f-${e.id}`}>
                            <button
                              type="button"
                              onClick={() => inspectException(e, "flagged")}
                              className="surface-card flex min-h-11 w-full min-w-0 flex-wrap items-center gap-2 bg-bg-surface px-3 py-2 text-left text-sm transition-colors hover:bg-bg-elevated/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                            >
                              <span className="min-w-0 flex-1 truncate font-medium text-text-primary">{e.fullName}</span>
                              <span className="text-xs font-semibold text-action-info">{e.flagStatus}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-text-muted">
                  No exceptions today — all staff present and on time.
                </p>
              )}
            </>
          )}
        </div>
      </WidgetBoundary>

      <EntityInspectorPanel inspection={inspection} onClose={closeInspection} />
    </div>
  );
}
export default function VpAttendanceExceptionsPage() {
  return (
    <AuthGuard allowedRoles={['vice_principal', 'exam_branch', 'oie', 'admin', 'sysadmin']}>
      <Suspense fallback={<PageLoading />}>
        <VpAttendanceExceptionsInner />
      </Suspense>
      <DrillDownNav links={[
        { href: "/vice-principal", label: "Approvals" },
        { href: "/vice-principal/home", label: "Today" },
        { href: "/vice-principal/approvals/escalated", label: "Escalated" },
        { href: "/vice-principal/academics/departments", label: "Departments" },
      ]} />
    </AuthGuard>
  );
}
