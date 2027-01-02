// src/lib/studio/studioEventPublishers.ts
// ─────────────────────────────────────────────────────────────────────────────
// Phase 3 — Studio event publishers.
//
// Phase 2 left 5 of 6 canonical Studio event types with NO publisher: the SSE
// stream could only ever emit `brainstorm.board.updated`. This module wires
// the remaining types to their REAL production sources:
//
//   · knowledge.gap.recorded  ← agent abstention clustering (group chat + the
//                                dev harness) and the KNOWLEDGE_GAP_CARD
//                                domain_outbox kind relayed by outbox-relay.
//   · mission.created         ← /api/sysadmin/autopilot create-mission.
//
// The mapping is a PURE function (outbox event_type → StudioEvent) so it is
// unit-testable without a database. Types with no real write source in this
// codebase (agent.manifest.updated, policy.verification.failed,
// system.health.changed) are intentionally NOT fabricated — see
// `DORMANT_STUDIO_EVENT_TYPES`. A missing event is honest; a fake one is not.
//
// An event is a notification that a read model may be stale. It is NOT an
// authorization to execute anything.
// ─────────────────────────────────────────────────────────────────────────────
import type { StudioEvent, StudioEventType } from "./events";
import { STUDIO_EVENT_SCHEMA_VERSION } from "./events";

/**
 * Canonical Studio event types that have NO real write source in this codebase.
 * `agent_manifests` and `policy_verification_runs` are read-only here (seeds /
 * external CI populate them); `system.health.changed` is derived in the
 * Reliability Center, not emitted by a mutation. We surface them as dormant so
 * the UI can label them honestly instead of pretending they are live.
 */
export const DORMANT_STUDIO_EVENT_TYPES: readonly StudioEventType[] = [
  "agent.manifest.updated",
  "policy.verification.failed",
  "system.health.changed",
];

export function isDormantStudioEventType(type: string): boolean {
  return (DORMANT_STUDIO_EVENT_TYPES as readonly string[]).includes(type);
}

/**
 * Map a `domain_outbox` event_type to a Studio event, or null when the kind is
 * not studio-relevant. Pure: no DB, no side effects.
 *
 * Current studio-relevant outbox kinds:
 *   KNOWLEDGE_GAP_CARD → knowledge.gap.recorded (a gap card was recorded)
 *   KB_CONFIRMED       → knowledge.gap.recorded (a gap was resolved/confirmed;
 *                        consumers re-fetch the knowledge graph either way)
 */
export function studioEventFromOutbox(
  eventType: string,
  payload: Record<string, unknown>,
  outboxId: string,
): StudioEvent | null {
  switch (eventType) {
    case "KNOWLEDGE_GAP_CARD":
    case "KB_CONFIRMED":
      return {
        id: outboxId,
        type: "knowledge.gap.recorded",
        schemaVersion: STUDIO_EVENT_SCHEMA_VERSION,
        timestamp: new Date().toISOString(),
        source: `outbox:${eventType}`,
        entityId:
          (typeof payload.clusterId === "string" && payload.clusterId) ||
          (typeof payload.confirmedKnowledgeId === "string" && payload.confirmedKnowledgeId) ||
          null,
        correlationId: null,
        payload,
        provenance: "domain_outbox",
      };
    default:
      return null;
  }
}

/**
 * Build the dedup key for a studio event. Uses the outbox id when present so a
 * relayed event is recorded exactly once; otherwise the caller supplies a
 * content key.
 */
export function studioDedupKey(event: StudioEvent, fallback: string): string {
  return event.id || fallback;
}
