"use client";

/**
 * useNotificationInbox — shared data + read-state engine for the notification
 * inbox components (NotificationCenter, OperatorNotifications).
 *
 * One source of truth for:
 *  - merging server notification rows with derived permission/alert rows,
 *  - resolving unread state (server `readAt` for persisted rows, local store
 *    for derived rows, plus in-flight optimistic overrides),
 *  - persisting read/unread + mark-all-read to the API with rollback and
 *    toast confirmation on success or failure,
 *  - distinguishing a genuinely empty inbox from a failed load.
 */

import { useCallback, useMemo, useState } from "react";
import { useAuthStore, useHasHydrated } from "@/stores/authStore";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import {
  useNotificationStore,
  deriveNotifications,
  type NotificationItem,
  type NotificationUrgency,
} from "@/stores/notificationStore";
import { useOptionalToast } from "@/components/ui/toast";
import { getAuthHeaders } from "@/lib/utils";

interface NotificationsResponse {
  success: boolean;
  data?: Array<Record<string, unknown>>;
}

interface AlertsResponse {
  success: boolean;
  data?: Array<Record<string, unknown>>;
}

/**
 * Roles that the /api/notifications route actually serves (see its
 * requiredRole gate). For all other roles the endpoint returns 403, so the
 * component derives its content from /api/permissions (pending + overdue)
 * and /api/alerts instead.
 */
export const NOTIF_ROUTE_ROLES = new Set([
  "admin", "sysadmin", "parent", "student", "guardian",
  "operator", "supervisor", "vice_principal", "principal", "hod",
  "staff", "faculty", "caretaker", "deputy_warden", "hostel_manager",
]);

const URGENCY_ORDER: NotificationUrgency[] = ["urgent", "overdue", "approval", "info"];

function normalizeReadAt(row: Record<string, unknown>): string | null {
  const value = row.readAt ?? row.read_at ?? null;
  return typeof value === "string" ? value : null;
}

