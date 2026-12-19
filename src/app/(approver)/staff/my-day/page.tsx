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
import { Loader2, ShieldCheck, AlertTriangle, ArrowRight } from "lucide-react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import type { StaffMyDayResponse } from "../types";
import { StaffOperationsCard } from "@/components/staff/StaffOperationsCard";

function StaffMydayInner() {
  const user = useAuthStore((s) => s.user);
  const role = (user?.role ?? "staff") as Role;
  const tier = getRoleTier(role);

  const {
    data,
    loading,
    error,
    refresh,
  } = useApiResource<StaffMyDayResponse>("/api/staff/my-day", { ttlMs: 30_000 });

  const refreshAll = useCallback(async () => {
    clearCache();
    await refresh();
  }, [refresh]);

  usePolling(refreshAll, { intervalMs: 30_000, enabled: !!user });

  const busy = loading && !data;
  const summary = data?.data?.myDaySummary;

  return (
    <div className="mx-auto max-w-7xl w-full min-w-0 overflow-x-hidden space-y-6 px-4 py-6 md:px-6">
      <Link
        href="/staff"
        className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-text-secondary transition-colors"
      >
        <ArrowRight className="size-3.5 rotate-180" /> Back to Staff Overview
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-w-0">
        <div className="min-w-0">
          <h1 className="text-base font-semibold text-white">My Day</h1>
          <p className="mt-1 text-sm text-text-muted min-w-0">
            Signed in as <span className="font-medium capitalize text-text-secondary">{role.replace(/_/g, " ")}</span>
            {user?.name ? ` · ${user.name}` : ""}
          </p>
        </div>
      </div>

      <ContextSituationBar
        roleLabel="Campus Staff"
        purpose="Monitor daily gate movements, assigned tasks, and duty roster status."
        why="Tracking your movements and assignments provides proof of physical campus attendance and shift milestones."
        contextLabel="Daily Staff Roster"
        statusTone={summary && summary.openRequestsCount > 0 ? "warn" : "ok"}
        statusPill={summary ? `${summary.movementsToday} scans · ${summary.openRequestsCount} pending` : "Active"}
        statusSummary={
          summary && summary.openRequestsCount > 0
            ? `You have ${summary.openRequestsCount} pending request${summary.openRequestsCount === 1 ? "" : "s"} and ${summary.movementsToday} gate movement${summary.movementsToday === 1 ? "" : "s"} today.`
            : `All caught up with ${summary?.movementsToday ?? 0} gate movement${(summary?.movementsToday ?? 0) === 1 ? "" : "s"} logged today.`
        }
        primaryAction={{ label: "Assigned Tasks", href: "/staff/assigned-tasks" }}
        secondaryAction={{ label: "Staff Roster Duties", href: "/staff/duties" }}
      />

      {error && (
        <div className="surface-card bg-amber-500/10 p-3 text-sm text-action-warning flex flex-wrap items-center justify-between gap-2 min-w-0">
          <span className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="truncate">My Day data unavailable: {error}</span>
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

      <WidgetBoundary title="My Day">
        <div className="rounded-xl border border-border bg-bg-base overflow-hidden min-w-0">
          <div className="surface-card px-4 py-3 flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-action-success shrink-0" />
              <span className="text-sm font-semibold text-white truncate">Day at a glance</span>
            </div>
            <span className="text-xs text-text-muted shrink-0">
              {summary?.movementsToday ?? 0} movements · {summary?.rosterOnShift ?? 0} on shift
            </span>
          </div>
          {busy ? (
            <div className="p-4 flex items-center gap-2 text-sm text-text-muted min-w-0">
              <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none shrink-0" /> Loading My Day…
            </div>
          ) : (
            <div className="p-4 min-w-0 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 min-w-0">
                <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Check-in / out</p>
                  <p className="mt-1 text-lg font-bold text-action-success">{summary?.movementsToday ?? 0}</p>
                  <p className="text-xs text-text-muted">Your gate in/out events today.</p>
                </div>
                <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Open requests</p>
                  <p className="mt-1 text-lg font-bold text-action-warning">{summary?.openRequestsCount ?? 0}</p>
                  <p className="text-xs text-text-muted">Staff-leave requests pending.</p>
                </div>
                <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <p className="text-xs text-text-muted uppercase tracking-wide">On shift</p>
                  <p className="mt-1 text-lg font-bold text-action-info">{summary?.rosterOnShift ?? 0}</p>
                  <p className="text-xs text-text-muted">Staff on duty today.</p>
                </div>
              </div>
              {summary?.lastMovements?.length ? (
                <div>
                  <p className="text-xs text-text-muted uppercase tracking-wide mb-2">Recent movements</p>
                  <div className="space-y-1.5 min-w-0">
                    {summary.lastMovements.map((m) => (
                      <div key={m.id} className="surface-card flex items-center gap-3 bg-bg-surface/40 px-3 py-2 min-w-0">
                        <span className={`text-xs font-bold shrink-0 ${m.direction === "IN" ? "text-action-success" : "text-action-danger"}`}>
                          {m.direction}
                        </span>
                        <span className="text-xs text-text-muted truncate">
                          {new Date(m.timestamp).toLocaleString("en-IN", {
                            day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
                          })}
                        </span>
                        {m.location_id && (
                          <span className="text-xs text-text-muted font-mono truncate">gate {m.location_id}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="surface-card p-4 text-center space-y-2">
                  <p className="text-xs text-text-muted">No recent movements recorded today.</p>
                  <Link
                    href="/staff/duties"
                    className="inline-flex items-center gap-1 text-xs text-action-primary hover:underline font-medium"
                  >
                    Check Roster Duties <ArrowRight className="size-3" />
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </WidgetBoundary>

      <WidgetBoundary name="StaffOperationsCard" title="Staff & Lab / Desk Operations">
        <StaffOperationsCard />
      </WidgetBoundary>

    </div>
  );
}
export default function StaffMydayPage() {
  return (
    <AuthGuard allowedRoles={['staff', 'admin', 'sysadmin']}>
      <Suspense fallback={<PageLoading />}>
        <StaffMydayInner />
      </Suspense>
    <DrillDownNav links={[
  { href: "/staff", label: "My Day" },
  { href: "/staff/my-day", label: "My Day" },
  { href: "/staff/assigned-tasks", label: "Tasks" },
  { href: "/staff/duties", label: "Duties" },
  { href: "/staff/leaves", label: "Leaves" }
]} />
</AuthGuard>
  );
}
