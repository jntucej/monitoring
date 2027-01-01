/**
 * Server-side biometric authorization policy.
 *
 * This module is pure and deterministic. A biometric MATCH is only one input:
 * the device, gate, direction, confidence, credential reference, enrollment,
 * canonical user status and optional gate policy must all pass. Nothing from
 * a browser or terminal can assert an AUTHORIZED outcome directly.
 */

import type {
  BiometricDecisionOutcome,
  BiometricDirection,
  BiometricVerificationResult,
} from "./contracts/types";

export interface PolicyGate {
  id: string;
  is_active: boolean;
  allow_directions: readonly BiometricDirection[];
  required_confidence: number;
  review_required: boolean;
  policy?: Record<string, unknown> | null;
}

export interface PolicyDevice {
  id: string;
  status: string;
  gate_id: string | null;
}

export interface PolicyEvent {
  event_type: string;
  verification_result: BiometricVerificationResult | null;
  confidence: number | null;
  direction: BiometricDirection | null;
  credential_reference_hash: string | null;
}

export interface PolicyEnrollment {
  id: string;
  status: string;
  gate_id: string | null;
  expires_at: string | null;
}

export interface PolicyUser {
  id: string;
  status: string;
  role?: string | null;
}

export interface AuthorizationInput {
  gate: PolicyGate;
  device: PolicyDevice;
  event: PolicyEvent;
  enrollment: PolicyEnrollment | null;
  user: PolicyUser | null;
  now?: Date;
}

export interface AuthorizationResult {
  outcome: BiometricDecisionOutcome;
  reason_code: string;
  reason_detail: string;
  policy_snapshot: Record<string, unknown>;
}

function denied(code: string, detail: string, snapshot: Record<string, unknown>): AuthorizationResult {
  return { outcome: "DENIED", reason_code: code, reason_detail: detail, policy_snapshot: snapshot };
}

export function evaluateBiometricAuthorization(input: AuthorizationInput): AuthorizationResult {
  const now = input.now ?? new Date();
  const { gate, device, event, enrollment, user } = input;

  const snapshot: Record<string, unknown> = {
    gate_id: gate.id,
    gate_active: gate.is_active,
    gate_required_confidence: gate.required_confidence,
    gate_allow_directions: [...gate.allow_directions],
    gate_review_required: gate.review_required,
    device_id: device.id,
    device_status: device.status,
    event_type: event.event_type,
    verification_result: event.verification_result,
    confidence: event.confidence,
    direction: event.direction,
    credential_present: Boolean(event.credential_reference_hash),
    enrollment_id: enrollment?.id ?? null,
    enrollment_status: enrollment?.status ?? null,
    user_id: user?.id ?? null,
    user_status: user?.status ?? null,
    evaluated_at: now.toISOString(),
  };

  if (device.status !== "ACTIVE") {
    return denied("DEVICE_NOT_ACTIVE", "The originating device is not ACTIVE.", snapshot);
  }
  if (!gate.is_active) {
    return denied("GATE_INACTIVE", "The gate is not active.", snapshot);
  }
  if (!device.gate_id || device.gate_id !== gate.id) {
    return denied("DEVICE_GATE_MISMATCH", "The device is not assigned to this gate.", snapshot);
  }
  if (event.event_type !== "VERIFICATION") {
    return denied("UNSUPPORTED_EVENT_TYPE", "Only VERIFICATION events are evaluated for entry.", snapshot);
  }
  if (event.verification_result === "NO_MATCH") {
    return denied("BIOMETRIC_NO_MATCH", "The terminal reported no biometric match.", snapshot);
  }
  if (event.verification_result !== "MATCH") {
    return denied("BIOMETRIC_ERROR", "The terminal did not report a usable match.", snapshot);
  }
  if (event.direction === null) {
    return denied("DIRECTION_REQUIRED", "A gate direction is required.", snapshot);
  }
  if (!gate.allow_directions.includes(event.direction)) {
    return denied("DIRECTION_NOT_ALLOWED", `Direction ${event.direction} is not allowed at this gate.`, snapshot);
  }
  if (
    event.confidence === null ||
    !Number.isFinite(event.confidence) ||
    event.confidence < 0 ||
    event.confidence > 1
  ) {
    return denied("CONFIDENCE_INVALID", "A valid confidence score is required.", snapshot);
  }
  if (event.confidence < gate.required_confidence) {
    return denied(
      "LOW_CONFIDENCE",
      `Confidence ${event.confidence} is below the gate threshold ${gate.required_confidence}.`,
      snapshot,
    );
  }
  if (!event.credential_reference_hash) {
    return denied("NO_CREDENTIAL_REFERENCE", "The event has no opaque credential reference.", snapshot);
  }
  if (!enrollment) {
    return denied("ENROLLMENT_NOT_FOUND", "No enrollment matches the credential reference.", snapshot);
  }
  if (enrollment.status !== "ACTIVE") {
    return denied("ENROLLMENT_NOT_ACTIVE", "The enrollment is not active.", snapshot);
  }
  if (enrollment.gate_id !== null && enrollment.gate_id !== gate.id) {
    return denied("ENROLLMENT_GATE_MISMATCH", "The enrollment is not valid at this gate.", snapshot);
  }
  if (enrollment.expires_at !== null) {
    const expires = new Date(enrollment.expires_at);
    if (Number.isNaN(expires.getTime()) || expires.getTime() <= now.getTime()) {
      return denied("ENROLLMENT_EXPIRED", "The enrollment has expired.", snapshot);
    }
  }
  if (!user) {
    return denied("UNKNOWN_USER", "The enrollment does not resolve to a canonical CEJOS user.", snapshot);
  }
  if (user.status !== "ACTIVE") {
    return denied("USER_NOT_ACTIVE", `The canonical user status is ${user.status}.`, snapshot);
  }

  // Optional server-side gate policy: allowed canonical roles. Unknown policy
  // shapes are ignored rather than trusted; they cannot widen access.
  const allowedRoles = gate.policy?.allowed_roles;
  if (Array.isArray(allowedRoles)) {
    const roles = allowedRoles.filter((role): role is string => typeof role === "string");
    if (roles.length > 0 && (!user.role || !roles.includes(user.role))) {
      return denied("ROLE_NOT_ALLOWED", "The user's role is not allowed at this gate.", snapshot);
    }
  }

  if (gate.review_required || gate.policy?.manual_review === true) {
    return {
      outcome: "REVIEW",
      reason_code: "MANUAL_REVIEW_REQUIRED",
      reason_detail: "Gate policy requires operator review before any command is issued.",
      policy_snapshot: snapshot,
    };
  }

  return {
    outcome: "AUTHORIZED",
    reason_code: "POLICY_AUTHORIZED",
    reason_detail: "All server-side authorization checks passed.",
    policy_snapshot: snapshot,
  };
}
