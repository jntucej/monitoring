/**
 * tests/unit/external-threat-detection.test.ts — Phase 7: Threat detection
 * rules for the external MCP gateway.
 *
 * Requirement: don't just collect logs — build actual detection rules.
 * Detect repeated auth failures, invalid audiences, revoked-token reuse,
 * permission probing, enumeration, bulk extraction, abnormal rates, and
 * cross-department/user access attempts. Provide risk scoring and evidence
 * explaining WHY an alert fired. Thresholds are configurable (calibratable
 * against real baseline traffic), not arbitrary fixed numbers.
 *
 * RED-first: written against src/lib/mcp/security/threat-detection.ts.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async () => ({ rows: [] })),
  poolQuery: vi.fn(async () => ({ rows: [] })),
}));

import {
  recordAuthAttempt,
  recordAuthorizationEvent,
  recordDataAccess,
  evaluateThreats,
  getThreatAlerts,
  resetThreatDetectionForTests,
  type ThreatThresholds,
} from "@/lib/mcp/security/threat-detection";

const customThresholds: ThreatThresholds = {
  authFailureWindow: 5,
  authFailureThreshold: 3,
  denialWindow: 5,
  denialThreshold: 3,
  enumerationThreshold: 4,
  bulkRecordsThreshold: 1000,
  rateWindowMs: 60_000,
  rateThreshold: 10,
};

beforeEach(() => {
  resetThreatDetectionForTests();
  vi.clearAllMocks();
});

describe("authentication attack detection", () => {
  it("alerts after repeated invalid-token attempts within the window", () => {
    for (let i = 0; i < customThresholds.authFailureThreshold; i++) {
      recordAuthAttempt({ clientId: "c-1", success: false, reason: "invalid_token" });
    }
    const alerts = evaluateThreats(customThresholds);
    const authAlert = alerts.find((a) => a.rule === "authentication_attack");
    expect(authAlert).toBeDefined();
    expect(authAlert!.severity).toBe("high");
    expect(authAlert!.evidence).toContain("invalid_token");
  });

  it("does not alert below the threshold", () => {
    recordAuthAttempt({ clientId: "c-1", success: false, reason: "invalid_token" });
    recordAuthAttempt({ clientId: "c-1", success: false, reason: "invalid_token" });
    const alerts = evaluateThreats(customThresholds);
    expect(alerts.find((a) => a.rule === "authentication_attack")).toBeUndefined();
  });

  it("tracks per client independently", () => {
    for (let i = 0; i < customThresholds.authFailureThreshold; i++) {
      recordAuthAttempt({ clientId: "c-a", success: false, reason: "invalid_token" });
    }
    const alerts = evaluateThreats(customThresholds);
    const targets = alerts
      .filter((a) => a.rule === "authentication_attack")
      .map((a) => a.clientId);
    expect(targets).toContain("c-a");
    expect(targets).not.toContain("c-b");
  });

  it("detects revoked-token reuse as a distinct signal", () => {
    recordAuthAttempt({ clientId: "c-1", success: false, reason: "revoked_token" });
    recordAuthAttempt({ clientId: "c-1", success: false, reason: "revoked_token" });
    recordAuthAttempt({ clientId: "c-1", success: false, reason: "revoked_token" });
    const alerts = evaluateThreats(customThresholds);
    const reuse = alerts.find((a) => a.rule === "revoked_token_reuse");
    expect(reuse).toBeDefined();
    expect(reuse!.severity).toBe("critical");
  });
});

describe("permission probing detection", () => {
  it("alerts when a client generates many authorization denials", () => {
    for (let i = 0; i < customThresholds.denialThreshold; i++) {
      recordAuthorizationEvent({ clientId: "c-1", allowed: false, reason: "missing_scope" });
    }
    const alerts = evaluateThreats(customThresholds);
    const probing = alerts.find((a) => a.rule === "permission_probing");
    expect(probing).toBeDefined();
    expect(probing!.severity).toBe("medium");
  });

  it("does not alert on allowed requests", () => {
    for (let i = 0; i < 10; i++) {
      recordAuthorizationEvent({ clientId: "c-1", allowed: true, reason: null });
    }
    const alerts = evaluateThreats(customThresholds);
    expect(alerts.find((a) => a.rule === "permission_probing")).toBeUndefined();
  });
});

describe("data enumeration + bulk extraction detection", () => {
  it("flags sequential enumeration from access records", () => {
    for (const id of ["10", "11", "12", "13", "14"]) {
      recordDataAccess({ clientId: "c-1", userId: "u-1", resourceIds: [id], recordsReturned: 1 });
    }
    const alerts = evaluateThreats(customThresholds);
    const enumAlert = alerts.find((a) => a.rule === "data_enumeration");
    expect(enumAlert).toBeDefined();
  });

  it("flags bulk extraction when records returned exceed the threshold", () => {
    recordDataAccess({
      clientId: "c-1",
      userId: "u-1",
      resourceIds: ["x"],
      recordsReturned: customThresholds.bulkRecordsThreshold + 1,
    });
    const alerts = evaluateThreats(customThresholds);
    const bulk = alerts.find((a) => a.rule === "bulk_extraction");
    expect(bulk).toBeDefined();
    expect(bulk!.severity).toBe("high");
  });
});

describe("abnormal request rate detection", () => {
  it("alerts when a client exceeds the rate threshold in the window", () => {
    for (let i = 0; i < customThresholds.rateThreshold + 2; i++) {
      recordDataAccess({ clientId: "c-1", userId: "u-1", resourceIds: ["a"], recordsReturned: 1 });
    }
    const alerts = evaluateThreats(customThresholds);
    const rate = alerts.find((a) => a.rule === "abnormal_request_rate");
    expect(rate).toBeDefined();
  });
});

describe("cross-department / cross-user access detection", () => {
  it("alerts on cross-department access attempts", () => {
    recordAuthorizationEvent({
      clientId: "c-1",
      allowed: false,
      reason: "cross_department",
      departmentId: "dept-cse",
      requestedDepartmentId: "dept-eee",
    });
    recordAuthorizationEvent({
      clientId: "c-1",
      allowed: false,
      reason: "cross_department",
      departmentId: "dept-cse",
      requestedDepartmentId: "dept-eee",
    });
    recordAuthorizationEvent({
      clientId: "c-1",
      allowed: false,
      reason: "cross_department",
      departmentId: "dept-cse",
      requestedDepartmentId: "dept-eee",
    });
    const alerts = evaluateThreats(customThresholds);
    const cross = alerts.find((a) => a.rule === "cross_department_access");
    expect(cross).toBeDefined();
    expect(cross!.severity).toBe("high");
  });

  it("alerts on cross-user data access attempts", () => {
    for (let i = 0; i < 3; i++) {
      recordAuthorizationEvent({
        clientId: "c-1",
        allowed: false,
        reason: "cross_user",
        userId: "u-1",
        requestedUserId: "u-2",
      });
    }
    const alerts = evaluateThreats(customThresholds);
    const cross = alerts.find((a) => a.rule === "cross_user_access");
    expect(cross).toBeDefined();
  });
});

describe("risk scoring and evidence", () => {
  it("computes a risk score from active alerts", () => {
    // Trigger several rules.
    for (let i = 0; i < 3; i++) {
      recordAuthAttempt({ clientId: "c-1", success: false, reason: "invalid_token" });
    }
    for (let i = 0; i < 3; i++) {
      recordAuthorizationEvent({ clientId: "c-1", allowed: false, reason: "missing_scope" });
    }
    const alerts = evaluateThreats(customThresholds);
    const scores = alerts.map((a) => a.riskScore);
    expect(Math.max(...scores)).toBeGreaterThan(0);
    expect(Math.max(...scores)).toBeLessThanOrEqual(100);
  });

  it("every alert carries evidence explaining the trigger", () => {
    for (let i = 0; i < 3; i++) {
      recordAuthAttempt({ clientId: "c-1", success: false, reason: "invalid_token" });
    }
    const alerts = evaluateThreats(customThresholds);
    for (const alert of alerts) {
      expect(alert.evidence).toBeTruthy();
      expect(alert.evidence.length).toBeGreaterThan(0);
    }
  });

  it("getThreatAlerts returns the latest evaluation", () => {
    for (let i = 0; i < 3; i++) {
      recordAuthAttempt({ clientId: "c-1", success: false, reason: "invalid_token" });
    }
    evaluateThreats(customThresholds);
    const stored = getThreatAlerts();
    expect(stored.length).toBeGreaterThan(0);
  });
});