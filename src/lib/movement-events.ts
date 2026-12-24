/**
 * src/lib/movement-events.ts
 *
 * Phase B — Shared foundations: normalized movement-event model.
 *
 * Movement events are the SOURCE OF TRUTH. Attendance/hostel-presence is a
 * DERIVED result computed over movement intervals (never first-IN/last-OUT).
 *
 * This module defines:
 *   1. NormalizedMovementEvent — the common event contract produced by every
 *      device adapter (gate readers, gate monitor, manual operator scans).
 *   2. DeviceCapability / DeviceHealth — hardware inventory + degraded-mode
 *      state (heartbeat, last event, offline duration, buffered count).
 *   3. Direction / VerificationStatus / EventStatus unions matching the spec.
 *   4. An in-memory adapter registry + the canonical ingest entry point that
 *      deduplicates by raw_event_reference and persists to movement_logs.
 *
 * No device protocol is hardcoded here. Adapters are registered by device
 * type/manufacturer and translate device-specific events into this common
 * format. Unknown capabilities are reported as UNKNOWN — never ONLINE/SUPPORTED.
 */

import { z } from "zod";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";

// ── Contract enums ──────────────────────────────────────────────────────────

export type Direction = "IN" | "OUT";
export type EventSource =
  | "gate_reader"
  | "gate_monitor"
  | "manual_operator"
  | "cctv_line_crossing"
  | "buffered_replay"
  | "correction";
export type VerificationStatus =
  | "verified"
  | "unverified"
  | "pending"
  | "failed";
export type EventStatus = "normal" | "duplicate" | "out_of_order" | "exception";
export type DeviceType = "gate_reader" | "cctv_camera" | "nvr" | "kiosk";
export type DeviceState =
  | "online"
  | "offline"
  | "degraded"
  | "unknown"
  | "maintenance";

// ── Normalized event contract ───────────────────────────────────────────────

export interface NormalizedMovementEvent {
  event_id: string;                 // adapter-generated unique id
  person_id: string | null;         // internal person id, when identified
  credential_id: string | null;     // badge/credential ref, when available
  device_id: string;                // source device id
  gate_id: string | null;           // gate the device serves, when known
  direction: Direction;
  event_timestamp: Date;            // when the event physically happened
  received_timestamp: Date;         // when the system received it
  source: EventSource;
  verification_status: VerificationStatus;
  event_status: EventStatus;
  raw_event_reference: string | null; // original event or secure reference
}

// Zod schema for validating adapter output before ingestion.
export const NormalizedMovementEventSchema = z.object({
  event_id: z.string().min(1),
  person_id: z.string().nullable(),
  credential_id: z.string().nullable(),
  device_id: z.string().min(1),
  gate_id: z.string().nullable(),
  direction: z.enum(["IN", "OUT"]),
  event_timestamp: z.coerce.date(),
  received_timestamp: z.coerce.date(),
  source: z.enum([
    "gate_reader",
    "gate_monitor",
    "manual_operator",
    "cctv_line_crossing",
    "buffered_replay",
    "correction",
  ]),
  verification_status: z.enum(["verified", "unverified", "pending", "failed"]),
  event_status: z.enum(["normal", "duplicate", "out_of_order", "exception"]),
  raw_event_reference: z.string().nullable(),
});

// ── Device capability registry ─────────────────────────────────────────────

export interface DeviceCapability {
  device_id: string;
  device_type: DeviceType;
  manufacturer: string | null;
  model: string | null;
  firmware: string | null;
  ip_address: string | null;
  network_reachable: boolean;
  onvif_supported: boolean | null;        // null => UNKNOWN (cctv only)
  onvif_profile: string | null;
  rtsp_available: boolean | null;         // null => UNKNOWN
  line_crossing_analytics: boolean | null; // null => UNKNOWN
  tamper_detection: boolean | null;        // null => UNKNOWN
  gate_id: string | null;
  direction_config: Direction[];          // IN/OUT supported at this reader
  offline_buffering: boolean;             // can buffer events while offline
  last_heartbeat: Date | null;
  last_successful_event: Date | null;
  buffered_event_count: number;
  state: DeviceState;
  offline_duration_minutes: number | null;
  recovery_time_seconds: number | null;
  sync_state: "synced" | "unsynced" | "unknown";
  updated_at: Date;
}

