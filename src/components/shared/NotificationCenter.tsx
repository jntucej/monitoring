"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Check,
  CheckCheck,
  RefreshCw,
  Undo2,
  X,
  Loader2,
} from "lucide-react";
import { getTimeAgo } from "@/lib/utils";
import type { NotificationItem, NotificationUrgency } from "@/stores/notificationStore";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { getNotificationActions } from "@/lib/notifications/actions";
import { NotificationActionButtons } from "@/components/shared/notifications/NotificationActionButtons";
import { useNotificationInbox } from "@/hooks/useNotificationInbox";

/**
 * NotificationCenter — a notification dropdown / inbox that groups alerts
 * by urgency (urgent / approval / info / overdue).
 *
 * Data source: /api/notifications (primary, via useNotificationInbox) plus
 * /api/alerts and /api/permissions (derived buckets). Server-backed rows
 * persist read/unread state through PATCH /api/notifications/[id] and
 * POST /api/notifications/read-all; derived rows persist in the local
 * notification store. Unread/total counts are derived from the same list.
 */

const URGENCY_META: Record<NotificationUrgency, { label: string; icon: React.ComponentType<{ className?: string }>; accent: string }> = {
  urgent: { label: "Urgent", icon: AlertTriangle, accent: "text-action-danger" },
  approval: { label: "Approval", icon: CheckCircle2, accent: "text-action-primary" },
  overdue: { label: "Overdue", icon: Clock, accent: "text-action-warning" },
  info: { label: "Info", icon: Info, accent: "text-action-info" },
};

const URGENCY_ORDER: NotificationUrgency[] = ["urgent", "overdue", "approval", "info"];

