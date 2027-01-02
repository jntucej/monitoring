// src/components/cejos/studio/hooks/useStudioEvents.ts
// ─────────────────────────────────────────────────────────────────────────────
// Workstream C — client-side cross-workspace event coordination.
//
// `useStudioEvents` opens the existing SSE stream (/api/sysadmin/studio-events)
// and dispatches typed events to interested hooks. Each consumer registers a
// handler for a specific event type and, when it fires, re-fetches through the
// auth-gated data hooks (studioClient). Events are deduplicated (idempotent)
// via the EventDedup guard so a reconnect replay is a no-op.
//
// No new broker: this consumes the ring-buffer SSE route from Phase 1/2.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useEffect, useRef } from "react";
import { EventDedup, isStudioEventType, type StudioEvent, type StudioEventType } from "@/lib/studio/events";

export type StudioEventHandlers = Partial<Record<StudioEventType, (evt: StudioEvent) => void>>;

/**
 * Subscribe to the Studio event stream. Pass a subset of handlers for the
 * event types a workspace cares about. Returns nothing; the effect wires the
 * EventSource and cleans up on unmount.
 *
 * Returns the shared dedup guard so callers can inspect last-seen sequence.
 */
export function useStudioEvents(handlers: StudioEventHandlers, enabled = true): EventDedup {
  const dedupRef = useRef<EventDedup>(new EventDedup());
  // Keep the latest handlers in a ref (updated in an effect, not during render)
  // so re-renders don't reopen the stream.
  const handlersRef = useRef(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;
    const dedup = dedupRef.current;

    const source = new EventSource("/api/sysadmin/studio-events", { withCredentials: true });

    const onEvent = (raw: MessageEvent) => {
      let evt: StudioEvent;
      try {
        evt = JSON.parse(raw.data) as StudioEvent;
      } catch {
        return; // malformed frame — drop, never crash
      }
      if (!isStudioEventType(evt.type)) return;
      // Idempotent: skip duplicates / out-of-order (the SSE ring id is the seq).
      const seq = Number(raw.lastEventId ?? evt.id);
      if (!dedup.shouldApply(evt, Number.isFinite(seq) ? seq : undefined)) return;
      handlersRef.current[evt.type]?.(evt);
    };

    // Capture the keys we actually subscribe to, so cleanup removes exactly
    // those listeners even if the caller's handler object changed in between
    // (removing by a later, different key set would leak listeners).
    const subscribedTypes = Object.keys(handlersRef.current) as StudioEventType[];
    for (const type of subscribedTypes) {
      source.addEventListener(type, onEvent as EventListener);
    }

    source.addEventListener("error", () => {
      // EventSource auto-reconnects with Last-Event-ID; the ring buffer replays
      // the gap. Nothing to do here.
    });

    return () => {
      for (const type of subscribedTypes) {
        source.removeEventListener(type, onEvent as EventListener);
      }
      source.close();
    };
  }, [enabled]);

  // The guard is created once and never reassigned; returning it during render
  // is safe. (The react-hooks/refs rule is conservative here — this ref is a
  // stable object, not a mutable DOM/ref read.)
  // eslint-disable-next-line react-hooks/refs
  return dedupRef.current;
}
