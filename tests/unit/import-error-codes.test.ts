// tests/unit/import-error-codes.test.ts
//
// RED-first tests for stable machine-readable validation error codes (#3).
//
// Proves, against the ACTUAL validation output of each producer:
//   - every error/warning condition emits its correct stable code
//   - the same condition always yields the same code (deterministic)
//   - codes are independent of message wording (rewording never changes code)
//   - multiple errors on one row retain separate codes
//   - warnings stay warnings (WARNING_* prefix), never misclassified as ERROR
//   - row/field associations remain correct
//   - staff conflict remains a hard ERROR (carries ERROR_CONFLICT)
//   - student duplicate/skip behavior unchanged
//   - no internal details (SQL/stack) leak into codes
//
// Producers covered:
//   A. student bulk — src/lib/user-import.ts validateImport (object errors)
//   B. staff validate — /api/admin/imports/staff/validate (string errors →
//      parallel error_codes[]/warning_codes[])
//   C. admin-student validate — /api/admin/imports/students/validate
//
// Repo convention: mock @/lib/postgres (+ supabase for A) and the guard
// wrappers as pass-throughs, invoke producers directly.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { IMPORT_ERROR_CODES } from "@/lib/import-error-codes";

// ─── Producer A: student bulk validateImport ────────────────────────────────
const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));
// validateImport only touches supabase AFTER the validation loop (commit path);
// the row-level errors we test are produced before any supabase call.
// @/lib/db re-exports `supabase` from @/lib/dbClient, so the mock must provide
// every export db.ts imports (supabase, invalidateAllUserSessions,
// getSupabaseServiceClient) or the module fails to load. The factory is
// hoisted, so the stub is built inline (no top-level const).
vi.mock("@/lib/dbClient", () => {
  const emptySupabase = { from: () => ({ select: () => ({ in: () => Promise.resolve({ data: [] }) }) }) };
  return {
    supabase: emptySupabase,
    invalidateAllUserSessions: vi.fn(),
    getSupabaseServiceClient: () => emptySupabase,
  };
});

import { validateImport } from "@/lib/user-import";

beforeEach(() => {
  mockQuery.mockReset();
  // departments registry: empty → department resolution is skipped (no false errors)
  mockQuery.mockResolvedValue({ rows: [] });
});

