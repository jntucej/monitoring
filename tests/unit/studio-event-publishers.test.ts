/**
 * tests/unit/studio-event-publishers.test.ts
 *
 * Phase 3 — Studio event publisher mapping.
 *
 * Verifies:
 *   · studioEventFromOutbox maps KNOWLEDGE_GAP_CARD → knowledge.gap.recorded.
 *   · studioEventFromOutbox maps KB_CONFIRMED → knowledge.gap.recorded.
 *   · Non-studio outbox kinds map to null (no fabricated events).
 *   · entityId falls back through clusterId → confirmedKnowledgeId → null.
 *   · studioDedupKey prefers the event id and falls back to the supplied key.
 *   · Dormant types are exactly the three with no real write source.
 */
import { describe, it, expect } from "vitest";
import {
  studioEventFromOutbox,
  studioDedupKey,
  isDormantStudioEventType,
  DORMANT_STUDIO_EVENT_TYPES,
} from "@/lib/studio/studioEventPublishers";
import { STUDIO_EVENT_SCHEMA_VERSION } from "@/lib/studio/events";

describe("studioEventFromOutbox", () => {
  it("maps KNOWLEDGE_GAP_CARD to knowledge.gap.recorded", () => {
    const e = studioEventFromOutbox(
      "KNOWLEDGE_GAP_CARD",
      { clusterId: "c-1", count: 3 },
      "outbox-1",
    );
    expect(e).not.toBeNull();
    expect(e!.type).toBe("knowledge.gap.recorded");
    expect(e!.id).toBe("outbox-1");
    expect(e!.entityId).toBe("c-1");
    expect(e!.schemaVersion).toBe(STUDIO_EVENT_SCHEMA_VERSION);
    expect(e!.source).toBe("outbox:KNOWLEDGE_GAP_CARD");
    expect(e!.provenance).toBe("domain_outbox");
  });

  it("maps KB_CONFIRMED to knowledge.gap.recorded with confirmedKnowledgeId fallback", () => {
    const e = studioEventFromOutbox(
      "KB_CONFIRMED",
      { confirmedKnowledgeId: "k-9" },
      "outbox-2",
    );
    expect(e).not.toBeNull();
    expect(e!.type).toBe("knowledge.gap.recorded");
    expect(e!.entityId).toBe("k-9");
    expect(e!.source).toBe("outbox:KB_CONFIRMED");
  });

  it("returns null for non-studio outbox kinds", () => {
    expect(studioEventFromOutbox("TOPOLOGY_MUTATED", {}, "outbox-3")).toBeNull();
    expect(studioEventFromOutbox("FORM_SCHEMA_PUBLISHED", {}, "outbox-4")).toBeNull();
    expect(studioEventFromOutbox("ATTENDANCE_LOCKED", {}, "outbox-5")).toBeNull();
  });

  it("yields a null entityId when the payload carries no cluster/confirmed id", () => {
    const e = studioEventFromOutbox("KNOWLEDGE_GAP_CARD", { note: "x" }, "outbox-6");
    expect(e).not.toBeNull();
    expect(e!.entityId).toBeNull();
  });

  it("passes the payload through untouched", () => {
    const payload = { clusterId: "c-1", count: 4, extra: { a: 1 } };
    const e = studioEventFromOutbox("KNOWLEDGE_GAP_CARD", payload, "outbox-7");
    expect(e!.payload).toEqual(payload);
  });
});

describe("studioDedupKey", () => {
  it("prefers the event id", () => {
    const e = studioEventFromOutbox("KNOWLEDGE_GAP_CARD", {}, "outbox-8")!;
    expect(studioDedupKey(e, "fallback")).toBe("outbox-8");
  });

  it("falls back to the supplied key when the event id is empty", () => {
    const e = studioEventFromOutbox("KNOWLEDGE_GAP_CARD", {}, "")!;
    expect(studioDedupKey(e, "fallback-key")).toBe("fallback-key");
  });
});

describe("dormant studio event types", () => {
  it("labels exactly the three types with no real write source as dormant", () => {
    expect([...DORMANT_STUDIO_EVENT_TYPES].sort()).toEqual([
      "agent.manifest.updated",
      "policy.verification.failed",
      "system.health.changed",
    ]);
  });

  it("does not treat live types as dormant", () => {
    expect(isDormantStudioEventType("brainstorm.board.updated")).toBe(false);
    expect(isDormantStudioEventType("mission.created")).toBe(false);
    expect(isDormantStudioEventType("knowledge.gap.recorded")).toBe(false);
  });

  it("treats known dormant types as dormant", () => {
    for (const t of DORMANT_STUDIO_EVENT_TYPES) {
      expect(isDormantStudioEventType(t)).toBe(true);
    }
  });
});
