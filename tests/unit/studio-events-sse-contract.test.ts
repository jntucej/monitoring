/**
 * tests/unit/studio-events-sse-contract.test.ts
 *
 * Phase 5 — SSE event-name contract regression.
 *
 * Integration defect fixed in Phase 5: `recordStudioSseEvent` used to record
 * the ring-buffer entry under the coarse SSE event name "studio", while
 * consumers (useStudioEvents) subscribe with `source.addEventListener(<type>, …)`
 * using the canonical event type. EventSource only dispatches on a matching
 * `event:` field, so live-emitted events never reached any typed subscriber —
 * the entire cross-workspace event coordination was dead (only the 5s DB poll,
 * which used the real type, delivered events, and only after the monotonic-id
 * migration ran).
 *
 * This test pins the contract: the SSE event name recorded for a studio event
 * MUST equal the event's canonical type.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const recordSpy = vi.hoisted(() => vi.fn(() => 1));
vi.mock("@/lib/sse-ring-buffer", () => ({
  recordSseEvent: (...args: unknown[]) => recordSpy(...args),
}));
vi.mock("@/lib/postgres", () => ({
  query: vi.fn(() => Promise.resolve({ rows: [] })),
  withTransaction: vi.fn(),
}));
vi.mock("@/lib/log", () => ({ log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

import { recordStudioSseEvent } from "@/lib/studio/studioEvents";
import { STUDIO_EVENT_SCHEMA_VERSION, type StudioEvent } from "@/lib/studio/events";

function evt(type: StudioEvent["type"]): StudioEvent {
  return {
    id: "e1",
    type,
    schemaVersion: STUDIO_EVENT_SCHEMA_VERSION,
    timestamp: "2027-01-02T10:00:00Z",
    source: "test",
    entityId: null,
    correlationId: null,
    payload: {},
    provenance: "test",
  };
}

beforeEach(() => {
  recordSpy.mockClear();
});

describe("recordStudioSseEvent (SSE event-name contract)", () => {
  it("records the ring entry under the canonical event type, not a coarse label", () => {
    recordStudioSseEvent(evt("mission.created"));
    expect(recordSpy).toHaveBeenCalled();
    const [, , eventName] = recordSpy.mock.calls[0] as [string, unknown, string];
    expect(eventName).toBe("mission.created");
    expect(eventName).not.toBe("studio");
  });

  it("does so for every canonical type consumers subscribe to", () => {
    const types: StudioEvent["type"][] = [
      "agent.manifest.updated",
      "mission.created",
      "policy.verification.failed",
      "knowledge.gap.recorded",
      "brainstorm.board.updated",
      "system.health.changed",
    ];
    for (const t of types) {
      recordSpy.mockClear();
      recordStudioSseEvent(evt(t));
      const [, , eventName] = recordSpy.mock.calls[0] as [string, unknown, string];
      expect(eventName).toBe(t);
    }
  });

  it("records under the studio SSE key", () => {
    recordStudioSseEvent(evt("brainstorm.board.updated"));
    const [key] = recordSpy.mock.calls[0] as [string];
    expect(key).toBe("studio-events");
  });
});
