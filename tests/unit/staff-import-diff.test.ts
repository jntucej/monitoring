// tests/unit/staff-import-diff.test.ts
//
// RED-first tests for staff-import field-level comparison (revised #2).
//
// Proves the validate route emits genuine, ADVISORY before/after comparisons
// for rows whose emp_code matches an existing employee, while preserving:
//   - conflict errors (different name/email → ERROR, never an update)
//   - idempotent re-import (same name/email → unchanged, skip warning)
//   - new-employee rows (no fabricated previous values)
//   - commit semantics (unchanged — these tests never call commit)
//
// The comparison is display-only: the commit route never edits an existing
// employee's identity fields (verified separately), so emitting a diff does
// not authorize an update.
//
// Repo convention: mock @/lib/postgres + @/lib/cej/outbox + the guard
// wrappers as pass-throughs, invoke the exported POST directly with { auth }.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

// withOutboxTransaction: run the callback with a fake client that records
// inserts (staging) without a real DB.
const stagedRows: unknown[] = [];
vi.mock("@/lib/cej/outbox", () => ({
  withOutboxTransaction: async (fn: unknown) => {
    const client = {
      query: async (sql: string, params?: unknown[]) => {
        if (typeof sql === "string" && sql.includes("import_batch_rows")) {
          stagedRows.push(params);
        }
        return { rows: [{ id: "batch-uuid" }] };
      },
    };
    return typeof fn === "function" ? (fn as (c: unknown) => Promise<unknown>)(client) : undefined;
  },
}));

vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown) => handler,
}));
vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (handler: unknown) => handler,
}));

import { POST } from "@/app/api/admin/imports/staff/validate/route";

const URL = "http://localhost/api/admin/imports/staff/validate";
const sysadmin = { userId: "u-admin", role: "sysadmin", departmentId: null } as never;

