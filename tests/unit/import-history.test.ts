// tests/unit/import-history.test.ts
//
// RED-first tests for the read-only import history API (#4).
//
// Proves, against the ACTUAL route output:
//   - authorized roles (admin/sysadmin) can read batch history
//   - the route is genuinely READ-ONLY (only SELECT, never INSERT/UPDATE/DELETE)
//   - pagination + filtering behave (limit/offset, workflow filter)
//   - workflows are NOT merged: STAFF- and STU- batches keep provenance; the
//     identity table is a separate source, never blended into import_batches
//   - only safe metadata is returned (no raw_payload / raw_roll / error_detail)
//   - failure summaries never leak SQL / stack / sensitive data
//   - missing optional metadata is handled safely (null committed_at, etc.)
//   - bounded result set (limit capped, no unbounded query)
//
// Repo convention: mock @/lib/postgres + the guard wrappers as pass-throughs,
// invoke the exported GET directly with { auth }.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));
// withApiChain wraps withAuthorization + rate-limit + CSRF + metrics; in the
// node test env it performs real auth work and times out. Repo convention for
// direct-invocation route tests is to pass the guard through and call the
// handler with { auth } (see delegation-fallback-authz.test.ts). withApiChain
// forwards (req, { auth, body, requestId }); the handler only reads req + auth.
vi.mock("@/lib/api-chain", () => ({
  withApiChain: (handler: unknown) => handler,
}));
vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown) => handler,
}));
vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (handler: unknown) => handler,
}));

import { GET } from "@/app/api/admin/imports/history/route";

const URL = "http://localhost/api/admin/imports/history";
const admin = { userId: "u-admin", role: "admin", departmentId: null } as never;
const sysadmin = { userId: "u-sys", role: "sysadmin", departmentId: null } as never;

function req(query = ""): NextRequest {
  return new NextRequest(`${URL}${query}`, { method: "GET" });
}

// A safe batch row shaped like public.import_batches (metadata only).
function batchRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    batch_code: "STAFF-1700000000000",
    uploaded_by: "22222222-2222-2222-2222-222222222222",
    source_filename: "staff.csv",
    total_rows: 10,
    valid_rows: 8,
    warning_rows: 1,
    error_rows: 1,
    status: "COMMITTED",
    created_at: "2026-12-01T10:00:00Z",
    committed_at: "2026-12-01T10:05:00Z",
    ...overrides,
  };
}

beforeEach(() => {
  mockQuery.mockReset();
});

describe("import history — authorization", () => {
  it("returns 200 for admin", async () => {
    mockQuery.mockResolvedValue({ rows: [batchRow()] });
    const res = await GET(req(), { auth: admin } as never);
    expect(res.status).toBe(200);
  });

  it("returns 200 for sysadmin", async () => {
    mockQuery.mockResolvedValue({ rows: [batchRow()] });
    const res = await GET(req(), { auth: sysadmin } as never);
    expect(res.status).toBe(200);
  });
});

describe("import history — genuinely read-only", () => {
  it("issues only SELECT statements (no INSERT/UPDATE/DELETE)", async () => {
    mockQuery.mockResolvedValue({ rows: [batchRow()] });
    await GET(req(), { auth: admin } as never);
    const sqls = mockQuery.mock.calls.map((c) => String(c[0]).trim());
    expect(sqls.length).toBeGreaterThan(0);
    for (const sql of sqls) {
      // Must begin with SELECT (word-boundary, so CREATED_AT doesn't match CREATE).
      expect(/^\s*SELECT\b/i.test(sql)).toBe(true);
      // No write/DDL statement anywhere (word-boundary avoids CREATED_AT false positive).
      expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|ALTER|CREATE|DROP|TRUNCATE)\b/i);
    }
  });
});

describe("import history — safe metadata only (no raw payload / PII)", () => {
  it("does not return raw_payload, raw_roll, or error_detail", async () => {
    mockQuery.mockResolvedValue({ rows: [batchRow()] });
    const res = await GET(req(), { auth: admin } as never);
    const body = await res.json();
    const row = body.data.batches[0];
    expect(row).not.toHaveProperty("raw_payload");
    expect(row).not.toHaveProperty("raw_roll");
    expect(row).not.toHaveProperty("error_detail");
    // The SELECT must not even request the private columns.
    const sql = String(mockQuery.mock.calls[0][0]);
    expect(sql).not.toMatch(/raw_payload|raw_roll|error_detail/i);
  });

  it("returns the safe metadata fields", async () => {
    mockQuery.mockResolvedValue({ rows: [batchRow()] });
    const res = await GET(req(), { auth: admin } as never);
    const body = await res.json();
    const row = body.data.batches[0];
    expect(row.batch_code).toBe("STAFF-1700000000000");
    expect(row.status).toBe("COMMITTED");
    expect(row.total_rows).toBe(10);
    expect(row.valid_rows).toBe(8);
    expect(row.warning_rows).toBe(1);
    expect(row.error_rows).toBe(1);
    expect(row.created_at).toBeTruthy();
  });
});

