/**
 * src/lib/intelligence/events/normalize.ts
 *
 * Convert existing UniversityOS source events into the normalized event
 * contract. Sources verified in Phase 0:
 *   - api_metrics (public.api_metrics table)
 *   - audit_logs (public.audit_logs table)
 *   - audit_events (public.audit_events table)
 *   - rate-limit / csrf / dpop / login-lockout / deception (lib modules)
 *   - ServerGuard IDS integration
 *   - Prometheus / Loki telemetry
 *
 * Each normalizer extracts only allowlisted, non-sensitive context. It never
 * reads full request bodies, response payloads, tokens, or student records.
 */

import type { NormalizedEventInput, EventType, EventOutcome, RiskSignal } from "./schema";
import { validateEvent } from "./validate";
import { redactMetadata } from "./redact";

/** Normalize an api_metrics row into a security/operational event. */
export function normalizeApiMetrics(row: {
  path?: string | null;
  route?: string | null;
  method?: string | null;
  status_code?: number | null;
  response_time?: number | null;
  error?: string | null;
  request_id?: string | null;
  user_id?: string | null;
  role?: string | null;
  csrf_result?: string | null;
  rate_limit_hit?: boolean | null;
  timestamp?: string | null;
}): NormalizedEventInput {
  const statusCode = Number(row.status_code ?? 0);
  const outcome: EventOutcome =
    statusCode >= 500 ? "failure"
    : statusCode >= 400 ? "denied"
    : statusCode >= 200 && statusCode < 300 ? "success"
    : "unknown";

  const riskSignals: RiskSignal[] = [];
  if (statusCode === 401) riskSignals.push("missing_authentication");
  if (statusCode === 403) riskSignals.push("role_violation");
  if (row.rate_limit_hit === true) riskSignals.push("rate_limit_saturation");
  if (row.csrf_result && row.csrf_result !== "exempt") riskSignals.push("csrf_failure");
  if (statusCode >= 500) riskSignals.push("api_5xx_spike");
  if (row.response_time != null && Number(row.response_time) > 2000) riskSignals.push("latency_degradation");

  const metadata = redactMetadata({
    path: row.path ?? null,
    route: row.route ?? null,
    method: row.method ?? null,
    status_code: statusCode,
    response_time_ms: row.response_time ?? null,
    error: row.error ?? null,
    csrf_result: row.csrf_result ?? null,
  });

  return {
    event_type: "application",
    timestamp: row.timestamp ?? undefined,
    service: "api_metrics",
    actor_ref: row.user_id ?? null,
    role: row.role ?? null,
    request_id: row.request_id ?? null,
    resource_type: "http_endpoint",
    resource_id: row.route ?? null,
    action: `${row.method ?? "UNKNOWN"} ${row.route ?? row.path ?? "unknown"}`,
    outcome,
    reason_code: row.error ?? (statusCode >= 400 ? "http_error" : null),
    risk_signals: riskSignals,
    metadata,
  };
}

/** Normalize an audit_logs row into an event. */
export function normalizeAuditLog(row: {
  id?: string | null;
  action?: string | null;
  user_id?: string | null;
  user_name?: string | null;
  user_role?: string | null;
  details?: Record<string, unknown> | string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  timestamp?: string | null;
}): NormalizedEventInput {
  const details = typeof row.details === "string" ? parseDetails(row.details) : (row.details ?? {});
  const redacted = redactMetadata(details);

  const outcome: EventOutcome =
    row.action?.toUpperCase().includes("DENIED") || row.action?.toUpperCase().includes("FAILED")
      ? "denied"
      : row.action?.toUpperCase().includes("ERROR")
        ? "failure"
        : "success";

  const riskSignals: RiskSignal[] = [];
  const actionUpper = (row.action ?? "").toUpperCase();
  if (actionUpper.includes("ROLE_CHANGED") || actionUpper.includes("PERMISSION_CHANGED")) riskSignals.push("privilege_escalation");
  if (actionUpper.includes("DATA_EXPORTED") || actionUpper.includes("ADMIN_EXPORT")) riskSignals.push("unusual_export");
  if (actionUpper.includes("LOGIN_FAILED")) riskSignals.push("invalid_token");
  if (actionUpper.includes("SESSION_FORCE_REVOKED")) riskSignals.push("revoked_session");

  return {
    event_type: "security",
    timestamp: row.timestamp ?? undefined,
    service: "audit_logs",
    actor_ref: row.user_id ?? null,
    role: row.user_role ?? null,
    request_id: (redacted.request_id as string | undefined) ?? null,
    trace_id: (redacted.trace_id as string | undefined) ?? null,
    resource_type: "audit_record",
    resource_id: row.id ?? null,
    action: row.action ?? "audit_event",
    outcome,
    reason_code: (redacted.reason_code as string | undefined) ?? null,
    risk_signals: riskSignals,
    metadata: {
      ip_address: row.ip_address ?? null,
      user_agent: row.user_agent ?? null,
      ...redacted,
    },
  };
}