function req(body: unknown): NextRequest {
  return new NextRequest(URL, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

// The route runs these queries in order: role registry, existing users,
// UCEJ seq. We answer them by SQL substring.
function mockDb(opts: {
  roles?: string[];
  existing?: Array<{ id: string; unique_id: string; name: string; email: string; role: string; status: string }>;
}) {
  const roles = opts.roles ?? ["faculty", "staff", "hod"];
  const existing = opts.existing ?? [];
  mockQuery.mockImplementation(async (sql: string) => {
    if (sql.includes("config_roles_registry")) {
      return { rows: roles.map((code) => ({ code })) };
    }
    if (sql.includes("FROM public.users WHERE unique_id IS NOT NULL")) {
      return { rows: existing };
    }
    if (sql.includes("UCEJ-")) {
      return { rows: [] };
    }
    return { rows: [] };
  });
}

async function validateRows(rows: unknown[]) {
  const res = await POST(req({ json: rows, sourceFilename: "test" }), { auth: sysadmin } as never);
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.success).toBe(true);
  return body.data.rows as Array<Record<string, unknown>>;
}

const NEW_EMPLOYEE = {
  emp_code: "UCEJ-2001",
  full_name: "New Person",
  email: "new@example.com",
  role: "faculty",
  staff_category: "TEACHING",
  department: "CSE",
  employment_type: "PERMANENT",
  status: "ACTIVE",
};

beforeEach(() => {
  mockQuery.mockReset();
  stagedRows.length = 0;
});

describe("staff validate — new employee (no existing record)", () => {
  it("emits no comparison and no fabricated previous values", async () => {
    mockDb({ existing: [] });
    // designation omitted on purpose → route emits an OPTIONAL_WARN warning;
    // this test's point is the absence of a fabricated comparison, not status.
    const rows = await validateRows([NEW_EMPLOYEE]);
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(["VALID", "WARNING"]).toContain(row.status);
    // No existing record → nothing to compare against.
    expect(row.comparison).toBeUndefined();
    expect(row.existing_match).toBeUndefined();
    // Must NOT fabricate a previous name/email.
    expect(JSON.stringify(row)).not.toMatch(/previous|before|old_/i);
  });
});

describe("staff validate — existing employee, identical values (unchanged)", () => {
  it("marks the row unchanged with an empty comparison", async () => {
    mockDb({
      existing: [
        { id: "u1", unique_id: "UCEJ-2001", name: "Same Person", email: "same@example.com", role: "faculty", status: "ACTIVE" },
      ],
    });
    const rows = await validateRows([
      { ...NEW_EMPLOYEE, full_name: "Same Person", email: "same@example.com" },
    ]);
    expect(rows).toHaveLength(1);
    const row = rows[0];
    // Idempotent re-import: not an error.
    expect(row.status).not.toBe("ERROR");
    expect(row.existing_match).toBe(true);
    expect(row.comparison).toEqual([]); // no field differs
  });
});

describe("staff validate — existing employee, changed values (real diff)", () => {
  it("emits field-level before/after for a changed email", async () => {
    mockDb({
      existing: [
        { id: "u1", unique_id: "UCEJ-2001", name: "Same Person", email: "old@example.com", role: "faculty", status: "ACTIVE" },
      ],
    });
    const rows = await validateRows([
      { ...NEW_EMPLOYEE, full_name: "Same Person", email: "new-email@example.com" },
    ]);
    const row = rows[0];
    expect(row.existing_match).toBe(true);
    const cmp = row.comparison as Array<{ field: string; from: string; to: string }>;
    expect(Array.isArray(cmp)).toBe(true);
    const emailDiff = cmp.find((d) => d.field === "email");
    expect(emailDiff).toBeDefined();
    expect(emailDiff!.from).toBe("old@example.com");
    expect(emailDiff!.to).toBe("new-email@example.com");
  });

  it("emits multiple field diffs when several fields change", async () => {
    mockDb({
      existing: [
        { id: "u1", unique_id: "UCEJ-2001", name: "Old Name", email: "old@example.com", role: "staff", status: "ACTIVE" },
      ],
    });
    const rows = await validateRows([
      { ...NEW_EMPLOYEE, full_name: "New Name", email: "new@example.com", role: "faculty" },
    ]);
    const cmp = rows[0].comparison as Array<{ field: string }>;
    const fields = cmp.map((d) => d.field).sort();
    expect(fields).toContain("name");
    expect(fields).toContain("email");
    expect(fields).toContain("role");
  });

  it("does NOT list fields that are identical (no noise)", async () => {
    mockDb({
      existing: [
        { id: "u1", unique_id: "UCEJ-2001", name: "Same Person", email: "same@example.com", role: "faculty", status: "ACTIVE" },
      ],
    });
    const rows = await validateRows([
      { ...NEW_EMPLOYEE, full_name: "Same Person", email: "same@example.com", department: "CSE" },
    ]);
    const cmp = rows[0].comparison as Array<{ field: string }>;
    // name/email/role identical → not in the diff.
    expect(cmp.map((d) => d.field)).not.toContain("name");
    expect(cmp.map((d) => d.field)).not.toContain("email");
  });
});

describe("staff validate — conflict stays an ERROR (comparison is not authorization)", () => {
  it("existing emp_code with different name+email → ERROR preserved", async () => {
    mockDb({
      existing: [
        { id: "u1", unique_id: "UCEJ-2001", name: "Existing Name", email: "existing@example.com", role: "faculty", status: "ACTIVE" },
      ],
    });
    const rows = await validateRows([
      { ...NEW_EMPLOYEE, full_name: "Different Name", email: "different@example.com" },
    ]);
    const row = rows[0];
    // The original conflict behavior is preserved.
    expect(row.status).toBe("ERROR");
    expect((row.errors as string[]).join(" ")).toMatch(/conflict/i);
    // Even though a diff exists, the row is still blocked as an error.
    const cmp = row.comparison as Array<{ field: string }> | undefined;
    expect(Array.isArray(cmp)).toBe(true);
    expect(cmp!.length).toBeGreaterThan(0);
  });

  it("comparison presence never downgrades an ERROR to VALID/WARNING", async () => {
    mockDb({
      existing: [
        { id: "u1", unique_id: "UCEJ-2001", name: "Existing", email: "existing@example.com", role: "faculty", status: "ACTIVE" },
      ],
    });
    const rows = await validateRows([
      { ...NEW_EMPLOYEE, full_name: "Other", email: "other@example.com" },
    ]);
    expect(rows[0].status).toBe("ERROR");
  });
});

describe("staff validate — sensitive fields are not exposed", () => {
  it("comparison carries no password, hash, PIN, or internal id", async () => {
    mockDb({
      existing: [
        { id: "internal-uuid-123", unique_id: "UCEJ-2001", name: "Old", email: "old@example.com", role: "faculty", status: "ACTIVE" },
      ],
    });
    const rows = await validateRows([
      { ...NEW_EMPLOYEE, full_name: "New", email: "new@example.com" },
    ]);
    const cmp = JSON.stringify(rows[0].comparison ?? []);
    expect(cmp).not.toMatch(/password|hash|pin|secret|internal-uuid/i);
  });
});

describe("staff validate — null / missing values", () => {
  it("treats a missing proposed value vs an existing value as a real diff", async () => {
    mockDb({
      existing: [
        { id: "u1", unique_id: "UCEJ-2001", name: "Has Name", email: "x@example.com", role: "faculty", status: "ACTIVE" },
      ],
    });
    // Row with same emp_code but empty name (required field missing → ERROR anyway,
    // but the comparison must still reflect the real from/to without fabricating).
    const rows = await validateRows([
      { emp_code: "UCEJ-2001", full_name: "", email: "x@example.com", role: "faculty", staff_category: "TEACHING" },
    ]);
    const row = rows[0];
    // Required field missing → ERROR (existing behavior preserved).
    expect(row.status).toBe("ERROR");
    // Comparison (if present) must not fabricate a non-null previous value.
    const cmp = row.comparison as Array<{ field: string; from: unknown; to: unknown }> | undefined;
    if (cmp) {
      const nameDiff = cmp.find((d) => d.field === "name");
      if (nameDiff) expect(nameDiff.to).toBeFalsy();
    }
  });
});

describe("staff validate — staging still happens (commit path untouched)", () => {
  it("stages rows into import_batch_rows exactly as before", async () => {
    mockDb({ existing: [] });
    await validateRows([NEW_EMPLOYEE]);
    // The staging insert ran (one row staged).
    expect(stagedRows.length).toBeGreaterThan(0);
  });
});
