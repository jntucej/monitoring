"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useState, useCallback } from "react";
import Link from "next/link";
import { useApiResource } from "@/hooks/useApiResource";
import { PageLoading } from "@/components/shared/LoadingStates";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { EmptyState } from "@/components/shared/EmptyState";
import { useIsSakuga } from "@/components/student/useIsSakuga";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Megaphone, Bell, X, Check, ChevronDown, ChevronUp, Vote } from "lucide-react";
import type { Role } from "@/lib/types";
import {
  NotificationRow,
  AnnouncementsResponse,
  fmtDateTime,
} from "./_shared";

interface NotificationsPayload {
  data: NotificationRow[];
}

type MergedNotification = {
  kind: "alert" | "announcement";
  id: string;
  type: string;
  title: string;
  body: string;
  createdAt: string;
  /** class_poll.created payload: poll id for the deep-link. */
  data?: Record<string, unknown> | null;
};

function NotificationModal({
  n,
  onClose,
}: {
  n: MergedNotification;
  onClose: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [marked, setMarked] = useState(false);

  const handleMarkRead = useCallback(async () => {
    setMarked(true);
    try {
      await fetch(`/api/notifications/${encodeURIComponent(n.id)}`, {
        method: "PATCH",
      });
    } catch {
      // best-effort
    }
    setTimeout(onClose, 600);
  }, [n.id, onClose]);

  const isLong = n.body.length > 140;
  const isPoll = n.type === "class_poll.created";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="surface-card w-full max-w-md p-4 space-y-3 bg-bg-surface"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {isPoll ? (
              <Vote className="h-4 w-4 shrink-0 text-info-500" />
            ) : n.kind === "alert" ? (
              <Bell className="h-4 w-4 shrink-0 text-warning-500" />
            ) : (
              <Megaphone className="h-4 w-4 shrink-0 text-info-500" />
            )}
            <h2 className="text-sm font-semibold text-text-primary truncate">
              {n.title}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 rounded p-1 hover:bg-bg-raised text-text-muted"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div>
          <p
            className={`text-sm text-text-secondary whitespace-pre-wrap ${
              isLong && !expanded ? "line-clamp-3" : ""
            }`}
          >
            {n.body}
          </p>
          {isLong && (
            <button
              onClick={() => setExpanded((v) => !v)}
              className="mt-1 inline-flex items-center gap-1 text-xs text-link hover:underline"
            >
              {expanded ? (
                <>
                  <ChevronUp className="h-4 w-4" /> Show less
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4" /> Show more
                </>
              )}
            </button>
          )}
        </div>

        {isPoll && (
          <Link
            href="/student/coordinator"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
          >
            <Vote className="h-3.5 w-3.5" /> Open in Coordinator Corner
          </Link>
        )}

        {n.createdAt && (
          <p className="text-xs text-text-muted">{fmtDateTime(n.createdAt)}</p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          {marked ? (
            <span className="inline-flex items-center gap-1 text-xs text-success-500">
              <Check className="h-3.5 w-3.5" /> Marked as read
            </span>
          ) : (
            <button
              onClick={handleMarkRead}
              className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
            >
              <Check className="h-3.5 w-3.5" /> Mark as read
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Inner() {
  const isSakuga = useIsSakuga();
  const [showToast, setShowToast] = useState(false);
  const [selected, setSelected] = useState<MergedNotification | null>(null);
  const { data: alertsData } = useApiResource<NotificationsPayload>(
    "/api/notifications",
    { ttlMs: 30_000 },
  );
  const alerts: NotificationsPayload = alertsData ?? { data: [] };
  const { data: ann } = useApiResource<AnnouncementsResponse>(
    "/api/announcements/active",
    { ttlMs: 30_000 },
  );

  // CR corner: poll notices (class_poll.created) float to the top with a
  // dedicated "Coordinator" badge so a CR who has a poll raised by anyone
  // (themselves, faculty, admin) sees it immediately.
  const pollNotices = alerts.data.filter((a) => a.type === "class_poll.created");
  const pollIds = new Set(pollNotices.map((a) => a.id));

  const all: MergedNotification[] = [
    ...alerts.data.map((a) => ({
      kind: "alert" as const,
      id: a.id,
      type: a.type,
      title: a.title,
      body: a.message,
      createdAt: a.created_at,
      data: a.data ?? null,
    })),
    ...(ann?.data ?? []).map((a) => ({
      kind: "announcement" as const,
      id: a.id,
      type: "",
      title: a.title,
      body: a.message,
      createdAt: a.created_at,
      data: null,
    })),
  ].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

  // Flash a sakuga-toast when there are unread alerts on first load
  const latestAlert = all[0];
  const isNewAlert =
    latestAlert?.createdAt &&
    new Date(latestAlert.createdAt).getTime() > Date.now() - 60_000;

  const isPollRow = (n: MergedNotification) => n.type === "class_poll.created";

  return (
    <div className="mx-auto max-w-2xl space-y-3 p-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-text-primary">
          Notifications
        </h1>
        <nav className="flex gap-2 text-xs">
          <Link
            href="/student/notifications/alerts"
            className="text-text-secondary underline"
          >
            Alerts
          </Link>
          <Link
            href="/student/notifications/announcements"
            className="text-text-secondary underline"
          >
            Announcements
          </Link>
          {pollNotices.length > 0 && (
            <Link
              href="/student/coordinator"
              className="text-text-secondary underline"
            >
              Coordinator corner
            </Link>
          )}
        </nav>
      </div>

      <ContextSituationBar
        roleLabel="Student"
        purpose="Unified notification feed consolidating urgent security/gate alerts, broadcast circulars, and class poll notices"
        contextLabel="Notifications & Bulletins"
        severity={alerts.data.length > 0 ? "warn" : "info"}
        statusPill={`${all.length} messages (${pollNotices.length} poll${pollNotices.length === 1 ? "" : "s"})`}
        statusSummary={
          pollNotices.length > 0
            ? `${pollNotices.length} poll notice${pollNotices.length === 1 ? "" : "s"} in your class — open the Coordinator corner to review and vote.`
            : alerts.data.length > 0
              ? `You have ${alerts.data.length} priority alert${alerts.data.length === 1 ? "" : "s"} and ${all.length - alerts.data.length} announcements.`
              : all.length > 0
                ? `You have ${all.length} total notifications across alerts and announcements.`
                : "All caught up! No unread notifications or announcements."
        }
        why="Priority alerts relate to curfew deadlines or gate passes; announcements broadcast department circulars; poll notices flag class polls raised by you, your CR, or faculty."
        primaryAction={{ label: "Curfew & Alerts", href: "/student/notifications/alerts" }}
        secondaryAction={{ label: "Announcements", href: "/student/notifications/announcements" }}
      />

      {/* Sakuga-VFX toast flash for new alerts */}
      {isSakuga && isNewAlert && (
        <sakuga-toast visible={showToast} onClose={() => setShowToast(false)}>
          {latestAlert!.title}
        </sakuga-toast>
      )}

      {all.length === 0 ? (
        <EmptyState
          title="Nothing here"
          description="You're all caught up."
          icon={<Bell className="h-4 w-4" />}
        />
      ) : (
        <ul className="space-y-2">
          {all.map((n) => (
            <li
              key={`${n.kind}:${n.id}`}
              className={`surface-card bg-bg-surface p-3 ${
                isPollRow(n) ? "ring-1 ring-info-500/40" : ""
              }`}
            >
              <button
                onClick={() => setSelected(n)}
                className="w-full text-left"
              >
                <div className="flex items-center gap-2">
                  {isPollRow(n) ? (
                    <>
                      <Vote className="h-4 w-4 text-info-500" />
                      <span className="rounded bg-info-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-info-500">
                        Poll
                      </span>
                    </>
                  ) : n.kind === "alert" ? (
                    <Bell className="h-4 w-4" />
                  ) : (
                    <Megaphone className="h-4 w-4" />
                  )}
                  <span className="text-sm font-medium text-text-primary">
                    {n.title}
                  </span>
                </div>
                <p className="mt-1 text-sm text-text-secondary line-clamp-2">
                  {n.body}
                </p>
                {n.createdAt && (
                  <p className="mt-1 text-xs text-text-muted">
                    {fmtDateTime(n.createdAt)}
                  </p>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <NotificationModal n={selected} onClose={() => setSelected(null)} />
      )}      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}

export default function StudentNotificationsPage() {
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