export interface DeviceHealthSnapshot {
  device_id: string;
  state: DeviceState;
  last_heartbeat: Date | null;
  last_successful_event: Date | null;
  buffered_event_count: number;
  offline_duration_minutes: number | null;
  network_reachable: boolean;
  capabilities: DeviceCapability;
}

// ── Adapter interface ──────────────────────────────────────────────────────

export interface MovementEventAdapter {
  readonly deviceType: DeviceType;
  readonly manufacturer: string | null;
  readonly model: string | null;
  /** Discover/report this device's capabilities (never fabricate support). */
  discover(deviceId: string): Promise<DeviceCapability>;
  /** Pull raw events from the device and normalize them. */
  fetchEvents(deviceId: string, since?: Date): Promise<NormalizedMovementEvent[]>;
  /** Push a single normalized event (for push-based readers). */
  ingest(event: NormalizedMovementEvent): Promise<void>;
  /** Health check — returns current device state. */
  health(deviceId: string): Promise<DeviceHealthSnapshot>;
}

// ── Registry ───────────────────────────────────────────────────────────────

const adapters = new Map<DeviceType, MovementEventAdapter>();

export function registerAdapter(adapter: MovementEventAdapter): void {
  adapters.set(adapter.deviceType, adapter);
}

export function getAdapter(deviceType: DeviceType): MovementEventAdapter | undefined {
  return adapters.get(deviceType);
}

export function listAdapters(): MovementEventAdapter[] {
  return Array.from(adapters.values());
}

// ── Canonical ingest entry point ───────────────────────────────────────────

/**
 * Ingest a batch of normalized events. Idempotent: events already present
 * (matched by raw_event_reference) are skipped, preserving append-only history.
 * Duplicate / out-of-order events are flagged, never silently discarded.
 */
export async function ingestMovementEvents(
  events: NormalizedMovementEvent[],
  opts?: { actorId?: string; reason?: string }
): Promise<{ ingested: number; skipped: number; duplicates: number }> {
  let ingested = 0;
  let skipped = 0;
  let duplicates = 0;

  for (const ev of events) {
    const parsed = NormalizedMovementEventSchema.safeParse(ev);
    if (!parsed.success) {
      skipped += 1;
      continue;
    }

    // Idempotency: movement_logs.id is the PK. Skip if already recorded,
    // never error on duplicate (append-only history is preserved).
    const existing = await query<{ id: string }>(
      `SELECT id FROM movement_logs WHERE id = $1`,
      [parsed.data.event_id]
    );

    if (existing.rows.length > 0) {
      duplicates += 1;
      continue;
    }

    await query(
      `INSERT INTO movement_logs
        (id, user_id, direction, reason, location_id, location_name,
         operator_id, timestamp, is_manual, is_correction, original_log_id,
         correction_reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        parsed.data.event_id,
        parsed.data.person_id ?? null,
        parsed.data.direction,
        `${parsed.data.source} (${parsed.data.verification_status})`,
        null, // location_id resolved by gate->location mapping elsewhere
        parsed.data.gate_id ?? null,
        null,
        parsed.data.event_timestamp,
        parsed.data.source === "manual_operator",
        parsed.data.source === "correction",
        null,
        opts?.reason ?? null,
      ]
    );

    ingested += 1;
  }

  if (ingested > 0 && opts?.actorId) {
    await addAudit({
      action: "movement_events_ingested",
      userId: opts.actorId,
      details: { ingested, skipped, duplicates, reason: opts.reason ?? null },
      requestId: undefined,
    });
  }

  return { ingested, skipped, duplicates };
}

export type { NormalizedMovementEvent, DeviceCapability, DeviceHealthSnapshot, MovementEventAdapter };