/** Normalize an audit_events row into an event. */
export function normalizeAuditEvent(row: {
  event_id?: string | null;
  actor_id?: string | null;
  actor_type?: string | null;
  role_context?: string | null;
  entity_scope?: string | null;
  action?: string | null;
  resource?: string | null;
  resource_id?: string | null;
  delegation_id?: string | null;
  before_state?: Record<string, unknown> | null;
  after_state?: Record<string, unknown> | null;
  latency_ms?: number | null;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at?: string | null;
}): NormalizedEventInput {
  const outcome: EventOutcome =
    (row.action ?? "").toUpperCase().includes("FAILED") || (row.action ?? "").toUpperCase().includes("ERROR")
      ? "failure"
      : "success";

  const riskSignals: RiskSignal[] = [];
  const actionUpper = (row.action ?? "").toUpperCase();
  if (actionUpper.includes("UNAUTHORIZED") || actionUpper.includes("FORBIDDEN")) riskSignals.push("role_violation");
  if (actionUpper.includes("DATA_ACCESS") || actionUpper.includes("EXPORT")) riskSignals.push("sensitive_resource_access");

  const metadata = redactMetadata({
    actor_type: row.actor_type ?? null,
    entity_scope: row.entity_scope ?? null,
    delegation_id: row.delegation_id ?? null,
    latency_ms: row.latency_ms ?? null,
    ip_address: row.ip_address ?? null,
    user_agent: row.user_agent ?? null,
    before_state: row.before_state ?? null,
    after_state: row.after_state ?? null,
  });

  return {
    event_id: row.event_id ?? undefined,
    event_type: "security",
    timestamp: row.created_at ?? undefined,
    service: "audit_events",
    actor_ref: row.actor_id ?? null,
    role: row.role_context ?? null,
    resource_type: row.resource ?? null,
    resource_id: row.resource_id ?? null,
    action: row.action ?? "audit_event",
    outcome,
    reason_code: null,
    risk_signals: riskSignals,
    metadata,
    resource_scope: row.entity_scope ?? null,
  };
}

/** Normalize a deception/honeytoken trip into a critical security event. */
export function normalizeDeceptionTrip(context: {
  tokenKind: string;
  ip?: string | null;
  userAgent?: string | null;
  attemptedIdentifier?: string | null;
  details?: Record<string, unknown> | null;
  timestamp?: string | null;
}): NormalizedEventInput {
  const redacted = redactMetadata(context.details ?? {});
  return {
    event_type: "security",
    timestamp: context.timestamp ?? undefined,
    service: "deception",
    actor_ref: context.attemptedIdentifier ?? null,
    request_id: null,
    resource_type: "canary",
    resource_id: context.tokenKind,
    action: "deception_token_accessed",
    outcome: "failure",
    reason_code: "honeytoken_tripped",
    risk_signals: ["canary_access", "honeytoken_access"],
    metadata: {
      ip: context.ip ?? null,
      user_agent: context.userAgent ?? null,
      token_kind: context.tokenKind,
      ...redacted,
    },
  };
}

