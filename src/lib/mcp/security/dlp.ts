// src/lib/mcp/security/dlp.ts
// Data-loss prevention for the external MCP gateway — Phase 4.
//
// Read-only does not mean harmless: a client that cannot modify a record can
// still retrieve thousands. This module enforces:
//   - page-size and offset caps (no unbounded pagination);
//   - per-client and per-user request quotas (sliding window);
//   - per-request record-volume caps (bulk-extraction limit);
//   - response-size caps;
//   - sequential-enumeration detection (per client);
//   - field-level redaction of sensitive identifiers in response DTOs.
//
// All state is in-process for the development phase. The quota/enumeration
// counters are deliberately small and bounded so they cannot be used as an
// oracle for other clients' data.

// ── Limits ───────────────────────────────────────────────────────────────────

export const DLP_LIMITS = {
  /** Maximum records a single request may return. */
  maxPageSize: 200,
  /** Maximum offset (deep-pagination cap). */
  maxOffset: 10_000,
  /** Maximum requests per client per minute. */
  maxRequestsPerClientPerMinute: 120,
  /** Maximum requests per user per minute (across all their clients). */
  maxRequestsPerUserPerMinute: 300,
  /** Maximum records returned per single request (volume cap). */
  maxRecordsPerRequest: 500,
  /** Maximum serialized response size in bytes. */
  maxResponseBytes: 512 * 1024,
  /** Sequential-id accesses before enumeration is flagged. */
  enumerationThreshold: 5,
} as const;

// Sensitive field names redacted from external response DTOs. Matched
// case-insensitively; also matched as substrings for common variants.
const SENSITIVE_FIELD_PATTERNS = [
  "ssn",
  "social_security",
  "socialsecurity",
  "password",
  "passwordhash",
  "password_hash",
  "nationalid",
  "national_id",
  "aadhaar",
  "pan",
  "bankaccount",
  "bank_account",
  "accountnumber",
  "account_number",
  "creditcard",
  "credit_card",
  "cvv",
  "otp",
  "pin",
  "secret",
  "token",
  "accesstoken",
  "access_token",
  "refreshtoken",
  "refresh_token",
  "privatekey",
  "private_key",
  "salary",
  "medical",
  "diagnosis",
  "biometric",
  "fingerprint",
];

// ── Page limits ──────────────────────────────────────────────────────────────

export interface PageRequest {
  page: number;
  pageSize: number;
  offset?: number;
}

export interface PageLimitsResult {
  page: number;
  pageSize: number;
  offset: number;
  clamped: boolean;
}

export function enforcePageLimits(req: PageRequest): PageLimitsResult {
  if (req.page < 1) throw new Error("page must be >= 1");
  if (req.pageSize < 1) throw new Error("pageSize must be >= 1");

  let clamped = false;
  let pageSize = req.pageSize;
  if (pageSize > DLP_LIMITS.maxPageSize) {
    pageSize = DLP_LIMITS.maxPageSize;
    clamped = true;
  }

  let offset = req.offset ?? (req.page - 1) * pageSize;
  if (offset < 0) {
    offset = 0;
    clamped = true;
  }
  if (offset > DLP_LIMITS.maxOffset) {
    offset = DLP_LIMITS.maxOffset;
    clamped = true;
  }

  return { page: req.page, pageSize, offset, clamped };
}

// ── Enumeration detection ────────────────────────────────────────────────────

interface EnumerationState {
  /** Recent resource ids accessed by this client (bounded window). */
  recentIds: string[];
  /** Consecutive sequential-step count. */
  sequentialStreak: number;
  flagged: boolean;
}

const enumerationState = new Map<string, EnumerationState>();

export interface EnumerationCheckInput {
  clientId: string;
  resourceIds: string[];
}

export interface EnumerationCheckResult {
  enumerating: boolean;
  streak: number;
}

/**
 * Detect sequential resource-id enumeration. Tracks the last id accessed by
 * a client and flags when ids arrive in a monotonically sequential run
 * (e.g. 1001, 1002, 1003, ...) beyond the threshold.
 */
