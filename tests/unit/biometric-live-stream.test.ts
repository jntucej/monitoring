import { describe, it, expect, beforeEach } from "vitest";
import {
  applyBiometricStreamMessage,
  createInitialBiometricLiveState,
  decodeBiometricSseFrame,
} from "@/lib/biometric/live-state";
import {
  BIOMETRIC_STREAM_KEY,
  highestBiometricEventId,
  publishBiometricEvent,
  replayBiometricEvents,
} from "@/lib/biometric/stream";
import { highestSseId, recordSseEvent, replaySince } from "@/lib/sse-ring-buffer";

const EVENT = {
  id: "row-1",
  event_id: "evt_00000001",
  device_id: "dev-1",
  gate_id: "gate-1",
  vendor_event_reference: "ref-1",
  event_type: "VERIFICATION" as const,
  verification_result: "MATCH" as const,
  credential_type: "FINGERPRINT" as const,
  confidence: 0.95,
  direction: "IN" as const,
  sequence_number: 1,
  payload_hash: "hash",
  captured_at: "2026-12-31T10:00:00.000Z",
  received_at: "2026-12-31T10:00:01.000Z",
  metadata: {},
};

const DECISION = {
  id: "dec-1",
  event_id: "evt_00000001",
  outcome: "AUTHORIZED" as const,
  reason_code: "POLICY_AUTHORIZED",
  reason_detail: null,
  authority: "SERVER_POLICY" as const,
  policy_snapshot: {},
  decided_at: "2026-12-31T10:00:01.000Z",
  latency_ms: 20,
};

describe("biometric SSE isolation", () => {
  it("publishes on the dedicated biometric ring key, not gate-stream", () => {
    const gateBefore = highestSseId("gate-stream");
    const gateReplayBefore = replaySince("gate-stream", 0).length;

    const published = publishBiometricEvent("event", { event: EVENT, decision: DECISION });
    expect(published.id).toBeGreaterThan(0);
    expect(BIOMETRIC_STREAM_KEY).toBe("biometric-stream");
    expect(highestBiometricEventId()).toBeGreaterThanOrEqual(published.id);

    // RFID/Gate Monitor ring is untouched.
    expect(highestSseId("gate-stream")).toBe(gateBefore);
    expect(replaySince("gate-stream", 0).length).toBe(gateReplayBefore);

    const replay = replayBiometricEvents(published.id - 1);
    expect(replay.some((entry) => entry.id === published.id)).toBe(true);
  });
});

