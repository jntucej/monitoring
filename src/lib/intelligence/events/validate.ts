/**
 * src/lib/intelligence/events/validate.ts
 *
 * Strict schema validation for normalized events.
 * Timestamp validation, required-field checks, and bounded metadata.
 * Does NOT redact — redaction is a separate concern in redact.ts.
 */

import type { NormalizedEvent, NormalizedEventInput, EventType, EventOutcome, RiskSignal } from "./schema";

const VALID_EVENT_TYPES: Set<EventType> = new Set([
  "authentication", "authorization", "workflow", "application", "infrastructure", "security",
]);

const VALID_OUTCOMES: Set<EventOutcome> = new Set([
  "success", "failure", "denied", "partial", "unknown",
]);

const VALID_RISK_SIGNALS: Set<RiskSignal> = new Set([
  "missing_authentication", "invalid_token", "expired_token", "revoked_session",
  "dpop_proof_invalid", "csrf_failure", "brute_force_indicator", "account_lockout",
  "role_violation", "resource_scope_violation", "cross_user_access",
  "cross_department_access", "privilege_escalation", "abnormal_read_volume",
  "unusual_export", "sensitive_resource_access", "canary_access", "large_response",
  "repeated_enumeration", "unusual_download", "unusual_access_combination",
  "api_5xx_spike", "latency_degradation", "rate_limit_saturation",
  "database_pressure", "slow_query", "redis_failure", "worker_backlog",
  "failed_job", "attendance_failure", "stuck_confirmation", "report_failure",
  "notification_failure", "missing_telemetry", "stale_monitoring",
  "workflow_abandonment", "widget_failure", "search_failure",
  "navigation_backtracking", "honeytoken_access",
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const MAX_METADATA_KEYS = 50;
const MAX_METADATA_VALUE_LEN = 1024;
const MAX_STRING_LEN = 512;

export interface ValidationError {
  field: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  event?: NormalizedEvent;
}

function boundString(value: unknown, maxLen: number): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return String(value).slice(0, maxLen);
  return value.slice(0, maxLen);
}

function isValidTimestamp(value: string): boolean {
  return ISO_TS_RE.test(value);
}

/**
 * Validate a normalized event input and produce a fully-formed NormalizedEvent.
 * Returns ValidationResult with errors if invalid (never throws).
 */
export function validateEvent(input: NormalizedEventInput): ValidationResult {
  const errors: ValidationError[] = [];

  if (!input.event_type || !VALID_EVENT_TYPES.has(input.event_type)) {
    errors.push({ field: "event_type", message: "must be one of authentication, authorization, workflow, application, infrastructure, security" });
  }

  if (!input.service || typeof input.service !== "string") {
    errors.push({ field: "service", message: "required non-empty string" });
  } else {
    input.service = input.service.slice(0, MAX_STRING_LEN);
  }

  if (!input.action || typeof input.action !== "string") {
    errors.push({ field: "action", message: "required non-empty string" });
  } else {
    input.action = input.action.slice(0, MAX_STRING_LEN);
  }

  const timestamp = input.timestamp ?? new Date().toISOString();
  if (!isValidTimestamp(timestamp)) {
    errors.push({ field: "timestamp", message: "must be a valid ISO-8601 timestamp" });
  }

  const environment = input.environment ?? (typeof process !== "undefined" && process.env.NODE_ENV ? process.env.NODE_ENV : "development");
  const boundedEnv: string = boundString(environment, 64) ?? "development";

  const eventId = input.event_id ?? (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
  if (typeof eventId !== "string" || eventId.length < 8 || eventId.length > 128) {
    errors.push({ field: "event_id", message: "must be a string between 8 and 128 chars" });
  }

  const actorRef = input.actor_ref !== undefined ? boundString(input.actor_ref, 128) : null;
  const role = input.role !== undefined ? boundString(input.role, 64) : null;
  const requestId = input.request_id !== undefined ? boundString(input.request_id, 128) : null;
  const traceId = input.trace_id !== undefined ? boundString(input.trace_id, 128) : null;
  const workflowId = input.workflow_id !== undefined ? boundString(input.workflow_id, 128) : null;
  const resourceType = input.resource_type !== undefined ? boundString(input.resource_type, 128) : null;
  const resourceId = input.resource_id !== undefined ? boundString(input.resource_id, 128) : null;
  const reasonCode = input.reason_code !== undefined ? boundString(input.reason_code, 128) : null;
  const authMethod = input.auth_method !== undefined ? boundString(input.auth_method, 64) : null;
  const sessionRef = input.session_ref !== undefined ? boundString(input.session_ref, 128) : null;
  const policyId = input.policy_id !== undefined ? boundString(input.policy_id, 128) : null;
  const resourceScope = input.resource_scope !== undefined ? boundString(input.resource_scope, 128) : null;

  const outcome: EventOutcome = input.outcome ?? "unknown";
  if (!VALID_OUTCOMES.has(outcome)) {
    errors.push({ field: "outcome", message: "must be one of success, failure, denied, partial, unknown" });
  }

  const riskSignals: RiskSignal[] = (Array.isArray(input.risk_signals) ? input.risk_signals : []).filter((s) => VALID_RISK_SIGNALS.has(s));
  if (input.risk_signals && !Array.isArray(input.risk_signals)) {
    errors.push({ field: "risk_signals", message: "must be an array" });
  }
  if (riskSignals.length > 20) {
    errors.push({ field: "risk_signals", message: "max 20 risk signals allowed" });
    riskSignals.length = 20;
  }

  const metadata: Record<string, unknown> = input.metadata && typeof input.metadata === "object" && !Array.isArray(input.metadata)
    ? sanitizeMetadata(input.metadata)
    : {};

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const event: NormalizedEvent = {
    event_id: eventId,
    event_type: input.event_type,
    timestamp,
    environment: boundedEnv,
    service: input.service,
    actor_ref: actorRef,
    role,
    request_id: requestId,
    trace_id: traceId,
    workflow_id: workflowId,
    resource_type: resourceType,
    resource_id: resourceId,
    action: input.action,
    outcome,
    reason_code: reasonCode,
    risk_signals: riskSignals,
    metadata,
    auth_method: authMethod,
    session_ref: sessionRef,
    policy_id: policyId,
    resource_scope: resourceScope,
  };

  return { valid: true, errors: [], event };
}

function sanitizeMetadata(meta: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  let count = 0;
  for (const [k, v] of Object.entries(meta)) {
    if (count >= MAX_METADATA_KEYS) break;
    const key = String(k).slice(0, 64);
    if (isSensitiveKey(key)) {
      out[key] = "[REDACTED]";
      count++;
      continue;
    }
    if (typeof v === "string") {
      out[key] = v.slice(0, MAX_METADATA_VALUE_LEN);
    } else if (typeof v === "number" || typeof v === "boolean" || v === null) {
      out[key] = v;
    } else if (typeof v === "object") {
      out[key] = JSON.stringify(v).slice(0, MAX_METADATA_VALUE_LEN);
    } else {
      out[key] = String(v).slice(0, MAX_METADATA_VALUE_LEN);
    }
    count++;
  }
  return out;
}

const SENSITIVE_KEYS = new Set([
  "password", "pin", "token", "secret", "authorization", "cookie", "set-cookie",
  "password_hash", "pin_hash", "rawpassword", "currentpassword", "newpassword",
  "otp", "access_token", "refresh_token", "csrf", "csrf_token", "x-csrf-token",
  "api_key", "apikey", "private_key", "database_url", "dsn", "session_id",
  "passkey", "credential", "body", "response_body", "request_body",
]);

function isSensitiveKey(key: string): boolean {
  const lower = key.toLowerCase();
  if (SENSITIVE_KEYS.has(lower)) return true;
  return lower.includes("token") || lower.includes("secret") || lower.includes("password") || lower.includes("credential") || lower.includes("key");
}

/** Validate that an already-built NormalizedEvent still conforms (idempotent check). */
export function validateEventShape(event: Partial<NormalizedEvent>): ValidationResult {
  const errors: ValidationError[] = [];
  if (!event.event_id || typeof event.event_id !== "string") {
    errors.push({ field: "event_id", message: "required non-empty string" });
  }
  if (!event.event_type || !VALID_EVENT_TYPES.has(event.event_type)) {
    errors.push({ field: "event_type", message: "required and must be valid" });
  }
  if (!event.timestamp || !isValidTimestamp(event.timestamp)) {
    errors.push({ field: "timestamp", message: "must be a valid ISO-8601 timestamp" });
  }
  if (!event.service || typeof event.service !== "string") {
    errors.push({ field: "service", message: "required non-empty string" });
  }
  if (!event.action || typeof event.action !== "string") {
    errors.push({ field: "action", message: "required non-empty string" });
  }
  if (event.outcome !== undefined && !VALID_OUTCOMES.has(event.outcome)) {
    errors.push({ field: "outcome", message: "must be one of success, failure, denied, partial, unknown" });
  }
  return { valid: errors.length === 0, errors };
}
