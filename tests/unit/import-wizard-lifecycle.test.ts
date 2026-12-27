// tests/unit/import-wizard-lifecycle.test.ts
//
// Integration tests for the reusable import wizard lifecycle (Phase 1 §5).
//
// Mocks the FOUR real import endpoints at the fetch boundary and drives the
// adapters end-to-end (parse → validate → commit), asserting the exact request
// schemas and the data-integrity guarantees:
//
//   (a) System A validate is zero-write (dry-run) and returns items.
//   (b) System A commit re-sends the payload (server re-validates) — never rows.
//   (c) Systems B/C validate creates a server-owned batch and returns its code.
//   (d) Systems B/C commit sends ONLY { batchCode } — never CSV/rows.
//   (e) A failed commit surfaces the server error and never fabricates success.
//   (f) The frontend never calls a cache-invalidation endpoint.
//   (g) ERROR rows are quarantined: the commit request carries no rows at all,
//       so ERROR rows can never reach a domain write through this path.
//
// These assert the CONTRACT the adapter encodes. They are NOT proof of database
// transaction behavior — that lives server-side and is exercised by the route's
// own tests. Repo convention: node environment, injected fetch, no live server.

import { describe, it, expect, vi } from "vitest";
import { AcademicConfigAdapter } from "@/components/import-wizard/adapters/AcademicConfigAdapter";
import { StudentImportAdapter } from "@/components/import-wizard/adapters/StudentImportAdapter";
import { StaffImportAdapter } from "@/components/import-wizard/adapters/StaffImportAdapter";
import { createJsonClient } from "@/components/import-wizard/adapters/http";