export interface NotificationCenterProps {
  /** Optional embedded view (no wrapper card). Default: wrapped in a card. */
  compact?: boolean;
  /** Poll interval in ms. Default 30s. */
  pollMs?: number;
  /** Whether the dropdown is controlled externally. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function NotificationCenter({
  compact = false,
  pollMs = 30_000,
  open: controlledOpen,
  onOpenChange,
}: NotificationCenterProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = useCallback(
    (v: boolean) => {
      setInternalOpen(v);
      onOpenChange?.(v);
    },
    [onOpenChange]
  );

  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const {
    items,
    groups,
    unreadCount,
    totalCount,
    loading,
    error,
    partialError,
    refresh,
    isRead,
    markRead,
    markAllRead,
  } = useNotificationInbox({ pollMs });

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [isOpen, setOpen]);

  const handleMarkRead = useCallback(
    (item: NotificationItem) => {
      if (!isRead(item)) void markRead(item, true);
    },
    [isRead, markRead]
  );

  const handleMarkAllRead = useCallback(() => {
    void markAllRead();
  }, [markAllRead]);

  const badge = (
    <span className="relative flex size-5 items-center justify-center rounded-xl border border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated transition-colors">
      <Bell className="h-5 w-5" />
      {unreadCount > 0 && (
        <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-action-danger px-1 text-xs font-bold text-white shadow-sm">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </span>
  );

  const inner = (
    <div ref={dropdownRef} className="relative min-w-3">
      <button
        type="button"
        onClick={() => setOpen(!isOpen)}
        aria-label={`Notifications (${unreadCount} unread)`}
        className="block"
      >
        {badge}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-[320px] sm:w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-bg-surface shadow-2xl backdrop-blur-xl z-50 overflow-hidden flex flex-col max-h-[80vh]">
          {/* Header */}
          <div className="surface-card flex items-center justify-between gap-2 p-3">
            <div className="flex items-center gap-2 min-w-3">
              <Bell className="h-5 w-5 text-action-primary shrink-0" />
              <div className="min-w-0">
                <span className="block text-sm font-semibold text-text-primary">Notifications</span>
                <span className="block text-[11px] text-text-muted">
                  {unreadCount} unread · {totalCount} total
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="surface-card inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-action-primary hover:bg-bg-elevated transition-colors"
                >
                  <CheckCheck className="size-3.5" /> Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="surface-card p-2 min-w-11 min-h-11 flex items-center justify-center text-text-muted hover:bg-bg-elevated hover:text-text-primary transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {partialError && items.length > 0 && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-bg-elevated px-3 py-2 text-xs text-text-muted">
                <span className="min-w-0 truncate">Some sources failed to refresh.</span>
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="inline-flex shrink-0 items-center gap-1 font-medium text-action-primary hover:underline"
                >
                  <RefreshCw className="size-3" /> Retry
                </button>
              </div>
            )}

            {loading && items.length === 0 ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-text-muted" />
              </div>
            ) : error && items.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
                <AlertTriangle className="size-5 text-action-danger" />
                <p className="text-xs font-medium text-text-primary">Could not load notifications</p>
                <p className="text-xs text-text-muted">{error}</p>
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="surface-card mt-1 inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-action-primary hover:bg-bg-elevated"
                >
                  <RefreshCw className="size-3" /> Retry
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <CheckCircle2 className="size-5 text-text-muted" />
                <p className="mt-2 text-xs text-text-muted">No notifications</p>
              </div>
            ) : (
              URGENCY_ORDER.map((urgency) => {
                const group = groups[urgency];
                if (group.length === 0) return null;
                const meta = URGENCY_META[urgency];
                return (
                  <div key={urgency}>
                    <div className="flex items-center gap-2 mb-2">
                      <meta.icon className={`h-3.5 w-3.5 ${meta.accent}`} />
                      <span className={`text-xs font-semibold uppercase tracking-wide ${meta.accent}`}>
                        {meta.label}
                      </span>
                      <span className="text-xs text-text-muted">({group.length})</span>
                    </div>
                    <div className="space-y-2">
                      {group.map((item) => {
                        const read = isRead(item);
                        const hasActions = item.type ? (getNotificationActions(item.type)?.actions?.length ?? 0) > 0 : false;
                        return (
                          <div
                            key={item.id}
                            className={`rounded-xl border p-3 ${
                              read
                                ? "border-border bg-bg-surface opacity-60"
                                : "border-border bg-bg-elevated"
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              <button
                                type="button"
                                onClick={() => handleMarkRead(item)}
                                className="flex min-w-0 flex-1 items-start gap-3 text-left"
                              >
                                <div className="min-w-3 flex-1">
                                  <p className="text-xs font-medium text-text-primary truncate">
                                    {item.title}
                                  </p>
                                  {item.message ? (
                                    <p className="mt-0.5 text-xs text-text-muted line-clamp-2">
                                      {item.message}
                                    </p>
                                  ) : null}
                                  {item.createdAt ? (
                                    <p className="mt-1 text-xs text-text-muted">
                                      {getTimeAgo(item.createdAt)}
                                    </p>
                                  ) : null}
                                </div>
                                {!read && (
                                  <span className="mt-1 h-3 w-3 shrink-0 rounded-full bg-action-primary" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => void markRead(item, !read)}
                                aria-label={read ? "Mark as unread" : "Mark as read"}
                                title={read ? "Mark as unread" : "Mark as read"}
                                className="surface-card shrink-0 p-1.5 text-text-muted transition-colors hover:bg-bg-elevated hover:text-action-primary"
                              >
                                {read ? <Undo2 className="size-3.5" /> : <Check className="size-3.5" />}
                              </button>
                            </div>
                            {hasActions && (
                              <NotificationActionButtons
                                notificationId={item.id}
                                type={item.type ?? ""}
                                className="mt-2"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (compact) {
    return <WidgetBoundary title="Notifications">{inner}</WidgetBoundary>;
  }

  return (
    <WidgetBoundary title="Notifications">
      <div className="surface-card bg-bg-surface/40 p-4 sm:p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-action-primary" />
            <h3 className="text-sm font-semibold text-text-primary">NotificationCenter</h3>
          </div>
          <span className="text-xs text-text-muted">
            {unreadCount} unread · {totalCount} total
          </span>
        </div>
        {inner}
      </div>
    </WidgetBoundary>
  );
}

export default NotificationCenter;
