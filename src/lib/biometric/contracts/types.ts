/**
 * CEJOS Biometric Gate Authentication — shared contracts.
 *
 * These types are pure data (safe for client and server imports). They contain
 * no credentials, no raw biometric material and make no hardware/vendor
 * assumptions. A physical adapter is expected to translate vendor payloads
 * into these contracts before the gateway sends them.
 */

export const BIOMETRIC_DEVICE_STATUSES = ["PENDING", "ACTIVE", "DISABLED", "REVOKED"] as const;
export type BiometricDeviceStatus = (typeof BIOMETRIC_DEVICE_STATUSES)[number];

export const BIOMETRIC_GATE_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type BiometricGateStatus = (typeof BIOMETRIC_GATE_STATUSES)[number];

export const BIOMETRIC_CONTROLLER_TYPES = ["manual", "simulated"] as const;
export type BiometricControllerType = (typeof BIOMETRIC_CONTROLLER_TYPES)[number];

import type { UbdaModality } from "../ubda";

export type { UbdaModality };
export const BIOMETRIC_DEVICE_PROTOCOLS = [
  "HTTP_REST",
  "WEBHOOK",
  "MQTT",
  "TCP",
  "USB_SERIAL",
  "VENDOR_SDK",
  "OSDP",
  "ONVIF",
] as const;
export type BiometricDeviceProtocol = (typeof BIOMETRIC_DEVICE_PROTOCOLS)[number];

export const BIOMETRIC_ENROLLMENT_STATUSES = ["ACTIVE", "SUSPENDED", "REVOKED", "EXPIRED"] as const;
export type BiometricEnrollmentStatus = (typeof BIOMETRIC_ENROLLMENT_STATUSES)[number];

export const BIOMETRIC_CREDENTIAL_TYPES = [
  "FINGERPRINT",
  "FACE",
  "PALM",
  "IRIS",
  "CARD",
  "MULTI_FACTOR",
] as const;
export type BiometricCredentialType = (typeof BIOMETRIC_CREDENTIAL_TYPES)[number];

export const BIOMETRIC_EVENT_TYPES = [
  "VERIFICATION",
  "HEARTBEAT",
  "CONTROLLER_ACK",
  "TAMPER",
  "DOOR_STATE",
  "ACCESS_REQUEST",
  "GATE_FEEDBACK",
] as const;
export type BiometricEventType = (typeof BIOMETRIC_EVENT_TYPES)[number];

export const BIOMETRIC_VERIFICATION_RESULTS = [
  "MATCH",
  "NO_MATCH",
  "ERROR",
  "LIVENESS_FAILED",
] as const;
export type BiometricVerificationResult = (typeof BIOMETRIC_VERIFICATION_RESULTS)[number];

export const BIOMETRIC_DIRECTIONS = ["IN", "OUT", "UNKNOWN"] as const;
export type BiometricDirection = (typeof BIOMETRIC_DIRECTIONS)[number];

export const BIOMETRIC_DECISION_OUTCOMES = ["AUTHORIZED", "DENIED", "REVIEW"] as const;
export type BiometricDecisionOutcome = (typeof BIOMETRIC_DECISION_OUTCOMES)[number];

export const BIOMETRIC_COMMAND_TYPES = ["UNLOCK", "DENY", "STATUS"] as const;
export type BiometricCommandType = (typeof BIOMETRIC_COMMAND_TYPES)[number];

export const BIOMETRIC_COMMAND_STATUSES = [
  "QUEUED",
  "SENT",
  "ACKNOWLEDGED",
  "FAILED",
  "REJECTED",
  "EXPIRED",
] as const;
export type BiometricCommandStatus = (typeof BIOMETRIC_COMMAND_STATUSES)[number];

export const BIOMETRIC_HEALTH_STATUSES = ["ONLINE", "DEGRADED", "OFFLINE", "ERROR"] as const;
export type BiometricHealthStatus = (typeof BIOMETRIC_HEALTH_STATUSES)[number];

