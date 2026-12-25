/**
 * src/lib/intelligence/events/schema.ts
 *
 * Normalized security and operational event contract for Phase 2.
 *
 * Every detector consumes events that conform to this contract. The contract
 * is intentionally narrow: it carries correlation identifiers and allowlisted
 * context only. Sensitive data (tokens, passwords, full student records,
 * response bodies) must NEVER appear here.
 *
 * Design decisions:
 * - event_id: unique per event, used for idempotent/dedup processing.
 * - event_type: broad category (authentication, authorization, workflow,
 *   application, infrastructure, security).
 * - action: specific verb (read, create, update, delete, export, approve,
 *   login, deny, export).
 * - outcome: success | failure | denied | partial | unknown.
 * - actor_ref: pseudonymous user/service reference (UUID or hash), never PII.
 * - metadata: strictly allowlisted non-sensitive context.
 * - severity/confidence: populated by the detection engine, not the source.
 *
 * Source modules are verified against Phase 0: api_metrics, audit_logs,
 * audit_events, rate-limit, csrf, dpop, login-lockout, deception, ServerGuard,
 * Prometheus, Loki.
 */

export type EventType =
  | "authentication"
  | "authorization"
  | "workflow"
  | "application"
  | "infrastructure"
  | "security";

export type EventOutcome = "success" | "failure" | "denied" | "partial" | "unknown";

export type RiskSignal =
  | "missing_authentication"
  | "invalid_token"
  | "expired_token"
  | "revoked_session"
  | "dpop_proof_invalid"
  | "csrf_failure"
  | "brute_force_indicator"
  | "account_lockout"
  | "role_violation"
  | "resource_scope_violation"
  | "cross_user_access"
  | "cross_department_access"
  | "privilege_escalation"
  | "abnormal_read_volume"
  | "unusual_export"
  | "sensitive_resource_access"
  | "canary_access"
  | "large_response"
  | "repeated_enumeration"
  | "unusual_download"
  | "unusual_access_combination"
  | "api_5xx_spike"
  | "latency_degradation"
  | "rate_limit_saturation"
  | "database_pressure"
  | "slow_query"
  | "redis_failure"
  | "worker_backlog"
  | "failed_job"
  | "attendance_failure"
  | "stuck_confirmation"
  | "report_failure"
  | "notification_failure"
  | "missing_telemetry"
  | "stale_monitoring"
  | "workflow_abandonment"
  | "widget_failure"
  | "search_failure"
  | "navigation_backtracking"
  | "honeytoken_access";

export interface NormalizedEvent {
  /** Unique event identifier — used for idempotent/dedup processing. */
  event_id: string;
  /** Broad event category. */
  event_type: EventType;
  /** Event occurrence time (ISO-8601, validated). */
  timestamp: string;
  /** Deployment environment. */
  environment: string;
  /** Originating service/component. */
  service: string;
  /** Pseudonymous actor reference (UUID or hash — never PII). */
  actor_ref: string | null;
  /** Verified role at event time. */
  role: string | null;
  /** HTTP request correlation identifier. */
  request_id: string | null;
  /** Distributed trace correlation identifier. */
  trace_id: string | null;
  /** Business workflow correlation identifier. */
  workflow_id: string | null;
  /** Resource category being acted upon. */
  resource_type: string | null;
  /** Specific resource identifier (allowlisted, non-sensitive). */
  resource_id: string | null;
  /** Action verb. */
  action: string;
  /** Operation outcome. */
  outcome: EventOutcome;
  /** Structured reason for the outcome. */
  reason_code: string | null;
  /** Relevant detection indicators (never sensitive payloads). */
  risk_signals: RiskSignal[];
  /** Strictly allowlisted non-sensitive context. */
  metadata: Record<string, unknown>;
  /** Security-specific: authentication method used. */
  auth_method: string | null;
  /** Security-specific: session reference. */
  session_ref: string | null;
  /** Security-specific: policy ID that was evaluated. */
  policy_id: string | null;
  /** Security-specific: resource scope evaluated. */
  resource_scope: string | null;
}

/** Minimal fields required to construct a normalized event. */
export interface NormalizedEventInput {
  /** Unique event identifier — optional, minted if absent. */
  event_id?: string;
  event_type: EventType;
  timestamp?: string;
  environment?: string;
  service: string;
  actor_ref?: string | null;
  role?: string | null;
  request_id?: string | null;
  trace_id?: string | null;
  workflow_id?: string | null;
  resource_type?: string | null;
  resource_id?: string | null;
  action: string;
  outcome?: EventOutcome;
  reason_code?: string | null;
  risk_signals?: RiskSignal[];
  metadata?: Record<string, unknown>;
  auth_method?: string | null;
  session_ref?: string | null;
  policy_id?: string | null;
  resource_scope?: string | null;
}

/** Environment detection: prefer explicit env, fall back to NODE_ENV/VERCEL_ENV. */
export function resolveEnvironment(): string {
  if (process.env.NEXT_PUBLIC_ENVIRONMENT) return process.env.NEXT_PUBLIC_ENVIRONMENT;
  if (process.env.ENVIRONMENT) return process.env.ENVIRONMENT;
  if (process.env.NODE_ENV) return process.env.NODE_ENV;
  return "development";
}

export const DEFAULT_SERVICE = "universityos";
