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
    // Query order: count (call 0), page (call 1). Offset is on the page query.
    const params = (mockQuery.mock.calls[1]?.[1] as unknown[]) ?? [];
    expect(params).toContain(20);
  });

  it("defaults limit when absent", async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await GET(req(), { auth: admin } as never);
    // Query order: count (call 0), page (call 1). Limit is on the page query.
    const params = (mockQuery.mock.calls[1]?.[1] as unknown[]) ?? [];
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

describe("import history — total count (gap 2)", () => {
  it("returns a total alongside the page", async () => {
    // Query order: COUNT(*), page SELECT, then the batched users lookup
    // (batchRow has a string uploaded_by, so the lookup runs).
    mockQuery
      .mockResolvedValueOnce({ rows: [{ total: 42 }] })
      .mockResolvedValueOnce({ rows: [batchRow()] })
      .mockResolvedValueOnce({ rows: [] });
    const res = await GET(req(), { auth: admin } as never);
    const body = await res.json();
    expect(body.data.total).toBe(42);
    expect(body.data.batches).toHaveLength(1);
  });

  it("applies the same workflow filter to the count as to the page", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ total: 7 }] })
      .mockResolvedValueOnce({ rows: [batchRow({ batch_code: "STAFF-9" })] });
    await GET(req("?workflow=staff"), { auth: admin } as never);
    // Both queries must carry the STAFF filter.
    const countParams = (mockQuery.mock.calls[0]?.[1] as unknown[]) ?? [];
    const pageParams = (mockQuery.mock.calls[1]?.[1] as unknown[]) ?? [];
    expect(JSON.stringify(countParams)).toMatch(/STAFF/);
    expect(JSON.stringify(pageParams)).toMatch(/STAFF/);
  });

  it("the count query is read-only (SELECT COUNT, no write)", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ total: 0 }] })
      .mockResolvedValueOnce({ rows: [] });
    await GET(req(), { auth: admin } as never);
    const countSql = String(mockQuery.mock.calls[0][0]).trim();
    expect(/^\s*SELECT\b/i.test(countSql)).toBe(true);
    expect(countSql).toMatch(/COUNT/i);
    expect(countSql).not.toMatch(/\b(INSERT|UPDATE|DELETE|ALTER|CREATE|DROP|TRUNCATE)\b/i);
  });

  it("handles a missing/zero total safely", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // no count row
      .mockResolvedValueOnce({ rows: [] });
    const res = await GET(req(), { auth: admin } as never);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.data.total).toBe("number");
  });
});

describe("import history — uploader name resolution (gap 3, no N+1)", () => {
  it("resolves uploaded_by to a name via a single batched lookup", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ total: 1 }] }) // count
      .mockResolvedValueOnce({ rows: [batchRow({ uploaded_by: "u-uploader" })] }) // page
      .mockResolvedValueOnce({ rows: [{ id: "u-uploader", name: "Ada Admin" }] }); // batched user lookup
    const res = await GET(req(), { auth: admin } as never);
    const body = await res.json();
    expect(body.data.batches[0].uploaded_by_name).toBe("Ada Admin");
  });

  it("uses ONE batched lookup regardless of page size (no N+1)", async () => {
    const many = Array.from({ length: 10 }, (_, i) => batchRow({ id: `b${i}`, uploaded_by: `u${i}` }));
    mockQuery
      .mockResolvedValueOnce({ rows: [{ total: 10 }] }) // count
      .mockResolvedValueOnce({ rows: many }) // page (10 rows)
      .mockResolvedValueOnce({ rows: [] }); // ONE batched lookup for all 10
    await GET(req(), { auth: admin } as never);
    // Exactly 3 queries total: count + page + one batched user lookup.
    expect(mockQuery).toHaveBeenCalledTimes(3);
    const userSql = String(mockQuery.mock.calls[2][0]);
    expect(userSql).toMatch(/ANY\(/); // batched, not per-row
  });

  it("renders a null name for an unknown/null uploader without error", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ total: 1 }] })
      .mockResolvedValueOnce({ rows: [batchRow({ uploaded_by: null })] })
      .mockResolvedValueOnce({ rows: [] });
    const res = await GET(req(), { auth: admin } as never);
    const body = await res.json();
    expect(body.data.batches[0].uploaded_by_name).toBeNull();
  });

  it("does not query users when there are no rows (no wasted lookup)", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ total: 0 }] })
      .mockResolvedValueOnce({ rows: [] });
    await GET(req(), { auth: admin } as never);
    // count + page only; no user lookup for an empty page.
    expect(mockQuery).toHaveBeenCalledTimes(2);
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