describe("biometric live reducer", () => {
  let initial = createInitialBiometricLiveState();

  beforeEach(() => {
    initial = createInitialBiometricLiveState();
  });

  it("applies ordered frames and suppresses duplicates and stale replays", () => {
    let state = applyBiometricStreamMessage(initial, {
      id: 1,
      type: "event",
      data: { event: EVENT, decision: DECISION },
      emitted_at: "2026-12-31T10:00:01.000Z",
    });
    expect(state.events).toHaveLength(1);
    expect(state.lastEventId).toBe(1);
    expect(state.decisions["dec-1"].outcome).toBe("AUTHORIZED");

    // Replayed duplicate must not duplicate feed or regress ordering.
    state = applyBiometricStreamMessage(state, {
      id: 1,
      type: "event",
      data: { event: EVENT, decision: DECISION },
    });
    expect(state.events).toHaveLength(1);
    expect(state.duplicatesIgnored).toBe(1);

    // Newer event prepends newest-first.
    const secondEvent = { ...EVENT, event_id: "evt_00000002", id: "row-2" };
    state = applyBiometricStreamMessage(state, {
      id: 2,
      type: "event",
      data: { event: secondEvent, decision: { ...DECISION, id: "dec-2", event_id: "evt_00000002" } },
    });
    expect(state.events.map((item) => item.id)).toEqual([2, 1]);

    // Stale frame below lastEventId is ignored.
    state = applyBiometricStreamMessage(state, {
      id: 1,
      type: "event",
      data: { event: EVENT, decision: DECISION },
    });
    expect(state.duplicatesIgnored).toBe(2);
    expect(state.events).toHaveLength(2);
  });

  it("handles reconnect replay from lastEventId without losing the new event", () => {
    let state = applyBiometricStreamMessage(initial, {
      id: 10,
      type: "event",
      data: { event: EVENT, decision: DECISION },
    });
    // Browser reconnects with lastEventId=10; server replays only id > 10.
    const missed = { ...EVENT, event_id: "evt_00000002", id: "row-2" };
    state = applyBiometricStreamMessage(state, {
      id: 11,
      type: "event",
      data: { event: missed, decision: { ...DECISION, id: "dec-2", event_id: "evt_00000002" } },
    });
    expect(state.lastEventId).toBe(11);
    expect(state.events.map((item) => item.event.event_id)).toEqual([
      "evt_00000002",
      "evt_00000001",
    ]);
  });

  it("ignores ready frames and applies resubscribe baseline without discarding data", () => {
    let state = applyBiometricStreamMessage(initial, {
      id: 5,
      type: "ready",
      data: { type: "ready" },
    });
    expect(state.lastEventId).toBe(0);

    state = applyBiometricStreamMessage(state, {
      id: 5,
      type: "event",
      data: { event: EVENT, decision: DECISION },
    });
    state = applyBiometricStreamMessage(state, {
      id: 20,
      type: "resubscribe",
      data: { highestId: 20 },
    });
    expect(state.lastEventId).toBe(20);
    expect(state.resubscribeBaseline).toBe(20);
    expect(state.events).toHaveLength(1); // durable feed preserved

    // Anything at/below baseline is considered already covered.
    state = applyBiometricStreamMessage(state, {
      id: 15,
      type: "event",
      data: { event: EVENT, decision: DECISION },
    });
    expect(state.duplicatesIgnored).toBe(1);
  });

  it("updates health pings and command frames in place", () => {
    let state = applyBiometricStreamMessage(initial, {
      id: 1,
      type: "event",
      data: { event: EVENT, decision: DECISION },
    });
    state = applyBiometricStreamMessage(state, {
      id: 2,
      type: "command",
      data: {
        command: {
          id: "cmd-1",
          decision_id: "dec-1",
          gate_id: "gate-1",
          device_id: "dev-1",
          command_type: "UNLOCK",
          status: "ACKNOWLEDGED",
          idempotency_key: "unlock:evt_00000001",
          attempt_count: 1,
          payload: {},
          physical_proof: false,
          requested_at: "2026-12-31T10:00:01.000Z",
          sent_at: null,
          acknowledged_at: "2026-12-31T10:00:02.000Z",
          failed_at: null,
          error_code: null,
          error_message: null,
        },
      },
    });
    expect(state.commands["cmd-1"].status).toBe("ACKNOWLEDGED");
    expect(state.commands["cmd-1"].physical_proof).toBe(false);

    state = applyBiometricStreamMessage(state, {
      id: 3,
      type: "health",
      data: {
        device_id: "dev-1",
        device_code: "BIO-1",
        status: "ONLINE",
        queue_depth: 0,
        reported_at: "2026-12-31T10:00:03.000Z",
      },
    });
    expect(state.health["dev-1"].status).toBe("ONLINE");
    expect(state.health["dev-1"].queue_depth).toBe(0);
  });

  it("decodes SSE wire frames and rejects malformed JSON", () => {
    const decoded = decodeBiometricSseFrame(
      "event",
      JSON.stringify({
        type: "event",
        data: { event: EVENT, decision: DECISION },
        emitted_at: "2026-12-31T10:00:01.000Z",
      }),
      "7",
    );
    expect(decoded?.id).toBe(7);
    expect(decoded?.type).toBe("event");
    expect(decodeBiometricSseFrame("event", "not json", "7")).toBeNull();
  });
});

describe("biometric ring ordering", () => {
  it("returns strictly increasing ids and only events after Last-Event-ID", () => {
    const a = publishBiometricEvent("event", { event: EVENT });
    const b = publishBiometricEvent("health", { device_id: "dev-1", status: "ONLINE" });
    expect(b.id).toBeGreaterThan(a.id);
    const replay = replayBiometricEvents(a.id);
    expect(replay.every((entry) => entry.id > a.id)).toBe(true);
    expect(replay.some((entry) => entry.id === b.id)).toBe(true);
  });

  it("keeps gate-stream ring independent even after direct gate writes", () => {
    const gateId = recordSseEvent("gate-stream", { legacy: true }, "gate");
    const biometricBefore = highestBiometricEventId();
    expect(highestSseId("gate-stream")).toBe(gateId);
    publishBiometricEvent("event", { event: EVENT });
    expect(highestSseId("gate-stream")).toBe(gateId);
    expect(highestBiometricEventId()).toBe(biometricBefore + 1);
  });
});
