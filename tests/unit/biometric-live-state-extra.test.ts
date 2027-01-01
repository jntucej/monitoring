import { describe, it, expect } from "vitest";
import {
  applyBiometricStreamMessage,
  createInitialBiometricLiveState,
  LIVE_FEED_CAP,
} from "@/lib/biometric/live-state";

const BASE_EVENT = {
  id: "row",
  event_id: "evt_00000000",
  device_id: "dev-1",
  gate_id: "gate-1",
  vendor_event_reference: "ref",
  event_type: "VERIFICATION" as const,
  verification_result: "MATCH" as const,
  credential_type: "FINGERPRINT" as const,
  confidence: 0.9,
  direction: "IN" as const,
  sequence_number: 0,
  payload_hash: "hash",
  captured_at: "2026-12-31T10:00:00.000Z",
  received_at: "2026-12-31T10:00:01.000Z",
  metadata: {},
};

describe("biometric live feed bounds", () => {
  it("caps the retained event feed while keeping newest first", () => {
    let state = createInitialBiometricLiveState();
    for (let i = 1; i <= LIVE_FEED_CAP + 25; i++) {
      state = applyBiometricStreamMessage(state, {
        id: i,
        type: "event",
        data: {
          event: {
            ...BASE_EVENT,
            id: `row-${i}`,
            event_id: `evt_${String(i).padStart(8, "0")}`,
          },
          decision: null,
        },
      });
    }
    expect(state.events).toHaveLength(LIVE_FEED_CAP);
    expect(state.events[0].id).toBe(LIVE_FEED_CAP + 25);
    expect(state.events[state.events.length - 1].id).toBe(26);
    expect(state.lastEventId).toBe(LIVE_FEED_CAP + 25);
  });

  it("handles out-of-order delivery without regressing the cursor", () => {
    let state = createInitialBiometricLiveState();
    state = applyBiometricStreamMessage(state, {
      id: 5,
      type: "event",
      data: { event: { ...BASE_EVENT, id: "r5", event_id: "evt_00000005" }, decision: null },
    });
    // Late frame with smaller id must be dropped, not reordered.
    state = applyBiometricStreamMessage(state, {
      id: 3,
      type: "event",
      data: { event: { ...BASE_EVENT, id: "r3", event_id: "evt_00000003" }, decision: null },
    });
    expect(state.events).toHaveLength(1);
    expect(state.events[0].id).toBe(5);
    expect(state.duplicatesIgnored).toBe(1);

    // Newer id applies and sorts ahead.
    state = applyBiometricStreamMessage(state, {
      id: 6,
      type: "event",
      data: { event: { ...BASE_EVENT, id: "r6", event_id: "evt_00000006" }, decision: null },
    });
    expect(state.events.map((e) => e.id)).toEqual([6, 5]);
    expect(state.lastEventId).toBe(6);
  });

  it("ignores malformed payloads without throwing", () => {
    const state = createInitialBiometricLiveState();
    expect(
      applyBiometricStreamMessage(state, { id: 1, type: "event", data: {} }).events,
    ).toHaveLength(0);
    expect(
      applyBiometricStreamMessage(state, { id: 1, type: "health", data: null }).health,
    ).toEqual({});
    expect(
      applyBiometricStreamMessage(state, { id: NaN, type: "event", data: {} }),
    ).toBe(state);
  });
});
