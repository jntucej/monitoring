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
import { Megaphone, Bell, X, Check, CheckCheck, ChevronDown, ChevronUp, Vote, RefreshCw, Undo2, AlertTriangle, Loader2 } from "lucide-react";
import type { Role } from "@/lib/types";
import { getAuthHeaders } from "@/lib/utils";
import { useOptionalToast } from "@/components/ui/toast";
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
  /** Alert read-state timestamp (`null` = unread). Announcements have none. */
  readAt?: string | null;
  /** class_poll.created payload: poll id for the deep-link. */
  data?: Record<string, unknown> | null;
};

function normalizeReadAt(row: NotificationRow): string | null {
  const value = row.readAt ?? row.read_at ?? null;
  return typeof value === "string" ? value : null;
}

function NotificationModal({
  n,
  read,
  onSetRead,
  onClose,
}: {
  n: MergedNotification;
  read: boolean;
  onSetRead: (read: boolean) => Promise<boolean>;
  onClose: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [justMarked, setJustMarked] = useState<boolean | null>(null);

  const handleSetRead = useCallback(
    async (next: boolean) => {
      if (busy) return;
      setBusy(true);
      const ok = await onSetRead(next);
      setBusy(false);
      if (ok) {
        setJustMarked(next);
        setTimeout(onClose, 600);
      }
    },
    [busy, onSetRead, onClose],
  );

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
          {n.kind === "announcement" ? (
            <span className="text-[11px] text-text-muted">
              Announcements are broadcast notices and don&apos;t track read state.
            </span>
          ) : justMarked !== null ? (
            <span className="inline-flex items-center gap-1 text-xs text-success-500">
              <Check className="h-3.5 w-3.5" />
              {justMarked ? "Marked as read" : "Marked as unread"}
            </span>
          ) : (
            <button
              onClick={() => void handleSetRead(!read)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : read ? (
                <Undo2 className="h-3.5 w-3.5" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              {read ? "Mark as unread" : "Mark as read"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Inner() {
  const isSakuga = useIsSakuga();
  const toast = useOptionalToast();
  const [showToast, setShowToast] = useState(false);
  const [selected, setSelected] = useState<MergedNotification | null>(null);
  // Optimistic read-state overrides for alert rows: key = alert id,
  // value = ISO timestamp when read, or null when marked unread.
  const [readOverrides, setReadOverrides] = useState<
    Record<string, string | null>
  >({});
  const {
    data: alertsData,
    loading: alertsLoading,
    error: alertsError,
    refresh: refreshAlerts,
  } = useApiResource<NotificationsPayload>("/api/notifications", {
    ttlMs: 30_000,
  });
  const alerts: NotificationsPayload = alertsData ?? { data: [] };
  const {
    data: ann,
    loading: annLoading,
    error: annError,
    refresh: refreshAnnouncements,
  } = useApiResource<AnnouncementsResponse>("/api/announcements/active", {
    ttlMs: 30_000,
  });

  // CR corner: poll notices (class_poll.created) float to the top with a
  // dedicated "Coordinator" badge so a CR who has a poll raised by anyone
  // (themselves, faculty, admin) sees it immediately.
  const pollNotices = alerts.data.filter((a) => a.type === "class_poll.created");

  const all: MergedNotification[] = [
    ...alerts.data.map((a) => ({
      kind: "alert" as const,
      id: a.id,
      type: a.type,
      title: a.title,
      body: a.message,
      createdAt: a.created_at,
      readAt: normalizeReadAt(a),
      data: a.data ?? null,
    })),
    ...(ann?.data ?? []).map((a) => ({
      kind: "announcement" as const,
      id: a.id,
      type: "",
      title: a.title,
      body: a.message,
      createdAt: a.created_at,
      readAt: null,
      data: null,
    })),
  ].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

  const isAlertRead = useCallback(
    (n: MergedNotification): boolean => {
      if (n.kind !== "alert") return true;
      if (Object.prototype.hasOwnProperty.call(readOverrides, n.id)) {
        return readOverrides[n.id] !== null;
      }
      return Boolean(n.readAt);
    },
    [readOverrides],
  );

  const unreadAlerts = alerts.data.filter(
    (a) =>
      !isAlertRead({
        kind: "alert",
        id: a.id,
        type: a.type,
        title: a.title,
        body: a.message,
        createdAt: a.created_at,
        readAt: normalizeReadAt(a),
      }),
  );
  const unreadCount = unreadAlerts.length;

  const setReadState = useCallback(
    async (n: MergedNotification, read: boolean): Promise<boolean> => {
      if (n.kind !== "alert") return false;
      const alreadyRead = isAlertRead(n);
      if (alreadyRead === read) return true;

      const key = n.id;
      const hadOverride = Object.prototype.hasOwnProperty.call(
        readOverrides,
        key,
      );
      const previousOverride = readOverrides[key];
      const optimistic = read ? new Date().toISOString() : null;

      setReadOverrides((prev) => ({ ...prev, [key]: optimistic }));

      try {
        const res = await fetch(`/api/notifications/${encodeURIComponent(n.id)}`, {
          method: "PATCH",
          headers: getAuthHeaders(),
          body: JSON.stringify({ read }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        toast?.addToast({
          message: read ? "Marked as read." : "Marked as unread.",
          variant: "success",
        });
        return true;
      } catch {
        setReadOverrides((prev) => {
          const next = { ...prev };
          if (hadOverride) next[key] = previousOverride;
          else delete next[key];
          return next;
        });
        toast?.addToast({
          message: `Could not mark the notification ${read ? "read" : "unread"}. Please try again.`,
          variant: "error",
        });
        return false;
      }
    },
    [isAlertRead, readOverrides, toast],
  );

  const handleMarkAllRead = useCallback(async () => {
    if (unreadAlerts.length === 0) return;
    const count = unreadAlerts.length;
    const previousOverrides = readOverrides;
    const ts = new Date().toISOString();

    setReadOverrides((prev) => {
      const next = { ...prev };
      for (const a of unreadAlerts) next[a.id] = ts;
      return next;
    });

    try {
      const res = await fetch("/api/notifications/read-all", {
        method: "POST",
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast?.addToast({
        message: `Marked ${count} notification${count === 1 ? "" : "s"} as read.`,
        variant: "success",
      });
    } catch {
      setReadOverrides(previousOverrides);
      toast?.addToast({
        message: "Could not mark notifications as read. Please try again.",
        variant: "error",
      });
    }
  }, [unreadAlerts, readOverrides, toast]);

  // Flash a sakuga-toast when there are unread alerts on first load
  const latestAlert = all[0];
  const isNewAlert =
    latestAlert?.createdAt &&
    new Date(latestAlert.createdAt).getTime() > Date.now() - 60_000;

  const isPollRow = (n: MergedNotification) => n.type === "class_poll.created";
  const isLoading = alertsLoading || annLoading;
  const loadError =
    all.length === 0 && (alertsError || annError)
      ? alertsError || annError
      : null;

  const retryAll = () => {
    void refreshAlerts();
    void refreshAnnouncements();
  };

  return (
    <div className="mx-auto max-w-2xl space-y-3 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-text-primary">
            Notifications
          </h1>
          <p className="text-xs text-text-muted">
            {unreadCount} unread alert{unreadCount === 1 ? "" : "s"} ·{" "}
            {all.length} total
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              className="surface-card inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-action-primary hover:bg-bg-elevated"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Mark all read
            </button>
          )}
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
            : unreadCount > 0
              ? `You have ${unreadCount} unread alert${unreadCount === 1 ? "" : "s"} and ${all.length - alerts.data.length} announcement${all.length - alerts.data.length === 1 ? "" : "s"}.`
              : all.length > 0
                ? `You have ${all.length} total notifications across alerts and announcements — all alerts are read.`
                : "All caught up! No notifications or announcements."
        }
        why="Priority alerts relate to curfew deadlines or gate passes; announcements broadcast department circulars; poll notices flag class polls raised by you, your CR, or faculty."
        primaryAction={{ label: "Curfew & Alerts", href: "/student/notifications/alerts" }}
        secondaryAction={{ label: "Announcements", href: "/student/notifications/announcements" }}
      />

      {/* Sakuga-VFX toast flash for new alerts */}
      {isSakuga && !!isNewAlert && (
        <sakuga-toast visible={showToast} onClose={() => setShowToast(false)}>
          {latestAlert!.title}
        </sakuga-toast>
      )}

      {isLoading && all.length === 0 ? (
        <div className="surface-card flex items-center justify-center gap-2 p-6 text-xs text-text-muted">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading notifications…
        </div>
      ) : loadError ? (
        <div className="surface-card flex flex-col items-center gap-2 p-6 text-center">
          <AlertTriangle className="h-5 w-5 text-action-danger" />
          <p className="text-sm font-medium text-text-primary">
            Could not load notifications
          </p>
          <p className="text-xs text-text-muted break-words max-w-full">
            {loadError}
          </p>
          <button
            type="button"
            onClick={retryAll}
            className="surface-card inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-action-primary hover:bg-bg-elevated"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      ) : all.length === 0 ? (
        <EmptyState
          title="Nothing here"
          description="You're all caught up."
          icon={<Bell className="h-4 w-4" />}
        />
      ) : (
        <ul className="space-y-2">
          {all.map((n) => {
            const read = isAlertRead(n);
            return (
              <Link key={`${n.kind}:${n.id}`} href={`/student/notifications/${encodeURIComponent(n.id ?? "")}`} className="block">
                <li
                  className={`surface-card flex items-start gap-2 bg-bg-surface p-3 ${
                    isPollRow(n) ? "ring-1 ring-info-500/40" : ""
                  } ${n.kind === "alert" && read ? "opacity-65" : ""}`}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelected(n);
                    }}
                    className="min-w-0 flex-1 text-left"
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
                    {n.kind === "alert" && !read && (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full bg-action-primary"
                        aria-label="Unread"
                      />
                    )}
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
                {n.kind === "alert" && (
                  <button
                    type="button"
                    onClick={() => void setReadState(n, !read)}
                    title={read ? "Mark as unread" : "Mark as read"}
                    aria-label={read ? "Mark as unread" : "Mark as read"}
                    className="surface-card shrink-0 p-1.5 text-text-muted transition-colors hover:bg-bg-elevated hover:text-action-primary"
                  >
                    {read ? (
                      <Undo2 className="h-3.5 w-3.5" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </li>
                </Link>
              );
          })}
        </ul>
      )}

      {selected && (
        <NotificationModal
          n={selected}
          read={isAlertRead(selected)}
          onSetRead={(read) => setReadState(selected, read)}
          onClose={() => setSelected(null)}
        />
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
