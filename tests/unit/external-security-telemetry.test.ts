/**
 * tests/unit/external-security-telemetry.test.ts — Phase 5: Centralized
 * security telemetry for the external MCP gateway.
 *
 * Requirement: every external connection, request, data access, denial, and
 * security-relevant event must be observable. Metrics use LOW cardinality
 * labels (no user IDs, no tokens). Events carry correlation IDs. Audit
 * persistence failures are recorded (fail-closed for protected operations).
 *
 * RED-first: written against src/lib/mcp/security/telemetry.ts.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async () => ({ rows: [] })),
  poolQuery: vi.fn(async () => ({ rows: [] })),
}));

import {
  recordMcpRequest,
  recordMcpAuthFailure,
  recordMcpAuthorizationDenial,
  recordMcpToolInvocation,
  recordMcpRateLimitHit,
  recordMcpRevocation,
  recordMcpAuditWriteFailure,
  recordExternalWriteAttempt,
  getSecurityMetricsSnapshot,
  resetSecurityMetricsForTests,
  buildSecurityEvent,
  type McpSecurityEvent,
} from "@/lib/mcp/security/telemetry";

beforeEach(() => {
  resetSecurityMetricsForTests();
  vi.clearAllMocks();
});

describe("metric counters (low cardinality)", () => {
  it("counts requests by outcome label only (no user/client ids in labels)", () => {
    recordMcpRequest({ outcome: "allowed", route: "/api/mcp" });
    recordMcpRequest({ outcome: "allowed", route: "/api/mcp" });
    recordMcpRequest({ outcome: "denied", route: "/api/mcp" });
    const snap = getSecurityMetricsSnapshot();
    expect(snap.requests_total).toBe(3);
    expect(snap.requests_by_outcome.allowed).toBe(2);
    expect(snap.requests_by_outcome.denied).toBe(1);
  });

  it("counts auth failures and authorization denials separately", () => {
    recordMcpAuthFailure({ reason: "invalid_token" });
    recordMcpAuthFailure({ reason: "expired_token" });
    recordMcpAuthorizationDenial({ reason: "cross_department" });
    const snap = getSecurityMetricsSnapshot();
    expect(snap.auth_failures_total).toBe(2);
    expect(snap.authorization_denials_total).toBe(1);
    expect(snap.authorization_denials_by_reason.cross_department).toBe(1);
  });

  it("counts tool invocations, records returned, and response bytes", () => {
    recordMcpToolInvocation({ tool: "academic.get_my_profile", records: 1, bytes: 512, durationMs: 40 });
    recordMcpToolInvocation({ tool: "academic.get_my_profile", records: 3, bytes: 1024, durationMs: 60 });
    const snap = getSecurityMetricsSnapshot();
    expect(snap.tool_invocations_total).toBe(2);
    expect(snap.records_returned_total).toBe(4);
    expect(snap.response_bytes_total).toBe(1536);
    expect(snap.tool_invocations_by_tool["academic.get_my_profile"]).toBe(2);
  });

  it("counts rate-limit hits, revocations, audit failures, and external write attempts", () => {
    recordMcpRateLimitHit({ scope: "client" });
    recordMcpRevocation({ scope: "client" });
    recordMcpAuditWriteFailure();
    recordExternalWriteAttempt({ attempted: "academic.delete_student" });
    const snap = getSecurityMetricsSnapshot();
    expect(snap.rate_limit_hits_total).toBe(1);
    expect(snap.revocations_total).toBe(1);
    expect(snap.audit_write_failures_total).toBe(1);
    expect(snap.external_write_attempts_total).toBe(1);
  });

  it("tracks request duration histogram buckets", () => {
    recordMcpRequest({ outcome: "allowed", route: "/api/mcp", durationMs: 25 });
    recordMcpRequest({ outcome: "allowed", route: "/api/mcp", durationMs: 250 });
    recordMcpRequest({ outcome: "allowed", route: "/api/mcp", durationMs: 2500 });
    const snap = getSecurityMetricsSnapshot();
    expect(snap.request_duration_count).toBe(3);
    expect(snap.request_duration_buckets.lt_100ms).toBe(1);
    expect(snap.request_duration_buckets.lt_1s).toBe(1);
    expect(snap.request_duration_buckets.gte_1s).toBe(1);
  });
});

describe("security event construction", () => {
  it("builds an event with server-generated id, timestamp, and correlation id", () => {
    const ev = buildSecurityEvent({
      eventType: "mcp.tool.invoked",
      clientId: "c-1",
      userId: "u-1",
      tool: "academic.get_my_profile",
      resourceCategory: "academic",
      authorization: "allowed",
      recordsReturned: 2,
      durationMs: 10,
      correlationId: "corr-123",
    });
    expect(ev.eventId).toMatch(/^[0-9a-f-]{36}$/);
    expect(ev.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(ev.correlationId).toBe("corr-123");
    expect(ev.eventType).toBe("mcp.tool.invoked");
  });

  it("never includes tokens, secrets, or full payloads in events", () => {
    const ev = buildSecurityEvent({
      eventType: "mcp.auth.failed",
      clientId: "c-1",
      authorization: "denied",
      correlationId: "corr-1",
      // Attempt to smuggle sensitive fields — they must be stripped.
      ...( {
        token: "Bearer secret",
        clientSecret: "cejs_abc",
        payload: { ssn: "123-45-6789" },
      } as object),
    } as Partial<McpSecurityEvent> & Record<string, unknown>);
    const serialized = JSON.stringify(ev);
    expect(serialized).not.toContain("Bearer secret");
    expect(serialized).not.toContain("cejs_abc");
    expect(serialized).not.toContain("123-45-6789");
    // The smuggled keys must not survive on the event object at all.
    expect((ev as Record<string, unknown>).token).toBeUndefined();
    expect((ev as Record<string, unknown>).clientSecret).toBeUndefined();
    expect((ev as Record<string, unknown>).payload).toBeUndefined();
  });

  it("assigns a fresh correlation id when none is provided", () => {
    const ev = buildSecurityEvent({
      eventType: "mcp.request.received",
      authorization: "pending",
    });
    expect(ev.correlationId).toBeTruthy();
    expect(ev.correlationId.length).toBeGreaterThan(8);
  });
});

describe("audit write failure tracking", () => {
  it("increments the failure counter and exposes it in the snapshot", () => {
    recordMcpAuditWriteFailure();
    recordMcpAuditWriteFailure();
    const snap = getSecurityMetricsSnapshot();
    expect(snap.audit_write_failures_total).toBe(2);
  });
});