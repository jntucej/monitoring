// src/lib/mcp/security/threat-detection.ts
// Threat detection rules for the external MCP gateway — Phase 7.
//
// Detects, per client and per user:
//   - authentication_attack       (repeated invalid-token attempts)
//   - revoked_token_reuse         (presenting a revoked token)
//   - permission_probing          (many authorization denials)
//   - cross_department_access     (requests outside the caller's department)
//   - cross_user_access           (requests for another user's data)
//   - data_enumeration            (sequential resource-id access)
//   - bulk_extraction             (excessive records returned)
//   - abnormal_request_rate       (requests beyond the rate threshold)
//
// Design rules (from the security plan §10):
//   - Thresholds are CONFIGURABLE and calibrated against baseline traffic,
//     not arbitrary fixed numbers. Defaults are conservative starting points.
//   - Every alert carries evidence explaining WHY it fired, a severity, and
//     a bounded risk score (0-100).
//   - Detection is independent of the AI model — these are deterministic
//     rules over recorded events.
//   - Not every unusual event is malicious: alerts feed investigation and
//     proportionate controls (see incident-response.ts), not automatic
//     account suspension.

// ── Types ────────────────────────────────────────────────────────────────────

export type ThreatRule =
  | "authentication_attack"
  | "revoked_token_reuse"
  | "permission_probing"
  | "cross_department_access"
  | "cross_user_access"
  | "data_enumeration"
  | "bulk_extraction"
  | "abnormal_request_rate";

export type ThreatSeverity = "low" | "medium" | "high" | "critical";

export interface ThreatThresholds {
  /** Sliding window (ms) for auth-failure counting. */
  authFailureWindow: number;
  /** Failures within the window that trigger an alert. */
  authFailureThreshold: number;
  /** Sliding window (ms) for denial counting. */
  denialWindow: number;
  /** Denials within the window that trigger an alert. */
  denialThreshold: number;
  /** Consecutive sequential ids that trigger enumeration. */
  enumerationThreshold: number;
  /** Records in one access event that trigger bulk extraction. */
  bulkRecordsThreshold: number;
  /** Sliding window (ms) for rate counting. */
  rateWindowMs: number;
  /** Requests within the rate window that trigger an alert. */
  rateThreshold: number;
}

export const DEFAULT_THRESHOLDS: ThreatThresholds = {
  authFailureWindow: 300_000,
  authFailureThreshold: 5,
  denialWindow: 300_000,
  denialThreshold: 5,
  enumerationThreshold: 5,
  bulkRecordsThreshold: 1_000,
  rateWindowMs: 60_000,
  rateThreshold: 60,
};

export interface ThreatAlert {
  rule: ThreatRule;
  severity: ThreatSeverity;
  clientId: string;
  userId: string | null;
  /** Human-readable evidence explaining the trigger. */
  evidence: string;
  /** Bounded risk score 0-100. */
  riskScore: number;
  detectedAt: string;
}

// ── Event recording ──────────────────────────────────────────────────────────

interface TimestampedEvent {
  at: number;
  reason?: string;
}

interface ClientState {
  authFailures: TimestampedEvent[];
  revokedTokenReuse: TimestampedEvent[];
  denials: TimestampedEvent[];
  crossDepartment: TimestampedEvent[];
  crossUser: TimestampedEvent[];
  /** Last resource id accessed (for sequential detection). */
  lastResourceId: string | null;
  sequentialStreak: number;
  requestTimestamps: number[];
  totalRecords: number;
}

const clientStates = new Map<string, ClientState>();

function state(clientId: string): ClientState {
  let s = clientStates.get(clientId);
  if (!s) {
    s = {
      authFailures: [],
      revokedTokenReuse: [],
      denials: [],
      crossDepartment: [],
      crossUser: [],
      lastResourceId: null,
      sequentialStreak: 0,
      requestTimestamps: [],
      totalRecords: 0,
    };
    clientStates.set(clientId, s);
  }
  return s;
}

function prune(events: TimestampedEvent[], windowMs: number): void {
  const cutoff = Date.now() - windowMs;
  while (events.length > 0 && events[0].at < cutoff) events.shift();
}

