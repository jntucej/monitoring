// src/lib/mcp/security/telemetry.ts
// Centralized Security Telemetry for the external MCP gateway — Phase 5.
//
// Every external connection, request, data access, denial, and security
// event is observable here. Design rules (from the security plan):
//
//   - METRICS use LOW-CARDINALITY labels only (outcome, reason, scope,
//     tool name). User IDs, client IDs, tokens, and arbitrary strings
//     NEVER appear in metric labels — they belong in access-controlled
//     audit events (security-event.ts) and traces.
//   - Every event carries a correlation ID for cross-layer tracing.
//   - Audit persistence failures are counted and exposed (the gateway
//     fails closed for protected operations when the audit pipeline is
//     down — see incident-response.ts).
//   - No tokens, secrets, or full sensitive payloads are ever stored.
//
// This is an in-process counter store for the development phase. The
// Prometheus/Grafana export hook (setMetricsExporterHook) lets the
// operator wire these counters to the existing monitoring stack without
// changing any call site.

import { randomUUID } from "node:crypto";

// ── Metric types ─────────────────────────────────────────────────────────────

export interface SecurityMetricsSnapshot {
  requests_total: number;
  requests_by_outcome: Record<string, number>;
  auth_failures_total: number;
  auth_failures_by_reason: Record<string, number>;
  authorization_denials_total: number;
  authorization_denials_by_reason: Record<string, number>;
  tool_invocations_total: number;
  tool_invocations_by_tool: Record<string, number>;
  records_returned_total: number;
  response_bytes_total: number;
  rate_limit_hits_total: number;
  rate_limit_hits_by_scope: Record<string, number>;
  revocations_total: number;
  revocations_by_scope: Record<string, number>;
  audit_write_failures_total: number;
  external_write_attempts_total: number;
  request_duration_count: number;
  request_duration_buckets: {
    lt_100ms: number;
    lt_1s: number;
    gte_1s: number;
  };
}

// ── In-process counters ──────────────────────────────────────────────────────

interface Counters {
  requests_total: number;
  requests_by_outcome: Map<string, number>;
  auth_failures_total: number;
  auth_failures_by_reason: Map<string, number>;
  authorization_denials_total: number;
  authorization_denials_by_reason: Map<string, number>;
  tool_invocations_total: number;
  tool_invocations_by_tool: Map<string, number>;
  records_returned_total: number;
  response_bytes_total: number;
  rate_limit_hits_total: number;
  rate_limit_hits_by_scope: Map<string, number>;
  revocations_total: number;
  revocations_by_scope: Map<string, number>;
  audit_write_failures_total: number;
  external_write_attempts_total: number;
  duration_count: number;
  duration_lt_100ms: number;
  duration_lt_1s: number;
  duration_gte_1s: number;
}

function emptyCounters(): Counters {
  return {
    requests_total: 0,
    requests_by_outcome: new Map(),
    auth_failures_total: 0,
    auth_failures_by_reason: new Map(),
    authorization_denials_total: 0,
    authorization_denials_by_reason: new Map(),
    tool_invocations_total: 0,
    tool_invocations_by_tool: new Map(),
    records_returned_total: 0,
    response_bytes_total: 0,
    rate_limit_hits_total: 0,
    rate_limit_hits_by_scope: new Map(),
    revocations_total: 0,
    revocations_by_scope: new Map(),
    audit_write_failures_total: 0,
    external_write_attempts_total: 0,
    duration_count: 0,
    duration_lt_100ms: 0,
    duration_lt_1s: 0,
    duration_gte_1s: 0,
  };
}

let counters = emptyCounters();

function bump(map: Map<string, number>, key: string, by = 1): void {
  map.set(key, (map.get(key) ?? 0) + by);
}

function observeDuration(durationMs: number): void {
  counters.duration_count += 1;
  if (durationMs < 100) counters.duration_lt_100ms += 1;
  else if (durationMs < 1000) counters.duration_lt_1s += 1;
  else counters.duration_gte_1s += 1;
}

// ── Recording API (called by the gateway) ───────────────────────────────────

export function recordMcpRequest(input: {
  outcome: "allowed" | "denied" | "error";
  route?: string;
  durationMs?: number;
}): void {
  counters.requests_total += 1;
  bump(counters.requests_by_outcome, input.outcome);
  if (typeof input.durationMs === "number") observeDuration(input.durationMs);
  notifyExporter();
}

export function recordMcpAuthFailure(input: { reason: string }): void {
  counters.auth_failures_total += 1;
  bump(counters.auth_failures_by_reason, input.reason);
  notifyExporter();
}

export function recordMcpAuthorizationDenial(input: { reason: string }): void {
  counters.authorization_denials_total += 1;
  bump(counters.authorization_denials_by_reason, input.reason);
  notifyExporter();
}

export function recordMcpToolInvocation(input: {
  tool: string;
  records: number;
  bytes: number;
  durationMs: number;
}): void {
  counters.tool_invocations_total += 1;
  bump(counters.tool_invocations_by_tool, input.tool);
  counters.records_returned_total += input.records;
  counters.response_bytes_total += input.bytes;
  observeDuration(input.durationMs);
  notifyExporter();
}

export function recordMcpRateLimitHit(input: { scope: string }): void {
  counters.rate_limit_hits_total += 1;
  bump(counters.rate_limit_hits_by_scope, input.scope);
  notifyExporter();
}