function hasOwn(obj: Record<string, boolean>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

export interface UseNotificationInboxOptions {
  pollMs?: number;
}

export interface NotificationInbox {
  role: string | null;
  items: NotificationItem[];
  groups: Record<NotificationUrgency, NotificationItem[]>;
  unreadCount: number;
  totalCount: number;
  loading: boolean;
  /** Blocking error when nothing could be loaded — never show a false empty state. */
  error: string | null;
  /** A source failed but other items are already available. */
  partialError: string | null;
  refresh: () => Promise<void>;
  isRead: (item: NotificationItem) => boolean;
  markRead: (item: NotificationItem, read: boolean) => Promise<void>;
  markAllRead: () => Promise<void>;
}

export function useNotificationInbox(
  options: UseNotificationInboxOptions = {}
): NotificationInbox {
  const { pollMs = 30_000 } = options;
  const hasHydrated = useHasHydrated();
  const user = useAuthStore((s) => s.user);
  const role = user?.role ?? null;
  const toast = useOptionalToast();

  // Primary source: /api/notifications — only served to these roles.
  const notifUrl = useMemo(() => {
    if (!hasHydrated || !user?.id || !role) return null;
    if (!NOTIF_ROUTE_ROLES.has(role)) return null;
    return `/api/notifications?type=${encodeURIComponent(role)}&id=${encodeURIComponent(user.id)}`;
  }, [hasHydrated, user?.id, role]);

  const {
    data: notifData,
    loading: notifLoading,
    error: notifError,
    refresh: refreshNotif,
  } = useApiResource<NotificationsResponse>(notifUrl, {
    enabled: hasHydrated && !!notifUrl,
    ttlMs: 15_000,
  });

  // Fallback / derived source: /api/permissions (all roles get a scoped view)
  const permissionsUrl = useMemo(() => {
    if (!hasHydrated || !role) return null;
    return `/api/permissions?status=PENDING`;
  }, [hasHydrated, role]);

  const {
    data: permissionsData,
    loading: permissionsLoading,
    error: permissionsError,
    refresh: refreshPermissions,
  } = useApiResource<{ success: boolean; data: Array<Record<string, unknown>> }>(
    permissionsUrl,
    { enabled: hasHydrated && !!permissionsUrl, ttlMs: 15_000 }
  );

  // Secondary source: /api/alerts (for privileged roles that have access)
  const alertsUrl = useMemo(() => {
    if (!hasHydrated || !role) return null;
    const privileged = ["admin", "sysadmin", "principal", "supervisor"].includes(role);
    return privileged ? "/api/alerts?resolved=false" : null;
  }, [hasHydrated, role]);

  const {
    data: alertsData,
    loading: alertsLoading,
    error: alertsError,
    refresh: refreshAlerts,
  } = useApiResource<AlertsResponse>(alertsUrl, {
    enabled: hasHydrated && !!alertsUrl,
    ttlMs: 15_000,
  });

  usePolling(async () => {
    if (notifUrl) await refreshNotif();
    if (permissionsUrl) await refreshPermissions();
    if (alertsUrl) await refreshAlerts();
  }, { intervalMs: pollMs, enabled: hasHydrated });

  const refresh = useCallback(async () => {
    await Promise.all([
      notifUrl ? refreshNotif() : Promise.resolve(),
      permissionsUrl ? refreshPermissions() : Promise.resolve(),
      alertsUrl ? refreshAlerts() : Promise.resolve(),
    ]);
  }, [notifUrl, permissionsUrl, alertsUrl, refreshNotif, refreshPermissions, refreshAlerts]);

  // Merge notifications + derived permissions + derived alerts into one list.
  const items = useMemo<NotificationItem[]>(() => {
    const notifRows = notifData?.data ?? null;
    const permissionRows = permissionsData?.data ?? null;
    const alertRows = alertsData?.data ?? null;
    const derived = deriveNotifications(permissionRows, alertRows);

    if (!Array.isArray(notifRows) || notifRows.length === 0) return derived;

    // Map raw notification rows onto the urgency buckets. Preserve every raw
    // row (not only ticket-bearing ones) so info/policy notices are not lost.
    const notifItems: NotificationItem[] = notifRows.map((row, idx) => {
      const type = String(row.type ?? "info");
      const urgency: NotificationUrgency =
        type === "permission_pending" || type === "permission"
          ? "approval"
          : type === "overdue" || type === "emergency"
          ? "urgent"
          : "info";
      const rawId = row.id != null ? String(row.id) : null;
      return {
        id: `notif-${rawId ?? `${type}-${idx}`}`,
        serverId: rawId ?? undefined,
        urgency,
        type, // the registry type — drives the inline action buttons
        title: String(row.title ?? row.type ?? "Notification"),
        message: row.message ? String(row.message) : undefined,
        createdAt: row.created_at ? String(row.created_at) : undefined,
        ticketNumber: row.ticket_number ? String(row.ticket_number) : undefined,
        readAt: normalizeReadAt(row),
      };
    });

    // De-dupe: derived permission rows already cover the same tickets.
    const derivedTickets = new Set(derived.map((d) => d.ticketNumber).filter(Boolean));
    const uniqueNotifItems = notifItems.filter(
      (n) => !n.ticketNumber || !derivedTickets.has(n.ticketNumber)
    );
    return [...derived, ...uniqueNotifItems];
  }, [notifData, permissionsData, alertsData]);

  const [readOverrides, setReadOverrides] = useState<Record<string, boolean>>({});
  const readIds = useNotificationStore((s) => s.readIds);
  const markReadLocal = useNotificationStore((s) => s.markRead);
  const unmarkReadLocal = useNotificationStore((s) => s.unmarkRead);

  const checkRead = useCallback(
    (item: NotificationItem): boolean => {
      if (hasOwn(readOverrides, item.id)) return readOverrides[item.id];
      if (item.serverId) return Boolean(item.readAt);
      return readIds.includes(item.id);
    },
    [readOverrides, readIds]
  );

  const isRead = useCallback((item: NotificationItem) => checkRead(item), [checkRead]);

  const markRead = useCallback(
    async (item: NotificationItem, read: boolean): Promise<void> => {
      if (checkRead(item) === read) return;

      const hadOverride = hasOwn(readOverrides, item.id);
      const previousOverride = hadOverride ? readOverrides[item.id] : undefined;

      if (!item.serverId) {
        if (read) markReadLocal(item.id);
        else unmarkReadLocal(item.id);
        toast?.addToast({
          message: read ? "Marked as read." : "Marked as unread.",
          variant: "success",
        });
        return;
      }

      // Optimistic update for server-backed rows.
      setReadOverrides((prev) => ({ ...prev, [item.id]: read }));
      try {
        const res = await fetch(`/api/notifications/${encodeURIComponent(item.serverId)}`, {
          method: "PATCH",
          headers: getAuthHeaders(),
          body: JSON.stringify({ read }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        toast?.addToast({
          message: read ? "Marked as read." : "Marked as unread.",
          variant: "success",
        });
        // Invalidate the cached inbox so the unread count and row state
        // re-sync with the server immediately (previously stale until TTL).
        if (typeof invalidateApiCache === "function") invalidateApiCache("/api/notifications");
      } catch {
        setReadOverrides((prev) => {
          const next = { ...prev };
          if (hadOverride) next[item.id] = previousOverride as boolean;
          else delete next[item.id];
          return next;
        });
        toast?.addToast({
          message: `Could not mark the notification ${read ? "read" : "unread"}. Please try again.`,
          variant: "error",
        });
      }
    },
    [checkRead, readOverrides, markReadLocal, unmarkReadLocal, toast]
  );

  const markAllRead = useCallback(async (): Promise<void> => {
    const unread = items.filter((item) => !checkRead(item));
    if (unread.length === 0) return;

    const serverUnread = unread.filter((item) => item.serverId);
    const derivedUnread = unread.filter((item) => !item.serverId);

    const previousOverrides = readOverrides;
    const previousReadIds = useNotificationStore.getState().readIds;

    // Optimistic local update.
    if (serverUnread.length > 0) {
      setReadOverrides((prev) => {
        const next = { ...prev };
        for (const item of serverUnread) next[item.id] = true;
        return next;
      });
    }
    for (const item of derivedUnread) markReadLocal(item.id);

    try {
      if (serverUnread.length > 0) {
        const res = await fetch("/api/notifications/read-all", {
          method: "POST",
          headers: getAuthHeaders(),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        invalidateApiCache("/api/notifications");
      }
      toast?.addToast({
        message: `Marked ${unread.length} notification${unread.length === 1 ? "" : "s"} as read.`,
        variant: "success",
      });
    } catch {
      // Roll back both the server-row overrides and the local derived state.
      setReadOverrides(previousOverrides);
      useNotificationStore.getState().setReadIds(previousReadIds);
      toast?.addToast({
        message: "Could not mark notifications as read. Please try again.",
        variant: "error",
      });
    }
  }, [items, checkRead, readOverrides, markReadLocal, toast]);

  const groups = useMemo(() => {
    const byUrgency: Record<NotificationUrgency, NotificationItem[]> = {
      urgent: [],
      overdue: [],
      approval: [],
      info: [],
    };
    for (const item of items) {
      byUrgency[item.urgency]?.push(item);
    }
    for (const key of URGENCY_ORDER) {
      byUrgency[key] = byUrgency[key].sort((a, b) => {
        const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return bTime - aTime;
      });
    }
    return byUrgency;
  }, [items]);

  const unreadCount = useMemo(
    () => items.filter((item) => !checkRead(item)).length,
    [items, checkRead]
  );

  const sourceErrors = [
    notifUrl ? notifError : null,
    permissionsUrl ? permissionsError : null,
    alertsUrl ? alertsError : null,
  ].filter((e): e is string => Boolean(e));
  const firstError = sourceErrors[0] ?? null;
  const error = items.length === 0 ? firstError : null;
  const partialError = items.length > 0 ? firstError : null;
  const loading = notifLoading || permissionsLoading || alertsLoading;

  return {
    role,
    items,
    groups,
    unreadCount,
    totalCount: items.length,
    loading,
    error,
    partialError,
    refresh,
    isRead,
    markRead,
    markAllRead,
  };
}

export default useNotificationInbox;
