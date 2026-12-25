// Phase 2.9 controlled tests: detection pipeline (synthetic, read-only).
// No DB writes, no network, no production load.
import { describe, it, expect, beforeEach } from "vitest";
import { registerInitialRules } from "@/lib/intelligence/detection/rules";
import { evaluateEvent, __resetEvaluatorState } from "@/lib/intelligence/detection/evaluator";
import type { NormalizedEvent } from "@/lib/intelligence/events/schema";

function baseEvent(overrides: Partial<NormalizedEvent> = {}): NormalizedEvent {
  return {
    event_id: `evt-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    event_type: "authorization",
    timestamp: new Date().toISOString(),
    environment: "test",
    service: "audit_logs",
    actor_ref: "user-abc",
    role: "student",
    request_id: "req-1",
    trace_id: null,
    workflow_id: null,
    resource_type: "http_endpoint",
    resource_id: "/api/admin/grades",
    action: "get",
    outcome: "denied",
    reason_code: "INSUFFICIENT_ROLE",
    risk_signals: ["role_violation"],
    metadata: { status_code: 403, required_roles: ["admin", "sysadmin"], path: "/api/admin/grades", method: "GET" },
    auth_method: null,
    session_ref: null,
    policy_id: null,
    resource_scope: "/api/admin/grades",
    ...overrides,
  };
}

describe("detection controlled tests", () => {
  beforeEach(() => {
    registerInitialRules();
    __resetEvaluatorState();
  });

  it("fires role_violation rule for denied student->admin access", () => {
    const evt = baseEvent();
    const results = evaluateEvent(evt);
    expect(results.length).toBeGreaterThan(0);
    const r = results[0];
    expect(r.rule_name).toContain("Role violation");
    expect(r.severity).toBe("S2");
    expect(r.confidence).toBe("CONFIRMED");
  });

  it("does NOT fire for allowed access (false-positive guard)", () => {
    const evt = baseEvent({ outcome: "allowed", reason_code: null, risk_signals: [] });
    const results = evaluateEvent(evt);
    expect(results.length).toBe(0);
  });

  it("suppresses duplicate event_id (idempotent dedup)", () => {
    const evt = baseEvent();
    const first = evaluateEvent(evt);
    const second = evaluateEvent(evt); // same event_id
    expect(first.length).toBeGreaterThan(0);
    expect(second.length).toBe(0);
  });

  it("counts distinct event_ids separately", () => {
    const a = baseEvent({ event_id: "evt-A" });
    const b = baseEvent({ event_id: "evt-B" });
    expect(evaluateEvent(a).length).toBeGreaterThan(0);
    expect(evaluateEvent(b).length).toBeGreaterThan(0);
  });

  it("delayed event (old timestamp) still evaluated deterministically", () => {
    const evt = baseEvent({ timestamp: "2024-01-01T00:00:00.000Z" });
    const results = evaluateEvent(evt);
    // Deterministic rules don't depend on recency for a single event.
    expect(results.length).toBeGreaterThan(0);
  });

  it("S1 critical rule fires for missing authentication (protected data returned without auth)", () => {
    const evt = baseEvent({
      event_type: "authentication",
      event_id: "evt-missing-auth",
      outcome: "success",
      reason_code: "MISSING_AUTHENTICATION",
      risk_signals: ["missing_authentication"],
      metadata: { status_code: 200, path: "/api/secure/data", method: "GET" },
    });
    const results = evaluateEvent(evt);
    const s1 = results.find((r) => r.severity === "S1");
    expect(s1).toBeDefined();
    expect(s1?.confidence).toBe("CONFIRMED");
  });

  it("expiry: old window state cleared after reset, threshold rule re-arms", () => {
    const thresholdId = "evt-threshold-expire";
    // Use brute_force rule: threshold 5 within 15 min.
    const makeEvt = (n: number) =>
      baseEvent({
        event_id: `${thresholdId}-${n}`,
        risk_signals: ["brute_force_indicator"],
        outcome: "denied",
        reason_code: "INVALID_CREDENTIALS",
        metadata: { status_code: 401, path: "/api/login", method: "POST" },
      });

    // First batch: fewer than threshold -> brute_force rule does not fire.
    for (let i = 1; i <= 3; i++) {
      const results = evaluateEvent(makeEvt(i));
      expect(results.find((r) => r.rule_id === "sec.auth.brute_force")).toBeUndefined();
    }

    // Reset clears all window state (expiry of old events).
    __resetEvaluatorState();

    // After reset, still below threshold -> brute_force rule does not fire.
    for (let i = 4; i <= 6; i++) {
      const results = evaluateEvent(makeEvt(i));
      expect(results.find((r) => r.rule_id === "sec.auth.brute_force")).toBeUndefined();
    }
  });
});
