"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import Link from "next/link";
import { useApiResource } from "@/hooks/useApiResource";
import { PageLoading } from "@/components/shared/LoadingStates";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { EmptyState } from "@/components/shared/EmptyState";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Bell, Loader2 } from "lucide-react";
import type { Role } from "@/lib/types";
import { NotificationRow, fmtDateTime } from "../_shared";

interface NotificationsPayload {
  data: NotificationRow[];
}

function Inner() {
  const { data, loading, error, refresh } = useApiResource<NotificationsPayload>("/api/notifications", {
    ttlMs: 30_000,
  });
  const list = (Array.isArray(data?.data) ? data.data : [])
    .map((a) => ({
      kind: "alert" as const,
      id: a.id,
      title: a.title,
      body: a.message,
      createdAt: a.created_at,
    }))
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

  return (
    <div className="mx-auto max-w-2xl space-y-3 p-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-text-primary">
          Alerts
        </h1>
        <Link
          href="/student/notifications"
          className="text-xs text-text-secondary underline"
        >
          All notifications
        </Link>
      </div>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Review targeted campus alerts, gate pass updates, curfew warnings, and account notices"
        contextLabel="Urgent Alerts & Notices"
        severity={list.length > 0 ? "warn" : "ok"}
        statusPill={list.length > 0 ? `${list.length} active` : "All clear"}
        statusSummary={
          list.length > 0
            ? `You have ${list.length} active personal or curfew alert${list.length === 1 ? "" : "s"}.`
            : "No urgent alerts pending for your account."
        }
        why="Alerts include time-sensitive items like pass approvals, warden remarks, and impending curfew window cutoffs."
        primaryAction={{ label: "All Notifications", href: "/student/notifications" }}
        secondaryAction={{ label: "Campus Announcements", href: "/student/notifications/announcements" }}
      />
      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-bg-surface p-6 text-sm text-text-muted">
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
          Loading alerts…
        </div>
      ) : error ? (
        <div className="rounded-xl border border-border bg-bg-surface p-6">
          <p className="text-sm font-semibold text-action-danger">Could not load alerts</p>
          <p className="mt-1 text-xs text-text-muted">{error}</p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="mt-3 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text-primary hover:bg-[var(--bg-raised)]"
          >
            Try again
          </button>
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          title="No alerts"
          description="Nothing pending."
          icon={<Bell className="h-5 w-5" />}
        />
      ) : (
        <ul className="space-y-2">
          {list.map((n) => (
            <li
              key={n.id}
              className="surface-card bg-bg-surface p-3"
            >
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4" />
                <span className="text-sm font-medium text-text-primary">
                  {n.title}
                </span>
              </div>
              <p className="mt-1 text-sm text-text-secondary">
                {n.body}
              </p>
              {n.createdAt && (
                <p className="mt-1 text-xs text-text-muted">
                  {fmtDateTime(n.createdAt)}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}

export default function StudentAlertsPage() {
  return (
    <AuthGuard allowedRoles={["student"] as Role[]}>
      <Suspense fallback={<PageLoading />}>
        <WidgetBoundary>
          <Inner />
        </WidgetBoundary>
      </Suspense>
    </AuthGuard>
  );
}
