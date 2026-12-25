/**
 * tests/unit/device-capability.test.ts — regression tests for the device /
 * CCTV capability discovery layer.
 *
 * These lock in the "never fabricate support" invariants:
 *   - NULL / undiscovered capability → "UNKNOWN" (never true/false).
 *   - A device with no capability row defaults to UNKNOWN everywhere,
 *     network_reachable=false, face_recognition=false.
 *   - A device with no heartbeat reports state "unknown" (never "online").
 *   - Face recognition is never ON by default.
 *
 * Pure, DB-free. Mirrors the same module convention as
 * src/lib/device-capability.ts.
 */

import { describe, it, expect } from "vitest";
import {
  toCapability,
  UNKNOWN_CAPABILITIES,
  normalizeHealth,
} from "../../src/lib/device-capability";

describe("toCapability — never fabricate support", () => {
  it("discovered support is reported as-is", () => {
    expect(toCapability(true)).toBe(true);
    expect(toCapability(false)).toBe(false);
  });

  it("undiscovered / NULL capability becomes UNKNOWN, never a boolean", () => {
    expect(toCapability(null)).toBe("UNKNOWN");
    expect(toCapability(undefined)).toBe("UNKNOWN");
    expect(typeof toCapability(null)).toBe("string");
  });
});

describe("UNKNOWN_CAPABILITIES — default for a device with no capability row", () => {
  it("every capability is UNKNOWN", () => {
    expect(UNKNOWN_CAPABILITIES.onvif_supported).toBe("UNKNOWN");
    expect(UNKNOWN_CAPABILITIES.rtsp_available).toBe("UNKNOWN");
    expect(UNKNOWN_CAPABILITIES.line_crossing_analytics).toBe("UNKNOWN");
    expect(UNKNOWN_CAPABILITIES.tamper_detection).toBe("UNKNOWN");
  });

  it("network_reachable defaults to false", () => {
    expect(UNKNOWN_CAPABILITIES.network_reachable).toBe(false);
  });

  it("face_recognition is never ON by default", () => {
    expect(UNKNOWN_CAPABILITIES.face_recognition).toBe(false);
  });

  it("timestamps are null when undiscovered", () => {
    expect(UNKNOWN_CAPABILITIES.discovered_at).toBeNull();
    expect(UNKNOWN_CAPABILITIES.updated_at).toBeNull();
  });
});

describe("normalizeHealth — unknown when no heartbeat", () => {
  it("a heartbeat row is reported as-is", () => {
    const h = {
      state: "online",
      last_successful_event: new Date("2026-01-01T10:00:00Z"),
      buffered_event_count: 3,
      network_reachable: true,
      recorded_at: new Date("2026-01-01T10:05:00Z"),
    };
    expect(normalizeHealth(h)).toMatchObject({
      state: "online",
      buffered_event_count: 3,
      network_reachable: true,
    });
  });

  it("missing heartbeat reports state unknown, never online", () => {
    expect(normalizeHealth(undefined).state).toBe("unknown");
    expect(normalizeHealth(null).state).toBe("unknown");
    expect(normalizeHealth(undefined).buffered_event_count).toBe(0);
    expect(normalizeHealth(undefined).network_reachable).toBe(false);
    expect(normalizeHealth(undefined).recorded_at).toBeNull();
  });
});
