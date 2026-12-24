/**
 * src/lib/device-capability.ts
 *
 * Pure, DB-free helpers for the hardware / CCTV device discovery layer
 * (Phase G). These encode the invariants the spec relies on:
 *
 *   - Unknown capability is reported as "UNKNOWN" — never ONLINE/SUPPORTED
 *     (we never fabricate support that wasn't discovered).
 *   - A device with no capability row defaults to UNKNOWN for every
 *     capability, network_reachable=false, face_recognition=false.
 *   - A device with no heartbeat record reports state "unknown".
 *   - Face recognition is never ON by default.
 *
 * Kept free of I/O so the invariants are unit-testable without postgres.
 */

export type CapabilityValue = boolean | "UNKNOWN";

/**
 * Translate a discovered capability column (boolean | null) into the
 * public value. null (or undefined) means "not yet discovered" → "UNKNOWN".
 * We never coerce a missing value to true/false.
 */
export function toCapability(v: boolean | null | undefined): CapabilityValue {
  if (v === null || v === undefined) return "UNKNOWN";
  return v;
}

/** Default capability object when a device has no device_capabilities row. */
export const UNKNOWN_CAPABILITIES = {
  network_reachable: false,
  onvif_supported: "UNKNOWN" as CapabilityValue,
  onvif_profile: null as string | null,
  rtsp_available: "UNKNOWN" as CapabilityValue,
  line_crossing_analytics: "UNKNOWN" as CapabilityValue,
  tamper_detection: "UNKNOWN" as CapabilityValue,
  face_recognition: false,
  discovered_at: null as string | Date | null,
  updated_at: null as string | Date | null,
};

/**
 * Normalize a latest-heartbeat row into the public health shape. When no
 * heartbeat exists, state is reported as "unknown" — never "online".
 */
export function normalizeHealth(
  row: { state?: string; last_successful_event?: unknown; buffered_event_count?: number; network_reachable?: boolean; recorded_at?: unknown } | undefined | null
): { state: string; last_successful_event: unknown; buffered_event_count: number; network_reachable: boolean; recorded_at: unknown } {
  if (!row) {
    return {
      state: "unknown",
      last_successful_event: null,
      buffered_event_count: 0,
      network_reachable: false,
      recorded_at: null,
    };
  }
  return {
    state: row.state ?? "unknown",
    last_successful_event: row.last_successful_event ?? null,
    buffered_event_count: row.buffered_event_count ?? 0,
    network_reachable: row.network_reachable ?? false,
    recorded_at: row.recorded_at ?? null,
  };
}