export interface BiometricGate {
  id: string;
  gate_code: string;
  name: string;
  canonical_gate_id: string | null;
  controller_type: BiometricControllerType;
  required_confidence: number;
  allow_directions: BiometricDirection[];
  review_required: boolean;
  is_active: boolean;
  policy: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface BiometricDevice {
  id: string;
  device_code: string;
  name: string;
  vendor: string | null;
  model: string | null;
  serial_number: string | null;
  firmware_version: string | null;
  gate_id: string | null;
  gate_code?: string | null;
  gate_name?: string | null;
  status: BiometricDeviceStatus;
  protocol?: BiometricDeviceProtocol | null;
  adapter_id?: string | null;
  modalities?: UbdaModality[] | null;
  capabilities?: string[] | null;
  endpoint_ref?: string | null;
  simulated?: boolean;
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
}



/** Device row used only by server-side credential verification. Never returned to clients. */
export interface BiometricDeviceAuthRow extends BiometricDevice {
  credential_salt: string;
  credential_hash: string;
  credential_secret_ciphertext: string;
  gate: BiometricGate | null;
}

export interface BiometricEnrollment {
  id: string;
  user_id: string;
  user_name?: string | null;
  user_unique_id?: string | null;
  gate_id: string | null;
  gate_code?: string | null;
  credential_type: BiometricCredentialType;
  credential_fingerprint: string;
  status: BiometricEnrollmentStatus;
  enrolled_by: string | null;
  enrolled_at: string;
  expires_at: string | null;
  revoked_at: string | null;
  revoke_reason: string | null;
}

export interface BiometricEvent {
  id: string;
  event_id: string;
  device_id: string;
  device_code?: string;
  device_name?: string;
  gate_id: string;
  gate_code?: string;
  gate_name?: string;
  vendor_event_reference: string;
  event_type: BiometricEventType;
  verification_result: BiometricVerificationResult | null;
  credential_type: BiometricCredentialType | null;
  confidence: number | null;
  direction: BiometricDirection | null;
  sequence_number: number | null;
  payload_hash: string;
  captured_at: string;
  received_at: string;
  metadata: Record<string, unknown>;
}

export interface BiometricDecision {
  id: string;
  event_id: string;
  outcome: BiometricDecisionOutcome;
  reason_code: string;
  reason_detail: string | null;
  authority: "SERVER_POLICY";
  policy_snapshot: Record<string, unknown>;
  decided_at: string;
  latency_ms: number | null;
}

export interface BiometricControllerCommand {
  id: string;
  decision_id: string;
  gate_id: string;
  device_id: string | null;
  command_type: BiometricCommandType;
  status: BiometricCommandStatus;
  idempotency_key: string;
  attempt_count: number;
  payload: Record<string, unknown>;
  physical_proof: boolean;
  requested_at: string;
  sent_at: string | null;
  acknowledged_at: string | null;
  failed_at: string | null;
  error_code: string | null;
  error_message: string | null;
}

export interface BiometricDeviceHealth {
  id: string;
  device_id: string;
  device_code?: string;
  device_name?: string;
  reported_at: string;
  received_at: string;
  status: BiometricHealthStatus;
  latency_ms: number | null;
  uptime_seconds: number | null;
  queue_depth: number | null;
  firmware_version: string | null;
  metrics: Record<string, unknown>;
  message: string | null;
}

/** Event payload accepted from a device gateway. Strict; no raw templates. */
export interface BiometricEventInput {
  event_id: string;
  vendor_event_reference: string;
  gate_code: string;
  event_type: BiometricEventType;
  verification_result?: BiometricVerificationResult | null;
  credential_type?: BiometricCredentialType | null;
  /** Opaque credential reference emitted by the terminal. Hashed before storage. */
  credential_reference?: string | null;
  confidence?: number | null;
  direction?: BiometricDirection | null;
  sequence_number?: number | null;
  captured_at: string;
  metadata?: Record<string, string | number | boolean> | null;
}

export interface BiometricHeartbeatInput {
  reported_at?: string | null;
  status: BiometricHealthStatus;
  latency_ms?: number | null;
  uptime_seconds?: number | null;
  queue_depth?: number | null;
  firmware_version?: string | null;
  metrics?: Record<string, string | number | boolean> | null;
  message?: string | null;
}

export interface BiometricCommandAckInput {
  command_id: string;
  status: "ACKNOWLEDGED" | "FAILED" | "REJECTED";
  occurred_at?: string | null;
  error_code?: string | null;
  error_message?: string | null;
  metrics?: Record<string, string | number | boolean> | null;
}

/** SSE wire event broadcast to the admin live monitor. */
export interface BiometricStreamEvent {
  id: number;
  type: "event" | "decision" | "command" | "health" | "ready" | "replayed" | "resubscribe";
  data: Record<string, unknown>;
  emitted_at: string;
}

