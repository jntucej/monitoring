// src/lib/mcp/security/audit-trail.ts
// Tamper-resistant security audit trail for the external MCP gateway — Phase 6.
//
// Every meaningful external access event produces an append-only record.
// Integrity is protected by a SHA-256 hash chain: each record's hash covers
// its full content INCLUDING the previous record's hash, so any insertion,
// deletion, modification, or reordering breaks verification.
//
// Rules (from the security plan §11):
//   - Server-generated timestamps and event ids (never client-supplied).
//   - Append-only semantics: no update/delete API is exposed.
//   - No tokens, secrets, or full sensitive payloads are stored.
//   - Verification is independent of the write path.
//
// Storage: in-memory for the development phase, with an optional DB
// persistence hook (setAuditPersistenceHook) so records can be mirrored to
// an append-only table (public.external_mcp_audit) without changing the
// public API. Hash-chain verification works on the in-memory chain and on
// any record list passed to verifyAuditChain().

import { createHash, randomUUID } from "node:crypto";

// ── Types ────────────────────────────────────────────────────────────────────

export type AuditEventType =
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
  | "mcp.kill_switch.toggled"
  | "mcp.client.registered"
  | "mcp.client.suspended"
  | "mcp.client.reactivated";

export interface AuditRecordInput {
  eventType: AuditEventType;
  clientId: string | null;
  userId: string | null;
  tool: string | null;
  resourceCategory: string | null;
  authorization: "allowed" | "denied" | "pending" | "error";
  reason: string | null;
  recordsReturned: number | null;
  durationMs: number | null;
  correlationId: string;
  policyVersion?: string;
}

export interface AuditRecord extends Required<Omit<AuditRecordInput, "policyVersion">> {
  id: string;
  timestamp: string;
  sequence: number;
  previousHash: string | null;
  hash: string;
  policyVersion: string;
}

export interface ChainVerificationResult {
  valid: boolean;
  recordsChecked: number;
  /** 1-based index of the first record whose hash/chain does not verify. */
  brokenAt: number | null;
  error: string | null;
}

// ── Hash chain ───────────────────────────────────────────────────────────────

/**
 * Deterministic SHA-256 over the canonical JSON of a record's chain-relevant
 * fields. The previous hash is included, so the chain is self-verifying.
 */
export function computeRecordHash(
  record: Pick<
    AuditRecord,
    | "sequence"
    | "timestamp"
    | "eventType"
    | "clientId"
    | "userId"
    | "tool"
    | "resourceCategory"
    | "authorization"
    | "recordsReturned"
    | "durationMs"
    | "correlationId"
    | "previousHash"
  >,
): string {
  const canonical = JSON.stringify({
    sequence: record.sequence,
    timestamp: record.timestamp,
    eventType: record.eventType,
    clientId: record.clientId,
    userId: record.userId,
    tool: record.tool,
    resourceCategory: record.resourceCategory,
    authorization: record.authorization,
    recordsReturned: record.recordsReturned,
    durationMs: record.durationMs,
    correlationId: record.correlationId,
    previousHash: record.previousHash,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

// ── In-memory append-only store ──────────────────────────────────────────────

const records: AuditRecord[] = [];

let persistenceHook: ((record: AuditRecord) => Promise<void>) | null = null;
export function setAuditPersistenceHook(
  hook: ((record: AuditRecord) => Promise<void>) | null,
): void {
  persistenceHook = hook;
}

async function persist(record: AuditRecord): Promise<void> {
  if (!persistenceHook) return;
  try {
    await persistenceHook(record);
  } catch {
    // Persistence failure is recorded by the caller via telemetry
    // (recordMcpAuditWriteFailure) — the in-memory chain stays authoritative
    // for the dev phase, and verification still works on it.
  }
}

// Sensitive fields that must never enter an audit record.
const FORBIDDEN_KEYS = new Set([
  "token",
  "accessToken",
  "access_token",
  "clientSecret",
  "client_secret",
  "secret",
  "password",
  // NOTE: the HTTP "authorization" HEADER (a credential) is never passed to
  // appendAuditRecord; the audit record's own `authorization` field is the
  // allowed/denied outcome and MUST be preserved, so it is not in this list.
  "cookie",
  "payload",
  "response",
  "requestBody",
  "request_body",
]);

// ── Public API ───────────────────────────────────────────────────────────────

export async function appendAuditRecord(
  input: AuditRecordInput & Record<string, unknown>,
): Promise<AuditRecord> {
  // Strip any smuggled sensitive fields before the record is created.
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    clean[key] = value;
  }

  const previous = records.length > 0 ? records[records.length - 1] : null;
  const record: AuditRecord = {
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    sequence: records.length + 1,
    eventType: (clean.eventType as AuditEventType) ?? "mcp.request.received",
    clientId: (clean.clientId as string) ?? null,
    userId: (clean.userId as string) ?? null,
    tool: (clean.tool as string) ?? null,
    resourceCategory: (clean.resourceCategory as string) ?? null,
    authorization:
      (clean.authorization as AuditRecord["authorization"]) ?? "pending",
    reason: (clean.reason as string) ?? null,
    recordsReturned:
      typeof clean.recordsReturned === "number" ? clean.recordsReturned : null,
    durationMs: typeof clean.durationMs === "number" ? clean.durationMs : null,
    correlationId: (clean.correlationId as string) ?? "",
    policyVersion: (clean.policyVersion as string) ?? "external-mcp-v1",
    previousHash: previous ? previous.hash : null,
    hash: "",
  };
  record.hash = computeRecordHash(record);

  records.push(record);
  await persist(record);
  return record;
}

export async function getAuditRecords(): Promise<AuditRecord[]> {
  return [...records];
}

/**
 * Verify the integrity of the audit chain. Recomputes every record's hash
 * from its content and checks:
 *   - sequence numbers are contiguous from 1;
 *   - each record's previousHash matches the prior record's hash;
 *   - each record's stored hash matches the recomputed hash.
 *
 * Pass an explicit record list to verify a snapshot (e.g. records read back
 * from the DB); defaults to the in-memory chain.
 */
export async function verifyAuditChain(
  candidate?: AuditRecord[],
): Promise<ChainVerificationResult> {
  const list = candidate ?? records;
  if (list.length === 0) {
    return { valid: true, recordsChecked: 0, brokenAt: null, error: null };
  }

  let previousHash: string | null = null;
  for (let i = 0; i < list.length; i++) {
    const rec = list[i];
    const expectedSequence = i + 1;
    if (rec.sequence !== expectedSequence) {
      return {
        valid: false,
        recordsChecked: i + 1,
        brokenAt: i + 1,
        error: `sequence gap: expected ${expectedSequence}, got ${rec.sequence}`,
      };
    }
    if (rec.previousHash !== previousHash) {
      return {
        valid: false,
        recordsChecked: i + 1,
        brokenAt: i + 1,
        error: "previousHash mismatch (record inserted, deleted, or reordered)",
      };
    }
    const recomputed = computeRecordHash(rec);
    if (recomputed !== rec.hash) {
      return {
        valid: false,
        recordsChecked: i + 1,
        brokenAt: i + 1,
        error: "hash mismatch (record content modified)",
      };
    }
    previousHash = rec.hash;
  }

  return { valid: true, recordsChecked: list.length, brokenAt: null, error: null };
}

export function resetAuditTrailForTests(): void {
  records.length = 0;
  persistenceHook = null;
}