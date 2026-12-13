/**
 * Typed domain-event bus for the identity module.
 *
 * Small, dependency-free pub/sub. The frontend Zustand store subscribes and
 * re-renders on domain events. The future production backend owns
 * authoritative event persistence; this is the in-process UI bridge.
 *
 * Not window events. Not a global store. Just a typed signal.
 */

import type { IdentityEvent } from "./types";

type Listener = (event: IdentityEvent) => void;

const listeners = new Map<string, Set<Listener>>();
const allListeners = new Set<Listener>();
const correlationCounter = new Map<string, number>();

/** Publish a domain event to all subscribers of that event type. */
export function publish(event: IdentityEvent): void {
  const set = listeners.get(event.eventType);
  if (set && set.size > 0) {
    for (const fn of set) {
      try {
        fn(event);
      } catch {
        // A subscriber error must never block other subscribers or the caller.
      }
    }
  }
  for (const fn of allListeners) {
    try {
      fn(event);
    } catch {
      // Same isolation for wildcard subscribers.
    }
  }
}

/** Subscribe to a specific event type. Returns an unsubscribe function. */
export function subscribe(eventType: IdentityEvent["eventType"], fn: Listener): () => void {
  if (!listeners.has(eventType)) listeners.set(eventType, new Set());
  listeners.get(eventType)!.add(fn);
  return () => {
    listeners.get(eventType)?.delete(fn);
  };
}

/** Subscribe to every identity event, including types registered later. */
export function subscribeAll(fn: Listener): () => void {
  allListeners.add(fn);
  return () => {
    allListeners.delete(fn);
  };
}

/** Generate a stable correlation id for a logical operation. */
export function nextCorrelationId(prefix: string): string {
  const n = correlationCounter.get(prefix) ?? 0;
  correlationCounter.set(prefix, n + 1);
  return `${prefix}-${Date.now().toString(36)}-${n}`;
}

/** Reset the bus (tests only). */
export function __resetBus(): void {
  listeners.clear();
  allListeners.clear();
  correlationCounter.clear();
}