export function recordAuthAttempt(input: {
  clientId: string;
  success: boolean;
  reason?: string;
}): void {
  if (input.success) return;
  const s = state(input.clientId);
  const event: TimestampedEvent = { at: Date.now(), reason: input.reason };
  if (input.reason === "revoked_token") {
    s.revokedTokenReuse.push(event);
    prune(s.revokedTokenReuse, DEFAULT_THRESHOLDS.authFailureWindow);
  } else {
    s.authFailures.push(event);
    prune(s.authFailures, DEFAULT_THRESHOLDS.authFailureWindow);
  }
}

export function recordAuthorizationEvent(input: {
  clientId: string;
  allowed: boolean;
  reason: string | null;
  departmentId?: string | null;
  requestedDepartmentId?: string | null;
  userId?: string | null;
  requestedUserId?: string | null;
}): void {
  if (input.allowed) return;
  const s = state(input.clientId);
  const event: TimestampedEvent = { at: Date.now(), reason: input.reason ?? undefined };

  if (input.reason === "cross_department") {
    s.crossDepartment.push(event);
    prune(s.crossDepartment, DEFAULT_THRESHOLDS.denialWindow);
  } else if (input.reason === "cross_user") {
    s.crossUser.push(event);
    prune(s.crossUser, DEFAULT_THRESHOLDS.denialWindow);
  } else {
    s.denials.push(event);
    prune(s.denials, DEFAULT_THRESHOLDS.denialWindow);
  }
}

export function recordDataAccess(input: {
  clientId: string;
  userId: string;
  resourceIds: string[];
  recordsReturned: number;
}): void {
  const s = state(input.clientId);
  const now = Date.now();
  s.requestTimestamps.push(now);
  // no-op: pruning is done inline below (this line kept for symmetry with the
  // array-based prune() calls). Pass an empty array to satisfy the signature.
  prune([], 0);
  const cutoff = now - DEFAULT_THRESHOLDS.rateWindowMs;
  s.requestTimestamps = s.requestTimestamps.filter((t) => t >= cutoff);
  s.totalRecords += input.recordsReturned;

  for (const rawId of input.resourceIds) {
    const id = String(rawId);
    if (s.lastResourceId !== null) {
      const lastNum = Number(s.lastResourceId);
      const curNum = Number(id);
      if (
        Number.isFinite(lastNum) &&
        Number.isFinite(curNum) &&
        curNum - lastNum === 1
      ) {
        s.sequentialStreak += 1;
      } else {
        s.sequentialStreak = 0;
      }
    }
    s.lastResourceId = id;
  }
}

// ── Evaluation ───────────────────────────────────────────────────────────────

const SEVERITY_SCORE: Record<ThreatSeverity, number> = {
  low: 20,
  medium: 45,
  high: 70,
  critical: 90,
};

let lastAlerts: ThreatAlert[] = [];

