/**
 * tests/unit/studio-events.test.ts
 *
 * Workstream C — unified event contract + idempotent dedup.
 *
 * Verifies:
 *   · EventDedup drops a duplicate event id.
 *   · EventDedup drops an out-of-order (lower-sequence) event.
 *   · EventDedup applies a fresh event and tracks the running high-water mark.
 *   · isStudioEventType accepts all six canonical types and rejects unknowns.
 *   · The schema version is exported and stable (contract versioning).
 */
import { describe, it, expect } from "vitest";
import { EventDedup, isStudioEventType, STUDIO_EVENT_SCHEMA_VERSION, type StudioEvent } from "@/lib/studio/events";

function evt(id: string, type: StudioEvent["type"] = "policy.verification.failed"): StudioEvent {
  return {
    id,
    type,
    schemaVersion: STUDIO_EVENT_SCHEMA_VERSION,
    timestamp: "2027-01-02T10:00:00Z",
    source: "outbox",
    entityId: "run-1",
    correlationId: "c-1",
    payload: { runId: "run-1" },
    provenance: "domain_outbox",
  };
}

describe("EventDedup", () => {
  it("applies a first-seen event", () => {
    const d = new EventDedup();
    expect(d.shouldApply(evt("e1"), 1)).toBe(true);
  });

  it("drops a duplicate event id", () => {
    const d = new EventDedup();
    expect(d.shouldApply(evt("e1"), 1)).toBe(true);
    expect(d.shouldApply(evt("e1"), 1)).toBe(false);
  });

  it("drops an out-of-order (lower sequence) event even with a new id", () => {
    const d = new EventDedup();
    expect(d.shouldApply(evt("e2"), 5)).toBe(true); // high-water now 5
    expect(d.shouldApply(evt("e3"), 3)).toBe(false); // 3 < 5 → stale, dropped
  });

  it("applies a higher-sequence event and advances the high-water mark", () => {
    const d = new EventDedup();
    expect(d.shouldApply(evt("e1"), 1)).toBe(true);
    expect(d.shouldApply(evt("e2"), 2)).toBe(true);
    expect(d.shouldApply(evt("e3"), 3)).toBe(true);
  });

  it("reset() clears seen ids and the high-water mark", () => {
    const d = new EventDedup();
    d.shouldApply(evt("e1"), 9);
    d.reset();
    expect(d.shouldApply(evt("e1"), 1)).toBe(true); // re-applies after reset
  });
});

describe("event type contract", () => {
  it("accepts all six canonical types", () => {
    const types: StudioEvent["type"][] = [
      "agent.manifest.updated",
      "mission.created",
      "policy.verification.failed",
      "knowledge.gap.recorded",
      "brainstorm.board.updated",
      "system.health.changed",
    ];
    for (const t of types) expect(isStudioEventType(t)).toBe(true);
  });

  it("rejects an unknown type", () => {
    expect(isStudioEventType("bogus.event")).toBe(false);
  });

  it("exposes a stable, integer schema version", () => {
    expect(STUDIO_EVENT_SCHEMA_VERSION).toBe(1);
  });
});