/** Normalize a rate-limit hit event. */
export function normalizeRateLimitHit(context: {
  identifier?: string | null;
  route?: string | null;
  category?: string | null;
  timestamp?: string | null;
  request_id?: string | null;
}): NormalizedEventInput {
  return {
    event_type: "security",
    timestamp: context.timestamp ?? undefined,
    service: "rate_limit",
    actor_ref: context.identifier ?? null,
    request_id: context.request_id ?? null,
    resource_type: "http_endpoint",
    resource_id: context.route ?? null,
    action: "rate_limit_hit",
    outcome: "denied",
    reason_code: "rate_limit_exceeded",
    risk_signals: ["rate_limit_saturation"],
    metadata: {
      category: context.category ?? null,
      route: context.route ?? null,
    },
  };
}

/** Normalize a CSRF failure event. */
export function normalizeCsrfFailure(context: {
  route?: string | null;
  request_id?: string | null;
  timestamp?: string | null;
}): NormalizedEventInput {
  return {
    event_type: "security",
    timestamp: context.timestamp ?? undefined,
    service: "csrf",
    actor_ref: null,
    request_id: context.request_id ?? null,
    resource_type: "http_endpoint",
    resource_id: context.route ?? null,
    action: "csrf_validation_failure",
    outcome: "denied",
    reason_code: "csrf_token_invalid",
    risk_signals: ["csrf_failure"],
    metadata: { route: context.route ?? null },
  };
}

/** Normalize a DPoP proof failure event. */
export function normalizeDpopFailure(context: {
  route?: string | null;
  request_id?: string | null;
  timestamp?: string | null;
}): NormalizedEventInput {
  return {
    event_type: "authentication",
    timestamp: context.timestamp ?? undefined,
    service: "dpop",
    actor_ref: null,
    request_id: context.request_id ?? null,
    resource_type: "http_endpoint",
    resource_id: context.route ?? null,
    action: "dpop_proof_invalid",
    outcome: "denied",
    reason_code: "proof_of_possession_failure",
    risk_signals: ["dpop_proof_invalid"],
    metadata: { route: context.route ?? null },
  };
}

/** Normalize a login lockout event. */
export function normalizeLockout(context: {
  identifier?: string | null;
  channel?: string | null;
  locked?: boolean;
  timestamp?: string | null;
}): NormalizedEventInput {
  return {
    event_type: "authentication",
    timestamp: context.timestamp ?? undefined,
    service: "login_lockout",
    actor_ref: context.identifier ?? null,
    action: context.locked ? "account_lockout" : "failed_login",
    outcome: "denied",
    reason_code: context.locked ? "account_locked" : "authentication_failure",
    risk_signals: context.locked ? ["account_lockout", "brute_force_indicator"] : ["invalid_token"],
    metadata: { channel: context.channel ?? null, locked: context.locked },
  };
}

/** Normalize a ServerGuard IDS event. */
export function normalizeServerGuardEvent(event: {
  id?: string | null;
  severity?: string | null;
  source?: string | null;
  message?: string | null;
  timestamp?: string | null;
  acknowledged?: boolean | null;
}): NormalizedEventInput {
  return {
    event_type: "security",
    timestamp: event.timestamp ?? undefined,
    service: "serverguard",
    actor_ref: null,
    resource_type: "ids_event",
    resource_id: event.id ?? null,
    action: "ids_alert",
    outcome: "failure",
    reason_code: null,
    risk_signals: [],
    metadata: {
      severity: event.severity ?? null,
      source: event.source ?? null,
      message: event.message ?? null,
      acknowledged: event.acknowledged ?? null,
    },
  };
}

function parseDetails(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : { value: raw };
  } catch {
    return { value: raw };
  }
}

/** Validate and build a NormalizedEvent from a NormalizedEventInput. Returns null if invalid. */
export function buildEvent(input: NormalizedEventInput): { event: NormalizedEventInput; errors: string[] } | null {
  const result = validateEvent(input);
  if (!result.valid) return null;
  return { event: result.event!, errors: [] };
}