export function recordMcpRevocation(input: { scope: string }): void {
  counters.revocations_total += 1;
  bump(counters.revocations_by_scope, input.scope);
  notifyExporter();
}

export function recordMcpAuditWriteFailure(): void {
  counters.audit_write_failures_total += 1;
  notifyExporter();
}

export function recordExternalWriteAttempt(input: { attempted: string }): void {
  counters.external_write_attempts_total += 1;
  notifyExporter();
}

// ── Snapshot ─────────────────────────────────────────────────────────────────

function mapToRecord(m: Map<string, number>): Record<string, number> {
  return Object.fromEntries(m.entries());
}

export function getSecurityMetricsSnapshot(): SecurityMetricsSnapshot {
  return {
    requests_total: counters.requests_total,
    requests_by_outcome: mapToRecord(counters.requests_by_outcome),
    auth_failures_total: counters.auth_failures_total,
    auth_failures_by_reason: mapToRecord(counters.auth_failures_by_reason),
    authorization_denials_total: counters.authorization_denials_total,
    authorization_denials_by_reason: mapToRecord(
      counters.authorization_denials_by_reason,
    ),
    tool_invocations_total: counters.tool_invocations_total,
    tool_invocations_by_tool: mapToRecord(counters.tool_invocations_by_tool),
    records_returned_total: counters.records_returned_total,
    response_bytes_total: counters.response_bytes_total,
    rate_limit_hits_total: counters.rate_limit_hits_total,
    rate_limit_hits_by_scope: mapToRecord(counters.rate_limit_hits_by_scope),
    revocations_total: counters.revocations_total,
    revocations_by_scope: mapToRecord(counters.revocations_by_scope),
    audit_write_failures_total: counters.audit_write_failures_total,
    external_write_attempts_total: counters.external_write_attempts_total,
    request_duration_count: counters.duration_count,
    request_duration_buckets: {
      lt_100ms: counters.duration_lt_100ms,
      lt_1s: counters.duration_lt_1s,
      gte_1s: counters.duration_gte_1s,
    },
  };
}

export function resetSecurityMetricsForTests(): void {
  counters = emptyCounters();
  exporterHook = null;
}

// ── Prometheus/Grafana export hook ──────────────────────────────────────────

type MetricsExporter = (snapshot: SecurityMetricsSnapshot) => void | Promise<void>;
let exporterHook: MetricsExporter | null = null;

export function setMetricsExporterHook(hook: MetricsExporter | null): void {
  exporterHook = hook;
}

function notifyExporter(): void {
  if (!exporterHook) return;
  try {
    void exporterHook(getSecurityMetricsSnapshot());
  } catch {
    // Exporter failure must never break request handling.
  }
}

// ── Security events ──────────────────────────────────────────────────────────

export type McpSecurityEventType =
  | "mcp.request.received"
  | "mcp.request.allowed"
  | "mcp.request.denied"
  | "mcp.auth.failed"
  | "mcp.authorization.denied"
  | "mcp.tool.invoked"
  | "mcp.tool.denied"
  | "mcp.rate_limit.hit"
  | "mcp.revocation"
  | "mcp.audit.write_failure"
  | "mcp.external_write_attempt"
  | "mcp.kill_switch.toggled";

export interface McpSecurityEvent {
  eventId: string;
  timestamp: string;
  eventType: McpSecurityEventType;
  clientId: string | null;
  userId: string | null;
  tool: string | null;
  resourceCategory: string | null;
  authorization: "allowed" | "denied" | "pending" | "error";
  reason: string | null;
  recordsReturned: number | null;
  durationMs: number | null;
  correlationId: string;
  policyVersion: string;
}

const FORBIDDEN_EVENT_KEYS = new Set([
  "token",
  "accessToken",
  "access_token",
  "clientSecret",
  "client_secret",
  "secret",
  "password",
  "authorization",
  "cookie",
  "payload",
  "response",
  "requestBody",
  "request_body",
]);

/**
 * Build a structured security event. Strips any sensitive fields the caller
 * may have smuggled in (tokens, secrets, full payloads) — events carry only
 * low-sensitivity attributes plus the correlation ID.
 */
export function buildSecurityEvent(
  input: Partial<McpSecurityEvent> & Record<string, unknown>,
): McpSecurityEvent {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (FORBIDDEN_EVENT_KEYS.has(key)) continue;
    clean[key] = value;
  }
  return {
    eventId: randomUUID(),
    timestamp: new Date().toISOString(),
    eventType: (clean.eventType as McpSecurityEventType) ?? "mcp.request.received",
    clientId: (clean.clientId as string) ?? null,
    userId: (clean.userId as string) ?? null,
    tool: (clean.tool as string) ?? null,
    resourceCategory: (clean.resourceCategory as string) ?? null,
    authorization:
      (clean.authorization as McpSecurityEvent["authorization"]) ?? "pending",
    reason: (clean.reason as string) ?? null,
    recordsReturned:
      typeof clean.recordsReturned === "number" ? clean.recordsReturned : null,
    durationMs: typeof clean.durationMs === "number" ? clean.durationMs : null,
    correlationId:
      (clean.correlationId as string) ||
      `corr_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
    policyVersion: (clean.policyVersion as string) ?? "external-mcp-v1",
  };
}