"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  WifiOff,
  Wifi,
  DoorOpen,
  Bell,
  ShieldAlert,
} from "lucide-react";
import { useGlass } from "@/context/GlassContext";
import { useAuthStore, useHasHydrated } from "@/stores/authStore";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import type { AlertPayload } from "@/lib/gate-realtime-types";
import { formatTime, displayId } from "@/lib/utils";

/**
 * LiveActivityFeed — a compact "Live" feed of relevant events sourced from
 * the GateMonitorWS live channel (via useGlass). Renders gate status
 * changes and alerts filtered to the user's scope (the operator's own gate
 * when they have one, otherwise campus-wide). Falls back to a static
 * empty list when the socket is disconnected.
 */

interface FeedEvent {
  id: string;
  kind: "gate" | "alert";
  title: string;
  detail?: string;
  severity?: AlertPayload["severity"];
  timestamp: number;
  gateId?: string;
}

const MAX_FEED = 12;

const SEVERITY_CLASS: Record<string, string> = {
  info: "bg-action-info/10 text-action-info",
  warning: "bg-action-warning/10 text-action-warning",
  critical: "bg-action-danger/10 text-action-danger",
};

export interface LiveActivityFeedProps {
  /** Optional embedded view (no wrapper card). Default: wrapped in a card. */
  compact?: boolean;
  /** Max events to keep in the feed. Default 12. */
  limit?: number;
}

export function LiveActivityFeed({ compact = false, limit = MAX_FEED }: LiveActivityFeedProps) {
  const hasHydrated = useHasHydrated();
  const user = useAuthStore((s) => s.user);
  const {
    wsConnected,
    wsReconnecting,
    wsTransportExhausted,
    cards,
    activeAlerts,
  } = useGlass();

  const [events, setEvents] = useState<FeedEvent[]>([]);
  const prevCardsRef = useRef<Map<string, string>>(new Map());

  // Ingest gate status changes into the feed (scoped to the user's gate).
  useEffect(() => {
    if (!hasHydrated) return;
    const prev = prevCardsRef.current;
    const additions: FeedEvent[] = [];
    for (const card of cards) {
      const prevStatus = prev.get(card.gateId);
      const isInScope =
        !user?.gateId || card.gateId === user.gateId;
      if (isInScope) {
        if (prevStatus && prevStatus !== card.status && card.status !== "idle") {
          additions.push({
            id: `gate-${card.gateId}-${card.lastUpdate}`,
            kind: "gate",
            gateId: card.gateId,
            title: `${card.name}`,
            detail: `Status: ${card.status.toUpperCase()}`,
            timestamp: card.lastUpdate,
          });
        }
      }
      prev.set(card.gateId, card.status);
    }
    if (additions.length > 0) {
      setEvents((old) => [...additions, ...old].slice(0, limit));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, hasHydrated, limit]);

  // Ingest live alerts into the feed.
  useEffect(() => {
    if (!hasHydrated) return;
    const additions = activeAlerts.map((a: AlertPayload) => ({
      id: `alert-${a.timestamp}-${a.gateId}`,
      kind: "alert" as const,
      gateId: a.gateId,
      title: a.message,
      detail: `${displayId(a.gateId, "gate")} · ${a.severity}`,
      severity: a.severity,
      timestamp: a.timestamp,
    }));
    if (additions.length > 0) {
      setEvents((old) => {
        const seen = new Set(old.map((e) => e.id));
        const fresh = additions.filter((e) => !seen.has(e.id));
        return [...fresh, ...old].slice(0, limit);
      });
    }
     
  }, [activeAlerts, hasHydrated, limit]);

  const offline = !wsConnected && (wsTransportExhausted || !wsReconnecting);

  const feed = (
    <div className="min-w-0">
      {/* Status header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="h-4 w-4 text-action-primary shrink-0" />
          <h3 className="text-sm font-semibold text-text-primary truncate">
            Live Activity
          </h3>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium shrink-0 ${
            offline
              ? "bg-action-danger/10 text-action-danger"
              : "bg-action-primary/10 text-action-primary"
          }`}
        >
          {offline ? (
            <WifiOff className="size-3.5" />
          ) : (
            <Wifi className="size-3.5" />
          )}
          {offline ? "Offline" : wsReconnecting ? "Reconnecting…" : "Live"}
        </span>
      </div>

      {offline ? (
        /* Static empty list when the socket is disconnected */
        <div className="surface-card bg-bg-elevated p-6 text-center">
          <DoorOpen className="mx-auto size-6 text-text-muted" />
          <p className="mt-2 text-xs text-text-muted">
            Live feed disconnected — showing last known events.
          </p>
        </div>
      ) : events.length === 0 ? (
        <div className="surface-card bg-bg-elevated p-6 text-center">
          <Bell className="mx-auto size-6 text-text-muted" />
          <p className="mt-2 text-xs text-text-muted">
            No live events yet. Gate status changes and alerts will appear here.
          </p>
        </div>
      ) : (
        <ul className="space-y-2 max-h-96 overflow-y-auto pr-1">
          {events.map((e) => {
            const isGate = e.kind === "gate";
            return (
              <li
                key={e.id}
                className={`flex items-start gap-3 rounded-lg border p-3 ${
                  isGate
                    ? "border-action-danger/30 bg-action-danger/5"
                    : "border-border bg-bg-surface"
                }`}
              >
                {isGate ? (
                  <Link
                    href={`/admin/gates/${e.gateId}`}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <DoorOpen className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <span
                    className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md ${
                      e.severity
                        ? SEVERITY_CLASS[e.severity] ?? SEVERITY_CLASS.info
                        : "bg-action-warning/10 text-action-warning"
                    }`}
                  >
                    {e.severity === "critical" ? <ShieldAlert className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-text-primary truncate">
                    {e.title}
                  </p>
                  {e.detail ? (
                    <p className="text-xs text-text-muted truncate">{e.detail}</p>
                  ) : null}
                </div>
                <span className="shrink-0 text-xs text-text-muted">
                  {formatTime(new Date(e.timestamp).toISOString())}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  );

  if (compact) {
    return <WidgetBoundary title="Live Activity">{feed}</WidgetBoundary>;
  }

  return (
    <WidgetBoundary title="Live Activity">
      <div className="surface-card bg-bg-surface/40 p-4 sm:p-5">
        {feed}
      </div>
    </WidgetBoundary>
  );
}

export default LiveActivityFeed;
