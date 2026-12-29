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
import { Loader2, Bell, AlertTriangle, ArrowRight } from "lucide-react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";


interface NotificationRow {
  id: string;
  title: string | null;
  body: string | null;
  type: string | null;
  read: boolean;
  created_at: string | null;
}

interface NotifResponse {
  success: boolean;
  data: NotificationRow[];
}

function StaffNotificationsInner() {
  const user = useAuthStore((s) => s.user);
  const role = (user?.role ?? "staff") as Role;
  const tier = getRoleTier(role);

  const profileUrl = user?.id
    ? `/api/notifications?type=${encodeURIComponent(role)}&id=${encodeURIComponent(user.id)}`
    : null;

  const {
    data,
    loading,
    error,
    refresh,
  } = useApiResource<NotifResponse>(profileUrl ?? "/api/staff/my-day", {
    ttlMs: 30_000,
    enabled: !!profileUrl,
  });

  const refreshAll = useCallback(async () => {
    clearCache();
    await refresh();
  }, [refresh]);

  usePolling(refreshAll, { intervalMs: 30_000, enabled: !!user });

  const busy = loading && !data;
  const notifs = Array.isArray(data?.data) ? data.data : [];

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
          <h1 className="text-base font-semibold text-white">Notifications</h1>
          <p className="mt-1 text-sm text-text-muted min-w-0">
            Signed in as <span className="font-medium capitalize text-text-secondary">{role.replace(/_/g, " ")}</span>
            {user?.name ? ` · ${user.name}` : ""}
          </p>
        </div>
      </div>

      <ContextSituationBar
        roleLabel="Campus Staff"
        purpose="Receive operational notices, approval stage alerts, and system broadcasts."
        why="System notifications alert staff to shift changes, new task assignments, and time-critical institutional advisories."
        contextLabel="Alerts & Notices"
        statusTone={notifs.some((n) => !n.read) ? "warn" : "info"}
        statusPill={`${notifs.length} Total`}
        statusSummary={
          notifs.length > 0
            ? `You have ${notifs.length} alert(s) on file${notifs.some((n) => !n.read) ? ", including unread items" : ""}.`
            : "No active alerts or notices for your staff account right now."
        }
        primaryAction={{ label: "My Day", href: "/staff/my-day" }}
        secondaryAction={{ label: "Assigned Tasks", href: "/staff/assigned-tasks" }}
      />

      {error && (
        <div className="surface-card bg-amber-500/10 p-3 text-sm text-action-warning flex flex-wrap items-center justify-between gap-2 min-w-0">
          <span className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="truncate">Notifications data unavailable: {error}</span>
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

      <WidgetBoundary title="Notifications">
        <div className="rounded-xl border border-border bg-bg-base overflow-hidden min-w-0">
          <div className="surface-card px-4 py-3 flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-action-success shrink-0" />
              <span className="text-sm font-semibold text-white truncate">Your notifications</span>
            </div>
            <span className="text-xs text-text-muted shrink-0">{notifs.length} item(s)</span>
          </div>
          {busy ? (
            <div className="p-4 flex items-center gap-2 text-sm text-text-muted min-w-0">
              <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none shrink-0" /> Loading Notifications…
            </div>
          ) : notifs.length === 0 ? (
            <div className="p-6 min-w-0 text-center space-y-2">
              <p className="text-sm font-medium text-text-secondary">No notifications for your role</p>
              <p className="text-xs text-text-muted">You are completely up to date. Relevant alerts and broadcast notices will arrive here.</p>
              <div className="pt-2 flex flex-wrap justify-center gap-2">
                <Link
                  href="/staff/my-day"
                  className="surface-card inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-action-primary text-white hover:opacity-90 transition-opacity"
                >
                  View My Day
                </Link>
                <Link
                  href="/staff/assigned-tasks"
                  className="surface-card inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-bg-elevated text-text-secondary hover:text-text-primary transition-colors"
                >
                  Check Tasks
                </Link>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-800 min-w-0">
              {notifs.map((n) => (
                <Link key={n.id} href={`/staff/notifications/${encodeURIComponent(n.id ?? "")}`} className="block">
                  <div className="px-4 py-3 min-w-0 surface-card bg-bg-surface hover:bg-bg-elevated transition-colors">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-text-primary truncate">{n.title ?? "Notification"}</p>
                        {n.body && <p className="text-xs text-text-muted mt-0.5 line-clamp-2">{n.body}</p>}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs text-text-muted capitalize">{n.type ?? "general"}</p>
                        {n.created_at && (
                          <p className="text-xs text-text-muted">
                            {new Date(n.created_at).toLocaleDateString("en-IN", {
                              day: "2-digit", month: "short",
                            })}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </WidgetBoundary>

    </div>
  );
}
export default function StaffNotificationsPage() {
  return (
    <AuthGuard allowedRoles={['staff', 'admin', 'sysadmin']}>
      <Suspense fallback={<PageLoading />}>
        <StaffNotificationsInner />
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