describe("import history — workflow provenance (not merged)", () => {
  it("labels STAFF- batches as staff workflow", async () => {
    mockQuery.mockResolvedValue({ rows: [batchRow({ batch_code: "STAFF-1" })] });
    const res = await GET(req(), { auth: admin } as never);
    const body = await res.json();
    expect(body.data.batches[0].workflow).toBe("staff");
  });

  it("labels STU- batches as student workflow", async () => {
    mockQuery.mockResolvedValue({ rows: [batchRow({ batch_code: "STU-2" })] });
    const res = await GET(req(), { auth: admin } as never);
    const body = await res.json();
    expect(body.data.batches[0].workflow).toBe("student");
  });

  it("filters to a single workflow when ?workflow= is supplied", async () => {
    mockQuery.mockResolvedValue({ rows: [batchRow({ batch_code: "STAFF-3" })] });
    const res = await GET(req("?workflow=staff"), { auth: admin } as never);
    expect(res.status).toBe(200);
    // The filter must reach the SQL (parameterized), not be ignored.
    const params = mockQuery.mock.calls[0]?.[1] as unknown[] | undefined;
    expect(params).toBeTruthy();
    expect(JSON.stringify(params)).toMatch(/STAFF/);
  });

  it("does NOT query identity_import_batches (separate lifecycle, not merged)", async () => {
    mockQuery.mockResolvedValue({ rows: [batchRow()] });
    await GET(req(), { auth: admin } as never);
    const allSql = mockQuery.mock.calls.map((c) => String(c[0])).join(" ");
    expect(allSql).not.toMatch(/identity_import_batches/i);
  });
});

describe("import history — pagination + bounds", () => {
  it("caps limit at 200 (bounded result set)", async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    const res = await GET(req("?limit=99999"), { auth: admin } as never);
    expect(res.status).toBe(200);
    const params = mockQuery.mock.calls[0]?.[1] as unknown[] | undefined;
    // The limit passed to SQL must be clamped to <= 200.
    const numericParams = (params ?? []).filter((p) => typeof p === "number");
    expect(numericParams.every((n) => n <= 200)).toBe(true);
  });

  it("applies offset", async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await GET(req("?limit=10&offset=20"), { auth: admin } as never);
    const params = (mockQuery.mock.calls[0]?.[1] as unknown[]) ?? [];
    expect(params).toContain(20);
  });

  it("defaults limit when absent", async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await GET(req(), { auth: admin } as never);
    const params = (mockQuery.mock.calls[0]?.[1] as unknown[]) ?? [];
    const numericParams = params.filter((p) => typeof p === "number");
    expect(numericParams).toContain(50); // default
  });
});

describe("import history — missing optional metadata handled safely", () => {
  it("handles a null committed_at (STAGED batch) without error", async () => {
    mockQuery.mockResolvedValue({
      rows: [batchRow({ status: "STAGED", committed_at: null, warning_rows: 0, error_rows: 0 })],
    });
    const res = await GET(req(), { auth: admin } as never);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.batches[0].status).toBe("STAGED");
  });

  it("handles an empty history (no rows) with an empty list, not an error", async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    const res = await GET(req(), { auth: admin } as never);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.batches).toEqual([]);
  });
});

describe("import history — no internal detail leakage", () => {
  it("a DB failure returns a generic error, never SQL/stack", async () => {
    mockQuery.mockRejectedValue(new Error('relation "import_batches" does not exist\n  at PostgresQuery...'));
    const res = await GET(req(), { auth: admin } as never);
    // Either a clean 500 with a generic message, or an empty list — never the raw error.
    const text = await res.text();
    expect(text).not.toMatch(/at PostgresQuery|relation .* does not exist|SELECT .* FROM/i);
    expect(res.status).toBeLessThan(600);
  });
});