// A fetch mock that records every call and returns programmed responses.
function mockFetch(routes: Record<string, { status?: number; body: unknown }>) {
  const calls: Array<{ url: string; body: unknown }> = [];
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    const parsedBody = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url: String(url), body: parsedBody });
    const match = Object.keys(routes).find((k) => String(url).endsWith(k));
    const route = match ? routes[match] : { status: 404, body: { success: false, error: "NOT_FOUND", message: "no route" } };
    return new Response(JSON.stringify(route.body), {
      status: route.status ?? 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  return { fetchImpl, calls };
}

const STUDENT_VALIDATE_OK = {
  success: true,
  data: {
    batchId: "STU-1",
    total: 2,
    valid: 1,
    warning: 1,
    error: 0,
    rows: [
      { rowNo: 1, roll: "101", name: "A", status: "VALID", errors: [], warnings: [] },
      { rowNo: 2, roll: "102", name: "B", status: "WARNING", errors: [], warnings: ["fmt"] },
    ],
  },
};

describe("System A — academic-config lifecycle", () => {
  it("(a) validate is a zero-write dry-run that returns items", async () => {
    const { fetchImpl, calls } = mockFetch({
      "/bulk/validate": {
        body: {
          success: true,
          data: {
            ok: true,
            summary: { total: 1 },
            items: [{ kind: "course", index: 0, key: "C1", label: "C1", action: "CREATE", errors: [], warnings: [], diff: [] }],
          },
        },
      },
    });
    const adapter = new AcademicConfigAdapter(createJsonClient({ fetchImpl }));
    const parsed = await adapter.parse({ fileName: "c.json", contentType: "application/json", text: '{"courses":[{}]}' });
    const v = await adapter.validate(parsed, { mode: "courses" });
    // Only the validate endpoint was hit — no commit, no cache call.
    expect(calls.map((c) => c.url)).toHaveLength(1);
    expect(calls[0].url).toMatch(/\/bulk\/validate$/);
    expect(v.rows).toHaveLength(1);
    expect(v.batch).toBeNull(); // System A has no batch
  });

  it("(b) commit re-sends the payload (server re-validates), never rows or batchCode", async () => {
    const { fetchImpl, calls } = mockFetch({
      "/bulk/commit": { body: { success: true, data: { ok: true, summary: { committed: 1 } } } },
    });
    const adapter = new AcademicConfigAdapter(createJsonClient({ fetchImpl }));
    const parsed = await adapter.parse({ fileName: "c.json", contentType: "application/json", text: '{"x":1}' });
    await adapter.commit(parsed, { rows: [], summary: { total: 0, valid: 0, warning: 0, invalid: 0 }, batch: null }, { mode: "all", skipInvalid: false });
    expect(calls[0].url).toMatch(/\/bulk\/commit$/);
    expect(calls[0].body).toEqual({ payload: { x: 1 }, mode: "all", skipInvalid: false });
    expect(calls[0].body).not.toHaveProperty("rows");
    expect(calls[0].body).not.toHaveProperty("batchCode");
  });

  it("(e) a failed commit surfaces the server error, never fabricates success", async () => {
    const { fetchImpl } = mockFetch({
      "/bulk/commit": { status: 400, body: { success: false, error: "VALIDATION_FAILED", message: "whole batch refused" } },
    });
    const adapter = new AcademicConfigAdapter(createJsonClient({ fetchImpl }));
    const parsed = await adapter.parse({ fileName: "c.json", contentType: "application/json", text: '{"x":1}' });
    await expect(
      adapter.commit(parsed, { rows: [], summary: { total: 0, valid: 0, warning: 0, invalid: 0 }, batch: null }, {}),
    ).rejects.toThrow(/whole batch refused|VALIDATION_FAILED|Commit failed/);
  });
});

describe("Systems B/C — student/staff batch lifecycle", () => {
  it("(c) validate creates a server-owned batch and returns its code", async () => {
    const { fetchImpl, calls } = mockFetch({ "/students/validate": { body: STUDENT_VALIDATE_OK } });
    const adapter = new StudentImportAdapter(createJsonClient({ fetchImpl }));
    const parsed = await adapter.parse({ fileName: "s.csv", contentType: "text/csv", text: "roll_no,name\n101,A\n" });
    const v = await adapter.validate(parsed);
    expect(v.batch?.code).toBe("STU-1");
    expect(calls[0].url).toMatch(/\/students\/validate$/);
    // The raw CSV is sent verbatim to the server (the server is the authority).
    expect(calls[0].body).toHaveProperty("csv");
  });

  it("(d) commit sends ONLY { batchCode } — never CSV/rows", async () => {
    const { fetchImpl, calls } = mockFetch({
      "/students/validate": { body: STUDENT_VALIDATE_OK },
      "/students/commit": { body: { success: true, data: { committed: 1 } } },
    });
    const adapter = new StudentImportAdapter(createJsonClient({ fetchImpl }));
    const parsed = await adapter.parse({ fileName: "s.csv", contentType: "text/csv", text: "roll_no,name\n101,A\n" });
    const v = await adapter.validate(parsed);
    await adapter.commit(parsed, v, {});
    const commitCall = calls.find((c) => c.url.endsWith("/students/commit"))!;
    expect(commitCall.body).toEqual({ batchCode: "STU-1" });
    expect(commitCall.body).not.toHaveProperty("csv");
    expect(commitCall.body).not.toHaveProperty("rows");
  });

  it("(g) ERROR rows are quarantined — the commit request carries no rows, so they cannot reach a write", async () => {
    const { fetchImpl, calls } = mockFetch({
      "/staff/validate": {
        body: {
          success: true,
          data: {
            batchCode: "STAFF-1",
            total: 2,
            valid: 1,
            warning: 0,
            error: 1,
            rows: [
              { rowNo: 1, name: "A", status: "VALID", errors: [], warnings: [] },
              { rowNo: 2, name: "B", status: "ERROR", errors: ["missing field"], warnings: [] },
            ],
          },
        },
      },
      "/staff/commit": { body: { success: true, data: { committed: 1 } } },
    });
    const adapter = new StaffImportAdapter(createJsonClient({ fetchImpl }));
    const parsed = await adapter.parse({ fileName: "s.csv", contentType: "text/csv", text: "name\nA\nB\n" });
    const v = await adapter.validate(parsed);
    // The adapter maps the ERROR row to status "invalid" and reports it.
    expect(v.summary.invalid).toBe(1);
    expect(v.rows.find((r) => r.index === 2)?.status).toBe("invalid");
    await adapter.commit(parsed, v, {});
    const commitCall = calls.find((c) => c.url.endsWith("/staff/commit"))!;
    // The commit references ONLY the server batch; the server decides which
    // rows to commit (VALID+WARNING). The ERROR row is never sent by us.
    expect(commitCall.body).toEqual({ batchCode: "STAFF-1" });
  });

  it("(e) a failed commit surfaces the server error", async () => {
    const { fetchImpl } = mockFetch({
      "/students/validate": { body: STUDENT_VALIDATE_OK },
      "/students/commit": { status: 404, body: { success: false, error: "BATCH_NOT_FOUND", message: "No import batch" } },
    });
    const adapter = new StudentImportAdapter(createJsonClient({ fetchImpl }));
    const parsed = await adapter.parse({ fileName: "s.csv", contentType: "text/csv", text: "roll_no,name\n101,A\n" });
    const v = await adapter.validate(parsed);
    await expect(adapter.commit(parsed, v, {})).rejects.toThrow(/No import batch|BATCH_NOT_FOUND|Commit failed/);
  });

  it("(f) the frontend never calls a cache-invalidation endpoint", async () => {
    const { fetchImpl, calls } = mockFetch({
      "/students/validate": { body: STUDENT_VALIDATE_OK },
      "/students/commit": { body: { success: true, data: { committed: 1 } } },
    });
    const adapter = new StudentImportAdapter(createJsonClient({ fetchImpl }));
    const parsed = await adapter.parse({ fileName: "s.csv", contentType: "text/csv", text: "roll_no,name\n101,A\n" });
    const v = await adapter.validate(parsed);
    await adapter.commit(parsed, v, {});
    const urls = calls.map((c) => c.url);
    expect(urls.some((u) => /cache|invalidate/i.test(u))).toBe(false);
  });

  it("refuses to commit without a staged batch (no batchCode → no request)", async () => {
    const { fetchImpl, calls } = mockFetch({});
    const adapter = new StudentImportAdapter(createJsonClient({ fetchImpl }));
    await expect(
      adapter.commit({} as never, { rows: [], summary: { total: 0, valid: 0, warning: 0, invalid: 0 }, batch: null }, {}),
    ).rejects.toThrow(/No staged batch/);
    expect(calls).toHaveLength(0); // no request fired
  });
});
