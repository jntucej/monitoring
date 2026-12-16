"use client";

/**
 * AssignmentsCard — a faculty "My assignments" summary card (Flow B).
 *
 * Lists the faculty's own assignments with submitted/total counts + a
 * "needs confirmation" flag (pending > 0), so the real pain point — "are all
 * done?" — is one glance on the faculty dashboard instead of 40 individual
 * checks. Each row links into the assignment detail. Gated by the
 * `assignment.view` capability (renders nothing unless the role grants it).
 */

import { useApiResource } from "@/hooks/useApiResource";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { WidgetLoading } from "@/components/shared/LoadingStates";
import { ListChecks, CircleCheck, Clock } from "lucide-react";
import Link from "next/link";
import { AssignmentConfirmationBar } from "@/components/nav/AssignmentConfirmationBar";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";

interface AssignmentRow {
  id: string;
  classId: string;
  title: string;
  dueAt: string;
  submitted: number;
  total: number;
}
interface AssignmentsResp {
  data: { assignments: AssignmentRow[] };
}

function AssignmentsCardInner() {
  const role = useAuthStore((s) => s.user?.role);
  const addToast = useUIStore((s) => s.addToast);
  const { data, error, loading } = useApiResource<AssignmentsResp>(
    "/api/assignments?scope=faculty",
    { ttlMs: 300_000 },
  );
  const rows = data?.data?.assignments ?? [];
  const open = rows.filter((r) => r.submitted < r.total).length;

  if (loading) {
    return (
      <WidgetBoundary
        name="AssignmentsCard"
        title="My assignments"
        capability="assignment.view"
      >
        <WidgetLoading />
      </WidgetBoundary>
    );
  }
  if (error) {
    return (
      <WidgetBoundary
        name="AssignmentsCard"
        title="My assignments"
        capability="assignment.view"
      >
        <div className="surface-card min-w-0 bg-bg-surface p-4 text-sm text-text-muted">
          Assignments unavailable{error ? `: ${String(error)}` : ""}.
        </div>
      </WidgetBoundary>
    );
  }

  return (
    <WidgetBoundary
      name="AssignmentsCard"
      title="My assignments"
      capability="assignment.view"
    >
      <div className="surface-card min-w-0 space-y-3 bg-bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListChecks className="size-4 text-action-primary" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-text-primary">
              My assignments
            </h3>
          </div>
          {open > 0 && (
            <span className="text-xs font-semibold text-action-warning">
              {open} needs confirmation
            </span>
          )}
        </div>

        {rows.length === 0 ? (
          <p className="text-sm text-text-muted">
            No assignments yet. Create one from your class view.
          </p>
        ) : (
          <div className="space-y-2">
            {rows.slice(0, 6).map((a) => {
              const done = a.submitted >= a.total;
              return (
                <div key={a.id} className="space-y-2">
                  <Link
                    href={`/faculty/assignments/${encodeURIComponent(a.id)}`}
                    className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border bg-bg-elevated p-2.5 transition-colors hover:bg-bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-text-primary">
                        {a.title}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-text-muted">
                        <Clock className="size-3" aria-hidden="true" />
                        Due{" "}
                        {new Date(a.dueAt).toLocaleDateString(undefined, {
                          day: "numeric",
                          month: "short",
                        })}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-xs">
                      {done ? (
                        <span className="inline-flex items-center gap-1 text-action-success">
                          <CircleCheck className="size-3.5" aria-hidden="true" />{" "}
                          {a.submitted}/{a.total}
                        </span>
                      ) : (
                        <span className="tabular-nums text-text-muted">
                          {a.submitted}/{a.total} submitted
                        </span>
                      )}
                    </div>
                  </Link>
                  <AssignmentConfirmationBar
                    assignment={{
                      id: a.id,
                      title: a.title,
                      dueDate: new Date(a.dueAt).toLocaleDateString(undefined, {
                        day: "numeric",
                        month: "short",
                      }),
                      verifiedByFaculty: done,
                    }}
                    role={role ?? "faculty"}
                    onAction={(act, note) => {
                      addToast({
                        message: `${act.label} recorded for ${a.title}${note ? `: ${note}` : ""}`,
                        variant: "success",
                      });
                    }}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </WidgetBoundary>
  );
}

export function AssignmentsCard() {
  return <AssignmentsCardInner />;
}