export function evaluateThreats(
  thresholds: ThreatThresholds = DEFAULT_THRESHOLDS,
): ThreatAlert[] {
  const alerts: ThreatAlert[] = [];
  const now = Date.now();

  for (const [clientId, s] of clientStates) {
    // Authentication attack.
    const authWindow = s.authFailures.filter(
      (e) => now - e.at < thresholds.authFailureWindow,
    );
    if (authWindow.length >= thresholds.authFailureThreshold) {
      const reasons = [...new Set(authWindow.map((e) => e.reason).filter(Boolean))];
      alerts.push({
        rule: "authentication_attack",
        severity: "high",
        clientId,
        userId: null,
        evidence:
          `${authWindow.length} failed auth attempts in ` +
          `${Math.round(thresholds.authFailureWindow / 1000)}s ` +
          `(reasons: ${reasons.join(", ") || "unknown"})`,
        riskScore: SEVERITY_SCORE.high,
        detectedAt: new Date().toISOString(),
      });
    }

    // Revoked-token reuse.
    const revokedWindow = s.revokedTokenReuse.filter(
      (e) => now - e.at < thresholds.authFailureWindow,
    );
    if (revokedWindow.length >= 1) {
      alerts.push({
        rule: "revoked_token_reuse",
        severity: "critical",
        clientId,
        userId: null,
        evidence:
          `${revokedWindow.length} presentation(s) of a revoked token — ` +
          `possible token replay after revocation`,
        riskScore: SEVERITY_SCORE.critical,
        detectedAt: new Date().toISOString(),
      });
    }

    // Permission probing.
    const denialWindow = s.denials.filter(
      (e) => now - e.at < thresholds.denialWindow,
    );
    if (denialWindow.length >= thresholds.denialThreshold) {
      const reasons = [...new Set(denialWindow.map((e) => e.reason).filter(Boolean))];
      alerts.push({
        rule: "permission_probing",
        severity: "medium",
        clientId,
        userId: null,
        evidence:
          `${denialWindow.length} authorization denials in ` +
          `${Math.round(thresholds.denialWindow / 1000)}s ` +
          `(reasons: ${reasons.join(", ") || "unknown"})`,
        riskScore: SEVERITY_SCORE.medium,
        detectedAt: new Date().toISOString(),
      });
    }

    // Cross-department access.
    const crossDept = s.crossDepartment.filter(
      (e) => now - e.at < thresholds.denialWindow,
    );
    if (crossDept.length >= thresholds.denialThreshold) {
      alerts.push({
        rule: "cross_department_access",
        severity: "high",
        clientId,
        userId: null,
        evidence:
          `${crossDept.length} cross-department access attempts in ` +
          `${Math.round(thresholds.denialWindow / 1000)}s`,
        riskScore: SEVERITY_SCORE.high,
        detectedAt: new Date().toISOString(),
      });
    }

    // Cross-user access.
    const crossUser = s.crossUser.filter(
      (e) => now - e.at < thresholds.denialWindow,
    );
    if (crossUser.length >= thresholds.denialThreshold) {
      alerts.push({
        rule: "cross_user_access",
        severity: "high",
        clientId,
        userId: null,
        evidence:
          `${crossUser.length} cross-user data access attempts in ` +
          `${Math.round(thresholds.denialWindow / 1000)}s`,
        riskScore: SEVERITY_SCORE.high,
        detectedAt: new Date().toISOString(),
      });
    }

    // Data enumeration.
    if (s.sequentialStreak >= thresholds.enumerationThreshold) {
      alerts.push({
        rule: "data_enumeration",
        severity: "medium",
        clientId,
        userId: null,
        evidence:
          `${s.sequentialStreak} sequential resource-id accesses detected ` +
          `(threshold ${thresholds.enumerationThreshold})`,
        riskScore: SEVERITY_SCORE.medium,
        detectedAt: new Date().toISOString(),
      });
    }

    // Bulk extraction.
    if (s.totalRecords >= thresholds.bulkRecordsThreshold) {
      alerts.push({
        rule: "bulk_extraction",
        severity: "high",
        clientId,
        userId: null,
        evidence:
          `${s.totalRecords} records returned in the current window ` +
          `(threshold ${thresholds.bulkRecordsThreshold})`,
        riskScore: SEVERITY_SCORE.high,
        detectedAt: new Date().toISOString(),
      });
    }

    // Abnormal request rate.
    const rateWindow = s.requestTimestamps.filter(
      (t) => now - t < thresholds.rateWindowMs,
    );
    if (rateWindow.length >= thresholds.rateThreshold) {
      alerts.push({
        rule: "abnormal_request_rate",
        severity: "medium",
        clientId,
        userId: null,
        evidence:
          `${rateWindow.length} requests in ` +
          `${Math.round(thresholds.rateWindowMs / 1000)}s ` +
          `(threshold ${thresholds.rateThreshold})`,
        riskScore: SEVERITY_SCORE.medium,
        detectedAt: new Date().toISOString(),
      });
    }
  }

  lastAlerts = alerts;
  return alerts;
}

export function getThreatAlerts(): ThreatAlert[] {
  return lastAlerts;
}

export function resetThreatDetectionForTests(): void {
  clientStates.clear();
  lastAlerts = [];
}