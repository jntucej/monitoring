"use client";

// src/components/operator/shared/OperatorNotifications.tsx
// Operator-specific notification inbox built on the shared
// useNotificationInbox engine (server-persisted read state, rollback +
// toast confirmations, error/Retry, and entity inspection).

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
import { EntityInspector } from "@/components/shared/EntityInspector";
import { passTicketInspection, alertInspection, useRoleInspectorHost } from "@/components/shared/roleInspectors";
import { OperatorWidgetBoundary } from "./OperatorWidgetBoundary";
import { useNotificationInbox } from "@/hooks/useNotificationInbox";

/**
 * OperatorNotifications — a notification dropdown / inbox that groups alerts
 * by urgency (urgent / approval / info / overdue).
 *
 * Data source: /api/notifications (primary) plus /api/alerts and
 * /api/permissions (derived buckets). Server-backed rows persist read state
 * through the API; derived rows persist in the local notification store.
 */

const URGENCY_META: Record<NotificationUrgency, { label: string; icon: React.ComponentType<{ className?: string }>; accent: string }> = {
  urgent: { label: "Urgent", icon: AlertTriangle, accent: "text-action-danger" },
  approval: { label: "Approval", icon: CheckCircle2, accent: "text-action-primary" },
  overdue: { label: "Overdue", icon: Clock, accent: "text-action-warning" },
  info: { label: "Info", icon: Info, accent: "text-action-info" },
};

const URGENCY_ORDER: NotificationUrgency[] = ["urgent", "overdue", "approval", "info"];

export interface OperatorNotificationsProps {
  /** Optional embedded view (no wrapper card). Default: wrapped in a card. */
  compact?: boolean;
  /** Poll interval in ms. Default 30s. */
  pollMs?: number;
  /** Whether the dropdown is controlled externally. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function OperatorNotifications({
  compact = false,
  pollMs = 30_000,
  open: controlledOpen,
  onOpenChange,
}: OperatorNotificationsProps) {
  const { inspection, inspect, closeInspection } = useRoleInspectorHost();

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
    role,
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

  /**
   * Notification items that reference a real entity (a ticket or an alert)
   * open the standardized inspector instead of just marking read — the
   * quick-overview layer before navigating to the full detail. Items
   * without an entity reference keep their mark-read behavior only.
   */
  const handleItemActivate = useCallback(
    (item: NotificationItem) => {
      if (!isRead(item)) void markRead(item, true);
      if (item.ticketNumber) {
        inspect(
          passTicketInspection(
            {
              id: item.ticketNumber,
              ticket_number: item.ticketNumber,
              status: item.urgency === "overdue" ? "OVERDUE" : item.urgency === "urgent" ? "ESCALATED" : "PENDING",
              student: undefined,
            },
            { role },
          ),
        );
      } else if (item.urgency === "urgent" && (item.type === "alert" || /alert/i.test(item.type ?? "") || /alert/i.test(item.title))) {
        inspect(
          alertInspection({
            id: item.id,
            severity: item.urgency === "urgent" ? "critical" : "warning",
            title: item.title,
            timestamp: item.createdAt ?? new Date().toISOString(),
            resolved: false,
          }),
        );
      }
    },
    [inspect, isRead, markRead, role],
  );

  const handleMarkAllRead = useCallback(() => {
    void markAllRead();
  }, [markAllRead]);

  const badge = (
    <span className="surface-card relative flex size-11 items-center justify-center rounded-xl bg-bg-surface text-text-secondary transition-colors hover:bg-bg-elevated">
      <Bell className="size-5" aria-hidden="true" />
      {unreadCount > 0 && (
        <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-action-danger px-1 text-[10px] font-bold text-white shadow-sm">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </span>
  );

  const inner = (
    <div ref={dropdownRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen(!isOpen)}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={isOpen}
        className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        {badge}
      </button>

      {isOpen && (
        <div className="absolute right-0 z-50 mt-2 flex max-h-[min(80vh,32rem)] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-bg-surface shadow-2xl">
          {/* Header */}
          <div className="surface-card flex items-center justify-between gap-2 rounded-none border-x-0 border-t-0 p-3">
            <div className="flex min-w-0 items-center gap-2">
              <Bell className="size-5 shrink-0 text-action-primary" aria-hidden="true" />
              <div className="min-w-0">
                <span className="block truncate text-sm font-semibold text-text-primary">Notifications</span>
                <span className="block text-[11px] text-text-muted">
                  {unreadCount} unread · {totalCount} total
                </span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="surface-card inline-flex min-h-9 items-center gap-1 px-2 py-1 text-xs font-medium text-action-primary transition-colors hover:bg-bg-elevated"
                >
                  <CheckCheck className="size-3.5" aria-hidden="true" /> Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="surface-card inline-flex size-9 items-center justify-center text-text-muted transition-colors hover:bg-bg-elevated hover:text-text-primary"
              >
                <X className="size-4" aria-hidden="true" />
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
                <AlertTriangle className="size-5 text-action-danger" aria-hidden="true" />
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
                        const hasEntity = Boolean(item.ticketNumber || (item.urgency === "urgent" && /alert/i.test(item.title)));
                        return (
                          <div
                            key={item.id}
                            className={`flex items-start gap-2 rounded-xl border p-3 transition-colors ${
                              read
                                ? "border-border bg-bg-surface opacity-60"
                                : "border-border bg-bg-elevated hover:bg-bg-surface"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => (hasEntity ? handleItemActivate(item) : handleMarkRead(item))}
                              className="flex min-w-0 flex-1 items-start gap-3 text-left cursor-pointer"
                            >
                              <div className="min-w-0 flex-1">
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
    return (
      <OperatorWidgetBoundary title="OperatorNotifications">
        {inner}
        <EntityInspector inspection={inspection} onClose={closeInspection} />
      </OperatorWidgetBoundary>
    );
  }

  return (
    <OperatorWidgetBoundary title="OperatorNotifications">
      <div className="surface-card min-w-0 bg-bg-surface p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Bell className="size-4 shrink-0 text-action-primary" aria-hidden="true" />
            <h3 className="truncate text-sm font-semibold text-text-primary">Notifications</h3>
          </div>
          <span className="shrink-0 text-xs text-text-muted">
            {unreadCount} unread · {totalCount} total
          </span>
        </div>
        {inner}
      </div>
      <EntityInspector inspection={inspection} onClose={closeInspection} />
    </OperatorWidgetBoundary>
  );
}

export default OperatorNotifications;