describe("A. student bulk validateImport — stable codes on object errors", () => {
  it("emits ERROR_REQUIRED_FIELD for a missing name", async () => {
    const result = await validateImport([{ email: "a@b.com", role: "student", "H.T NO.": "24JJ1A0501" }]);
    const err = result.errors.find((e) => e.field === "name");
    expect(err).toBeDefined();
    expect((err as { code?: string }).code).toBe(IMPORT_ERROR_CODES.ERROR_REQUIRED_FIELD);
  });

  it("emits ERROR_INVALID_FORMAT for a bad email", async () => {
    const result = await validateImport([{ name: "X", email: "not-an-email", role: "student", "H.T NO.": "24JJ1A0501" }]);
    const err = result.errors.find((e) => e.field === "email");
    expect(err).toBeDefined();
    expect((err as { code?: string }).code).toBe(IMPORT_ERROR_CODES.ERROR_INVALID_FORMAT);
  });

  it("emits ERROR_REQUIRED_FIELD for a missing roll on a student", async () => {
    const result = await validateImport([{ name: "X", email: "a@b.com", role: "student" }]);
    const err = result.errors.find((e) => e.field === "roll");
    expect(err).toBeDefined();
    expect((err as { code?: string }).code).toBe(IMPORT_ERROR_CODES.ERROR_REQUIRED_FIELD);
  });

  it("emits ERROR_DUPLICATE for a duplicate email in file", async () => {
    const result = await validateImport([
      { name: "A", email: "dup@b.com", role: "student", "H.T NO.": "24JJ1A0501" },
      { name: "B", email: "dup@b.com", role: "student", "H.T NO.": "24JJ1A0502" },
    ]);
    const err = result.errors.find((e) => e.field === "email" && /duplicate/i.test(e.message));
    expect(err).toBeDefined();
    expect((err as { code?: string }).code).toBe(IMPORT_ERROR_CODES.ERROR_DUPLICATE);
  });

  it("emits ERROR_VALUE_NOT_ALLOWED for an invalid role", async () => {
    const result = await validateImport([{ name: "X", email: "a@b.com", role: "not-a-role", "H.T NO.": "24JJ1A0501" }]);
    const err = result.errors.find((e) => e.field === "role");
    expect(err).toBeDefined();
    expect((err as { code?: string }).code).toBe(IMPORT_ERROR_CODES.ERROR_VALUE_NOT_ALLOWED);
  });

  it("emits ERROR_INVALID_FORMAT for a roll that fails the pattern", async () => {
    const result = await validateImport([{ name: "X", email: "a@b.com", role: "student", "H.T NO.": "BADROLL" }]);
    const err = result.errors.find((e) => e.field === "roll");
    expect(err).toBeDefined();
    expect((err as { code?: string }).code).toBe(IMPORT_ERROR_CODES.ERROR_INVALID_FORMAT);
  });

  it("is deterministic: the same condition yields the same code twice", async () => {
    const r1 = await validateImport([{ email: "a@b.com", role: "student", "H.T NO.": "24JJ1A0501" }]);
    const r2 = await validateImport([{ email: "a@b.com", role: "student", "H.T NO.": "24JJ1A0501" }]);
    expect(r1.errors[0]?.code).toBe(r2.errors[0]?.code);
  });

  it("retains separate codes for multiple errors across rows", async () => {
    const result = await validateImport([
      { email: "a@b.com", role: "student", "H.T NO.": "24JJ1A0501" }, // missing name
      { name: "Y", email: "bad", role: "student", "H.T NO.": "24JJ1A0502" }, // bad email
    ]);
    const codes = result.errors.map((e) => (e as { code?: string }).code);
    expect(codes).toContain(IMPORT_ERROR_CODES.ERROR_REQUIRED_FIELD);
    expect(codes).toContain(IMPORT_ERROR_CODES.ERROR_INVALID_FORMAT);
    expect(new Set(codes).size).toBe(codes.length); // distinct per condition
  });

  it("does not leak SQL/stack into codes or messages", async () => {
    const result = await validateImport([{ email: "a@b.com", role: "student", "H.T NO.": "24JJ1A0501" }]);
    const blob = JSON.stringify(result.errors);
    expect(blob).not.toMatch(/SELECT|FROM public|at\s+\w+\s+\(|Error:\s|stack/i);
  });
});

// ─── Producer B: staff validate route ───────────────────────────────────────
const stagedRows: unknown[] = [];
vi.mock("@/lib/cej/outbox", () => ({
  withOutboxTransaction: async (fn: unknown) => {
    const client = {
      query: async (sql: string, params?: unknown[]) => {
        if (typeof sql === "string" && sql.includes("import_batch_rows")) stagedRows.push(params);
        return { rows: [{ id: "batch-uuid" }] };
      },
    };
    return typeof fn === "function" ? (fn as (c: unknown) => Promise<unknown>)(client) : undefined;
  },
}));
vi.mock("@/middleware/authorization", () => ({ withAuthorization: (h: unknown) => h }));
vi.mock("@/server/http/mutation-guard", () => ({ withMutationGuard: (h: unknown) => h }));

import { POST as staffValidate } from "@/app/api/admin/imports/staff/validate/route";

const STAFF_URL = "http://localhost/api/admin/imports/staff/validate";
const sysadmin = { userId: "u-admin", role: "sysadmin", departmentId: null } as never;

function staffReq(body: unknown): NextRequest {
  return new NextRequest(STAFF_URL, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

function mockStaffDb(opts: { roles?: string[]; existing?: Array<Record<string, string>> } = {}) {
  const roles = opts.roles ?? ["faculty", "staff", "hod"];
  const existing = opts.existing ?? [];
  mockQuery.mockImplementation(async (sql: string) => {
    if (sql.includes("config_roles_registry")) return { rows: roles.map((code) => ({ code })) };
    if (sql.includes("FROM public.users WHERE unique_id IS NOT NULL")) return { rows: existing };
    if (sql.includes("UCEJ-")) return { rows: [] };
    return { rows: [] };
  });
}

async function staffValidateRows(rows: unknown[]) {
  const res = await staffValidate(staffReq({ json: rows, sourceFilename: "t" }), { auth: sysadmin } as never);
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.success).toBe(true);
  return body.data.rows as Array<Record<string, unknown>>;
}

const STAFF_ROW = {
  emp_code: "UCEJ-3001",
  full_name: "Staff Person",
  email: "staff@example.com",
  role: "faculty",
  staff_category: "TEACHING",
  department: "CSE",
  employment_type: "PERMANENT",
  status: "ACTIVE",
  designation: "Lecturer",
};

describe("B. staff validate — stable codes (parallel arrays, strings preserved)", () => {
  it("emits ERROR_REQUIRED_FIELD codes for missing required fields", async () => {
    mockStaffDb();
    const rows = await staffValidateRows([{ emp_code: "UCEJ-3001", email: "x@y.com", role: "faculty", staff_category: "TEACHING" }]);
    const row = rows[0];
    expect(row.status).toBe("ERROR");
    const codes = row.error_codes as string[];
    expect(Array.isArray(codes)).toBe(true);
    expect(codes).toContain(IMPORT_ERROR_CODES.ERROR_REQUIRED_FIELD);
    // string errors[] preserved for legacy consumers
    expect(typeof (row.errors as string[])[0]).toBe("string");
  });

  it("emits ERROR_VALUE_NOT_ALLOWED for a role not in the registry", async () => {
    mockStaffDb({ roles: ["faculty"] });
    const rows = await staffValidateRows([{ ...STAFF_ROW, role: "wizard" }]);
    expect((rows[0].error_codes as string[])).toContain(IMPORT_ERROR_CODES.ERROR_VALUE_NOT_ALLOWED);
  });

  it("emits ERROR_DUPLICATE for a duplicate email belonging to another user", async () => {
    mockStaffDb({
      existing: [{ id: "u1", unique_id: "UCEJ-9999", name: "Other", email: "taken@example.com", role: "faculty", status: "ACTIVE" }],
    });
    const rows = await staffValidateRows([{ ...STAFF_ROW, email: "taken@example.com" }]);
    expect((rows[0].error_codes as string[])).toContain(IMPORT_ERROR_CODES.ERROR_DUPLICATE);
  });

  it("emits ERROR_CONFLICT and stays ERROR for a conflicting existing emp_code", async () => {
    mockStaffDb({
      existing: [{ id: "u1", unique_id: "UCEJ-3001", name: "Existing Name", email: "existing@example.com", role: "faculty", status: "ACTIVE" }],
    });
    const rows = await staffValidateRows([{ ...STAFF_ROW, full_name: "Different", email: "different@example.com" }]);
    const row = rows[0];
    expect(row.status).toBe("ERROR"); // conflict stays a hard error
    expect((row.error_codes as string[])).toContain(IMPORT_ERROR_CODES.ERROR_CONFLICT);
    expect((row.errors as string[]).join(" ")).toMatch(/conflict/i);
  });

  it("emits ERROR_CONDITIONAL_FIELD_REQUIRED for OUTSOURCED missing vendor fields", async () => {
    mockStaffDb();
    const rows = await staffValidateRows([{ ...STAFF_ROW, employment_type: "OUTSOURCED" }]);
    expect((rows[0].error_codes as string[])).toContain(IMPORT_ERROR_CODES.ERROR_CONDITIONAL_FIELD_REQUIRED);
  });

  it("emits WARNING_OPTIONAL_FIELD_MISSING (not ERROR) for a missing optional field", async () => {
    mockStaffDb();
    const row = { ...STAFF_ROW };
    delete (row as Record<string, unknown>).designation;
    const rows = await staffValidateRows([row]);
    expect(rows[0].status).toBe("WARNING"); // warning, not error
    expect((rows[0].warning_codes as string[])).toContain(IMPORT_ERROR_CODES.WARNING_OPTIONAL_FIELD_MISSING);
    expect((rows[0].error_codes as string[]) ?? []).not.toContain(IMPORT_ERROR_CODES.WARNING_OPTIONAL_FIELD_MISSING);
  });

  it("emits WARNING_SKIPPED_EXISTING for an idempotent re-import (same name/email)", async () => {
    mockStaffDb({
      existing: [{ id: "u1", unique_id: "UCEJ-3001", name: "Staff Person", email: "staff@example.com", role: "faculty", status: "ACTIVE" }],
    });
    const rows = await staffValidateRows([STAFF_ROW]);
    expect((rows[0].warning_codes as string[])).toContain(IMPORT_ERROR_CODES.WARNING_SKIPPED_EXISTING);
    expect(rows[0].status).not.toBe("ERROR");
  });

  it("warning_codes and error_codes are parallel to warnings[]/errors[] (same index)", async () => {
    mockStaffDb({ roles: ["faculty"] });
    const rows = await staffValidateRows([{ ...STAFF_ROW, role: "wizard" }]);
    const row = rows[0];
    expect((row.error_codes as string[]).length).toBe((row.errors as string[]).length);
    expect((row.warning_codes as string[]).length).toBe((row.warnings as string[]).length);
  });

  it("is deterministic: same condition → same code", async () => {
    mockStaffDb({ roles: ["faculty"] });
    const r1 = await staffValidateRows([{ ...STAFF_ROW, role: "wizard" }]);
    const r2 = await staffValidateRows([{ ...STAFF_ROW, role: "wizard" }]);
    expect(r1[0].error_codes).toEqual(r2[0].error_codes);
  });

  it("does not leak SQL/stack into codes", async () => {
    mockStaffDb({ roles: ["faculty"] });
    const rows = await staffValidateRows([{ ...STAFF_ROW, role: "wizard" }]);
    const blob = JSON.stringify(rows[0]);
    expect(blob).not.toMatch(/SELECT|FROM public|at\s+\w+\s+\(|stack/i);
  });
});

// ─── Producer C: admin-student validate route ───────────────────────────────
import { POST as stuValidate } from "@/app/api/admin/imports/students/validate/route";

const STU_URL = "http://localhost/api/admin/imports/students/validate";

function stuReq(body: unknown): NextRequest {
  return new NextRequest(STU_URL, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

function mockStuDb(opts: { rules?: Array<Record<string, unknown>>; sections?: Array<Record<string, unknown>> } = {}) {
  mockQuery.mockImplementation(async (sql: string) => {
    if (sql.includes("roll_format_rules")) return { rows: opts.rules ?? [] };
    if (sql.includes("class_sections")) return { rows: opts.sections ?? [] };
    return { rows: [] };
  });
}

async function stuValidateRows(rows: unknown[]) {
  const res = await stuValidate(stuReq({ json: rows }), { auth: sysadmin } as never);
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.success).toBe(true);
  return body.data.rows as Array<Record<string, unknown>>;
}

describe("C. admin-student validate — stable codes", () => {
  it("emits ERROR_REQUIRED_FIELD for a missing ht_no", async () => {
    mockStuDb();
    const rows = await stuValidateRows([{ name: "X", department: "CSE" }]);
    expect((rows[0].error_codes as string[])).toContain(IMPORT_ERROR_CODES.ERROR_REQUIRED_FIELD);
    expect(typeof (rows[0].errors as string[])[0]).toBe("string");
  });

  it("emits ERROR_REQUIRED_FIELD for a missing name", async () => {
    mockStuDb();
    const rows = await stuValidateRows([{ ht_no: "24JJ1A0501" }]);
    expect((rows[0].error_codes as string[])).toContain(IMPORT_ERROR_CODES.ERROR_REQUIRED_FIELD);
  });

  it("emits ERROR_REFERENCE_NOT_FOUND for a department with no active section", async () => {
    mockStuDb({ sections: [] });
    const rows = await stuValidateRows([{ ht_no: "24JJ1A0501", name: "X", department: "CSE" }]);
    expect((rows[0].error_codes as string[])).toContain(IMPORT_ERROR_CODES.ERROR_REFERENCE_NOT_FOUND);
  });

  it("emits WARNING_FORMAT_UNMATCHED (not ERROR) for an unmatched roll", async () => {
    mockStuDb({ rules: [], sections: [] });
    const rows = await stuValidateRows([{ ht_no: "ZZZ", name: "X", department: "" }]);
    expect(rows[0].status).toBe("WARNING");
    expect((rows[0].warning_codes as string[])).toContain(IMPORT_ERROR_CODES.WARNING_FORMAT_UNMATCHED);
  });

  it("warning_codes/error_codes are parallel to warnings[]/errors[]", async () => {
    mockStuDb({ sections: [] });
    const rows = await stuValidateRows([{ ht_no: "24JJ1A0501", name: "X", department: "CSE" }]);
    expect((rows[0].error_codes as string[]).length).toBe((rows[0].errors as string[]).length);
  });
});
