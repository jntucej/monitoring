/**
 * tests/unit/external-security-audit.test.ts — Phase 6: Tamper-resistant
 * security audit trail for the external MCP gateway.
 *
 * Requirement: every meaningful external access event produces an
 * append-only audit record with server-generated timestamps, a hash chain
 * for integrity verification, and no secrets or full sensitive payloads.
 * The chain must detect any insertion, deletion, modification, or
 * reordering of records.
 *
 * RED-first: written against src/lib/mcp/security/audit-trail.ts.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async () => ({ rows: [] })),
  poolQuery: vi.fn(async () => ({ rows: [] })),
}));

import {
  appendAuditRecord,
  verifyAuditChain,
  getAuditRecords,
  resetAuditTrailForTests,
  computeRecordHash,
  type AuditRecordInput,
} from "@/lib/mcp/security/audit-trail";

const baseInput: AuditRecordInput = {
  eventType: "mcp.tool.invoked",
  clientId: "c-1",
  userId: "u-1",
  tool: "academic.get_my_profile",
  resourceCategory: "academic",
  authorization: "allowed",
  recordsReturned: 1,
  durationMs: 10,
  correlationId: "corr-1",
};

beforeEach(() => {
  resetAuditTrailForTests();
  vi.clearAllMocks();
});

describe("appendAuditRecord", () => {
  it("assigns a server-generated id, timestamp, and sequence number", async () => {
    const rec = await appendAuditRecord(baseInput);
    expect(rec.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(rec.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(rec.sequence).toBe(1);
    const rec2 = await appendAuditRecord({ ...baseInput, correlationId: "corr-2" });
    expect(rec2.sequence).toBe(2);
  });

  it("chains each record to the previous record's hash", async () => {
    const r1 = await appendAuditRecord(baseInput);
    const r2 = await appendAuditRecord({ ...baseInput, correlationId: "corr-2" });
    expect(r1.previousHash).toBeNull();
    expect(r2.previousHash).toBe(r1.hash);
  });

  it("never stores tokens, secrets, or full payloads", async () => {
    const rec = await appendAuditRecord({
      ...baseInput,
      // Smuggle sensitive fields — must be stripped.
      ...( { token: "Bearer x", clientSecret: "cejs_y", payload: { ssn: "z" } } as object),
    } as AuditRecordInput & Record<string, unknown>);
    const serialized = JSON.stringify(rec);
    expect(serialized).not.toContain("Bearer x");
    expect(serialized).not.toContain("cejs_y");
    expect(serialized).not.toContain('"ssn"');
  });

  it("hash is deterministic for identical content + previous hash", () => {
    const h1 = computeRecordHash({
      sequence: 1,
      timestamp: "2026-01-01T00:00:00.000Z",
      eventType: "mcp.tool.invoked",
      clientId: "c",
      userId: "u",
      tool: "t",
      resourceCategory: "academic",
      authorization: "allowed",
      recordsReturned: 1,
      durationMs: 5,
      correlationId: "corr",
      previousHash: null,
    });
    const h2 = computeRecordHash({
      sequence: 1,
      timestamp: "2026-01-01T00:00:00.000Z",
      eventType: "mcp.tool.invoked",
      clientId: "c",
      userId: "u",
      tool: "t",
      resourceCategory: "academic",
      authorization: "allowed",
      recordsReturned: 1,
      durationMs: 5,
      correlationId: "corr",
      previousHash: null,
    });
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("verifyAuditChain", () => {
  it("verifies an intact chain", async () => {
    await appendAuditRecord(baseInput);
    await appendAuditRecord({ ...baseInput, correlationId: "corr-2" });
    await appendAuditRecord({ ...baseInput, correlationId: "corr-3" });
    const result = await verifyAuditChain();
    expect(result.valid).toBe(true);
    expect(result.recordsChecked).toBe(3);
  });

  it("detects a modified record", async () => {
    await appendAuditRecord(baseInput);
    await appendAuditRecord({ ...baseInput, correlationId: "corr-2" });
    // Tamper: mutate the first record's tool field in the store.
    const records = await getAuditRecords();
    (records[0] as { tool: string }).tool = "academic.get_my_results";
    const result = await verifyAuditChain();
    expect(result.valid).toBe(false);
    expect(result.brokenAt).toBe(1);
  });

  it("detects a deleted record (sequence gap)", async () => {
    await appendAuditRecord(baseInput);
    await appendAuditRecord({ ...baseInput, correlationId: "corr-2" });
    await appendAuditRecord({ ...baseInput, correlationId: "corr-3" });
    const records = await getAuditRecords();
    records.splice(1, 1); // delete the middle record
    const result = await verifyAuditChain(records);
    expect(result.valid).toBe(false);
  });

  it("detects an inserted record (hash mismatch on chain)", async () => {
    await appendAuditRecord(baseInput);
    await appendAuditRecord({ ...baseInput, correlationId: "corr-2" });
    const records = await getAuditRecords();
    // Insert a forged record in the middle with a bogus previousHash.
    const forged = {
      ...records[1],
      id: "ffffffff-ffff-ffff-ffff-ffffffffffff",
      sequence: 2,
      previousHash: "0".repeat(64),
    };
    records.splice(1, 0, forged as (typeof records)[number]);
    const result = await verifyAuditChain(records);
    expect(result.valid).toBe(false);
  });

  it("an empty chain is valid", async () => {
    const result = await verifyAuditChain();
    expect(result.valid).toBe(true);
    expect(result.recordsChecked).toBe(0);
  });
});

describe("getAuditRecords", () => {
  it("returns records in sequence order", async () => {
    await appendAuditRecord({ ...baseInput, correlationId: "a" });
    await appendAuditRecord({ ...baseInput, correlationId: "b" });
    const records = await getAuditRecords();
    expect(records.map((r) => r.correlationId)).toEqual(["a", "b"]);
  });
});