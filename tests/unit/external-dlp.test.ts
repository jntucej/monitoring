/**
 * tests/unit/external-dlp.test.ts — Phase 4: Data-loss prevention for the
 * external MCP gateway.
 *
 * Requirement: read-only does not mean harmless. A client cannot modify a
 * record but can still retrieve thousands. Enforce page-size caps, offset
 * caps, per-client/per-user quotas, enumeration detection, and response-size
 * limits. Explicit safe DTOs only — never raw DB entities.
 *
 * RED-first: written against src/lib/mcp/security/dlp.ts.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async () => ({ rows: [] })),
  poolQuery: vi.fn(async () => ({ rows: [] })),
}));

import {
  enforcePageLimits,
  checkEnumerationPattern,
  checkQuota,
  checkResponseSize,
  redactSensitiveFields,
  resetDlpStateForTests,
  DLP_LIMITS,
} from "@/lib/mcp/security/dlp";

beforeEach(() => {
  resetDlpStateForTests();
  vi.clearAllMocks();
});

describe("enforcePageLimits", () => {
  it("clamps page size to the maximum", () => {
    const res = enforcePageLimits({ page: 1, pageSize: 10_000 });
    expect(res.pageSize).toBe(DLP_LIMITS.maxPageSize);
    expect(res.clamped).toBe(true);
  });

  it("rejects negative or zero page/pageSize", () => {
    expect(() => enforcePageLimits({ page: 0, pageSize: 10 })).toThrow();
    expect(() => enforcePageLimits({ page: 1, pageSize: -5 })).toThrow();
  });

  it("clamps offset to the maximum allowed window", () => {
    const res = enforcePageLimits({ page: 1, pageSize: 50, offset: 1_000_000 });
    expect(res.offset).toBeLessThanOrEqual(DLP_LIMITS.maxOffset);
    expect(res.clamped).toBe(true);
  });

  it("passes through a valid request unchanged", () => {
    const res = enforcePageLimits({ page: 2, pageSize: 25, offset: 50 });
    expect(res.pageSize).toBe(25);
    expect(res.offset).toBe(50);
    expect(res.clamped).toBe(false);
  });
});

describe("checkEnumerationPattern", () => {
  it("flags sequential id access across many requests", () => {
    // Simulate a client walking sequential resource ids.
    let result = { enumerating: false, streak: 0 };
    for (const id of ["1001", "1002", "1003", "1004", "1005", "1006"]) {
      result = checkEnumerationPattern({ clientId: "c-1", resourceIds: [id] });
      if (result.enumerating) break;
    }
    expect(result.enumerating).toBe(true);
    // Continued sequential access stays flagged.
    const continued = checkEnumerationPattern({ clientId: "c-1", resourceIds: ["1007"] });
    expect(continued.enumerating).toBe(true);
  });

  it("does not flag a single isolated access", () => {
    const result = checkEnumerationPattern({ clientId: "c-2", resourceIds: ["9999"] });
    expect(result.enumerating).toBe(false);
  });

  it("tracks per client independently", () => {
    for (const id of ["1", "2", "3", "4", "5", "6"]) {
      checkEnumerationPattern({ clientId: "c-a", resourceIds: [id] });
    }
    const other = checkEnumerationPattern({ clientId: "c-b", resourceIds: ["6"] });
    expect(other.enumerating).toBe(false);
  });
});

describe("checkQuota", () => {
  it("allows requests under the quota", () => {
    for (let i = 0; i < 5; i++) {
      const res = checkQuota({ clientId: "c-1", userId: "u-1" });
      expect(res.allowed).toBe(true);
    }
  });

  it("denies when the per-client request quota is exhausted", () => {
    for (let i = 0; i < DLP_LIMITS.maxRequestsPerClientPerMinute + 5; i++) {
      checkQuota({ clientId: "c-1", userId: "u-1" });
    }
    const res = checkQuota({ clientId: "c-1", userId: "u-1" });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe("client_quota_exceeded");
  });

  it("denies when the per-user request quota is exhausted", () => {
    for (let i = 0; i < DLP_LIMITS.maxRequestsPerUserPerMinute + 5; i++) {
      checkQuota({ clientId: `c-${i}`, userId: "u-shared" });
    }
    const res = checkQuota({ clientId: "c-new", userId: "u-shared" });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe("user_quota_exceeded");
  });

  it("tracks record-volume quota separately from request count", () => {
    // One request returning a huge number of records trips the volume quota.
    const res = checkQuota({
      clientId: "c-1",
      userId: "u-1",
      recordsReturned: DLP_LIMITS.maxRecordsPerRequest + 1,
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe("record_volume_exceeded");
  });
});

describe("checkResponseSize", () => {
  it("allows responses under the size limit", () => {
    const res = checkResponseSize(1024);
    expect(res.allowed).toBe(true);
  });

  it("denies responses over the size limit", () => {
    const res = checkResponseSize(DLP_LIMITS.maxResponseBytes + 1);
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe("response_too_large");
  });
});

describe("redactSensitiveFields", () => {
  it("redacts sensitive keys from a DTO", () => {
    const dto = {
      name: "Alice",
      email: "alice@example.com",
      ssn: "123-45-6789",
      passwordHash: "$2a$10$xyz",
      nationalId: "N-999",
      photoUrl: "https://cdn/x.jpg",
    };
    const redacted = redactSensitiveFields(dto);
    expect(redacted.name).toBe("Alice");
    expect(redacted.email).toBe("alice@example.com");
    expect(redacted.ssn).toBe("[REDACTED]");
    expect(redacted.passwordHash).toBe("[REDACTED]");
    expect(redacted.nationalId).toBe("[REDACTED]");
    expect(JSON.stringify(redacted)).not.toContain("123-45-6789");
  });

  it("recurses into nested objects and arrays", () => {
    const dto = {
      students: [
        { name: "Bob", ssn: "111-22-3333" },
        { name: "Carol", ssn: "444-55-6666" },
      ],
    };
    const redacted = redactSensitiveFields(dto);
    expect(redacted.students[0].ssn).toBe("[REDACTED]");
    expect(redacted.students[1].name).toBe("Carol");
    expect(JSON.stringify(redacted)).not.toContain("111-22-3333");
  });

  it("leaves non-sensitive fields untouched", () => {
    const dto = { a: 1, b: "text", c: true, d: null };
    expect(redactSensitiveFields(dto)).toEqual(dto);
  });
});