export function checkEnumerationPattern(
  input: EnumerationCheckInput,
): EnumerationCheckResult {
  let state = enumerationState.get(input.clientId);
  if (!state) {
    state = { recentIds: [], sequentialStreak: 0, flagged: false };
    enumerationState.set(input.clientId, state);
  }

  for (const rawId of input.resourceIds) {
    const id = String(rawId);
    const lastId = state.recentIds[state.recentIds.length - 1];
    if (lastId !== undefined) {
      const lastNum = Number(lastId);
      const curNum = Number(id);
      if (
        Number.isFinite(lastNum) &&
        Number.isFinite(curNum) &&
        curNum - lastNum === 1
      ) {
        state.sequentialStreak += 1;
      } else {
        state.sequentialStreak = 0;
      }
    }
    state.recentIds.push(id);
    // Bound the window so memory cannot grow unbounded.
    if (state.recentIds.length > 50) state.recentIds.shift();

    if (state.sequentialStreak >= DLP_LIMITS.enumerationThreshold) {
      state.flagged = true;
    }
  }

  return {
    enumerating: state.flagged,
    streak: state.sequentialStreak,
  };
}

// ── Quotas ───────────────────────────────────────────────────────────────────

interface QuotaState {
  /** Timestamps of requests in the current minute window. */
  requestTimestamps: number[];
  /** Records returned in the current minute window. */
  recordsThisWindow: number;
  windowStart: number;
}

const clientQuotas = new Map<string, QuotaState>();
const userQuotas = new Map<string, QuotaState>();

const WINDOW_MS = 60_000;

function freshState(): QuotaState {
  return { requestTimestamps: [], recordsThisWindow: 0, windowStart: Date.now() };
}

function rollWindow(state: QuotaState): void {
  const now = Date.now();
  if (now - state.windowStart >= WINDOW_MS) {
    state.requestTimestamps = [];
    state.recordsThisWindow = 0;
    state.windowStart = now;
  }
}

export interface QuotaCheckInput {
  clientId: string;
  userId: string;
  recordsReturned?: number;
}

export interface QuotaCheckResult {
  allowed: boolean;
  reason: string | null;
}

export function checkQuota(input: QuotaCheckInput): QuotaCheckResult {
  // Per-request record-volume cap (bulk extraction).
  if (
    typeof input.recordsReturned === "number" &&
    input.recordsReturned > DLP_LIMITS.maxRecordsPerRequest
  ) {
    return { allowed: false, reason: "record_volume_exceeded" };
  }

  const now = Date.now();

  // Per-client request quota.
  let clientState = clientQuotas.get(input.clientId);
  if (!clientState) {
    clientState = freshState();
    clientQuotas.set(input.clientId, clientState);
  }
  rollWindow(clientState);
  clientState.requestTimestamps = clientState.requestTimestamps.filter(
    (t) => now - t < WINDOW_MS,
  );
  if (clientState.requestTimestamps.length >= DLP_LIMITS.maxRequestsPerClientPerMinute) {
    return { allowed: false, reason: "client_quota_exceeded" };
  }

  // Per-user request quota (across all the user's clients).
  let userState = userQuotas.get(input.userId);
  if (!userState) {
    userState = freshState();
    userQuotas.set(input.userId, userState);
  }
  rollWindow(userState);
  userState.requestTimestamps = userState.requestTimestamps.filter(
    (t) => now - t < WINDOW_MS,
  );
  if (userState.requestTimestamps.length >= DLP_LIMITS.maxRequestsPerUserPerMinute) {
    return { allowed: false, reason: "user_quota_exceeded" };
  }

  // Record this request.
  clientState.requestTimestamps.push(now);
  userState.requestTimestamps.push(now);
  if (typeof input.recordsReturned === "number") {
    clientState.recordsThisWindow += input.recordsReturned;
    userState.recordsThisWindow += input.recordsReturned;
  }

  return { allowed: true, reason: null };
}

// ── Response size ────────────────────────────────────────────────────────────

export interface ResponseSizeResult {
  allowed: boolean;
  reason: string | null;
}

export function checkResponseSize(bytes: number): ResponseSizeResult {
  if (bytes > DLP_LIMITS.maxResponseBytes) {
    return { allowed: false, reason: "response_too_large" };
  }
  return { allowed: true, reason: null };
}

// ── Field redaction ──────────────────────────────────────────────────────────

const REDACTED = "[REDACTED]";

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[_-]/g, "");
  return SENSITIVE_FIELD_PATTERNS.some((pattern) =>
    normalized.includes(pattern.replace(/[_-]/g, "")),
  );
}

/**
 * Recursively redact sensitive fields from a response DTO. Never returns raw
 * DB entities — callers must pass an explicit, already-projected DTO.
 */
export function redactSensitiveFields<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveFields(item)) as unknown as T;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      out[key] = isSensitiveKey(key)
        ? REDACTED
        : redactSensitiveFields(val);
    }
    return out as unknown as T;
  }
  return value;
}

// ── Test helper ──────────────────────────────────────────────────────────────

export function resetDlpStateForTests(): void {
  enumerationState.clear();
  clientQuotas.clear();
  userQuotas.clear();
}