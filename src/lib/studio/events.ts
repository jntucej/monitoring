// src/lib/studio/events.ts
// ─────────────────────────────────────────────────────────────────────────────
// Workstream C — Canonical Studio event contract.
//
// Every Studio event is a *notification* that a read model may now be stale;
// it is NOT an authorization to execute an action. Consumers invalidate the
// relevant cache and re-fetch through the existing studioClient (which is
// auth-gated). Events never carry a mutation.
//
// Idempotency: the event `id` (server event id) is the dedup key. The
// consumer dedup helper `shouldApplyEvent` drops an event whose id was already
// seen or whose sequence is older than the last applied one (out-of-order).
// ─────────────────────────────────────────────────────────────────────────────

export const STUDIO_EVENT_SCHEMA_VERSION = 1 as const;

export type StudioEventType =
  | "agent.manifest.updated"
  | "mission.created"
  | "policy.verification.failed"
  | "knowledge.gap.recorded"
  | "brainstorm.board.updated"
  | "system.health.changed";

export const STUDIO_EVENT_TYPES: readonly StudioEventType[] = [
  "agent.manifest.updated",
  "mission.created",
  "policy.verification.failed",
  "knowledge.gap.recorded",
  "brainstorm.board.updated",
  "system.health.changed",
];

export interface StudioEvent {
  /** Server-assigned event id (dedup key). */
  id: string;
  type: StudioEventType;
  /** Contract version — consumers reject unknown major versions. */
  schemaVersion: number;
  /** ISO-8601 event time. */
  timestamp: string;
  /** Who/what produced it (user id, outbox relay, or system). */
  source: string;
  /** The entity this event is about (agent key, mission id, run id, …). */
  entityId: string | null;
  /** Free-form correlation id for cross-referencing (optional). */
  correlationId: string | null;
  /** Opaque payload — consumers must not treat it as executable input. */
  payload: Record<string, unknown>;
  /** Where the event was observed (outbox relay, SSE, in-app). */
  provenance: string;
}

/**
 * In-memory idempotency guard for a single client session. The consumer keeps
 * the set of applied event ids + the highest monotonic sequence it has seen.
 * A duplicate id, or an event whose sequence is <= the last applied, is a no-op.
 */
export class EventDedup {
  private readonly seen = new Set<string>();
  private lastSeq = 0;

  /** Returns true when the event is new and should be applied. */
  shouldApply(event: StudioEvent, seq?: number): boolean {
    if (this.seen.has(event.id)) return false;
    // Drop an out-of-order event: a sequence at or below the high-water mark is
    // stale (the SSE ring id is monotonic per key).
    if (seq !== undefined && seq !== null && seq <= this.lastSeq) return false;
    this.seen.add(event.id);
    if (seq !== undefined) this.lastSeq = Math.max(this.lastSeq, seq);
    return true;
  }

  reset(): void {
    this.seen.clear();
    this.lastSeq = 0;
  }
}

export function isStudioEventType(value: string): value is StudioEventType {
  return (STUDIO_EVENT_TYPES as readonly string[]).includes(value);
}
