/**
 * tests/unit/staff-profiles.test.ts — the 3-layer staff CRUD + escalation.
 *
 * Covers:
 *   GET  /api/admin/staff                  — list staff with filters
 *   POST /api/admin/staff                  — create a LAYER 1 staff_profile
 *   POST /api/admin/staff/[id]/escalation  — open a PENDING escalation
 *
 * Plus the schema conformance of the staff_profiles migration (the 3 layers
 * are present, the OUTSOURCED contract CHECK, the RLS policies).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: async (fn: (tx: { query: unknown }) => Promise<unknown>) =>
    fn({ query: (...a: unknown[]) => mockQuery(...a) }),
}));
vi.mock("@/server/http/mutation-guard", () => ({
  withAdminMutation: (handler: unknown) => handler,
}));

import { GET as getStaff, POST as postStaff } from "@/app/api/admin/staff/route";
import { POST as postEscalation } from "@/app/api/admin/staff/[id]/escalation/route";

function staffReq(method: string, url: string, body?: unknown, role = "admin"): NextRequest {
  const r = new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  (r as unknown as { auth: unknown }).auth = {
    userId: "11111111-1111-4111-8111-111111111111",
    role,
  };
  return r;
}

beforeEach(() => mockQuery.mockReset());

describe("GET /api/admin/staff", () => {
  it("lists staff with department filter", async () => {
    mockQuery.mockResolvedValue({
      rows: [
        { staff_id: "11111111-1111-4111-8111-111111111111", employee_code: "S001", full_name: "Dr. A" },
      ],
    });
    const res = await getStaff(
      staffReq("GET", "http://x/api/admin/staff?department=cse"),
      { auth: { userId: "1", role: "admin" } }
    );
    expect(res.status).toBe(200);
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/sp\.primary_department\s*=\s*\$1/);
    expect((mockQuery.mock.calls[0][1] as unknown[])[0]).toBe("cse");
  });

  it("no filter returns all (capped at 500)", async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    const res = await getStaff(
      staffReq("GET", "http://x/api/admin/staff"),
      { auth: { userId: "1", role: "admin" } }
    );
    expect(res.status).toBe(200);
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).not.toMatch(/WHERE/);
    expect(sql).toMatch(/LIMIT 500/);
  });
});

describe("POST /api/admin/staff", () => {
  it("creates a LAYER 1 staff_profile", async () => {
    mockQuery.mockResolvedValue({ rows: [{ staff_id: "22222222-2222-4222-8222-222222222222" }] });
    const res = await postStaff(
      staffReq("POST", "http://x/api/admin/staff", {
        staff_id: "22222222-2222-4222-8222-222222222222",
        employee_code: "S002",
        full_name: "Dr. B",
        staff_category: "TEACHING",
        designation: "Professor",
        system_role_key: "faculty",
        employment_type: "PERMANENT",
        primary_department: "cse",
      }),
      { auth: { userId: "1", role: "admin" } }
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.employee_code).toBe("S002");
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/INSERT INTO public\.staff_profiles/);
  });

  it("400 when OUTSOURCED staff lack a vendor contract", async () => {
    const res = await postStaff(
      staffReq("POST", "http://x/api/admin/staff", {
        staff_id: "33333333-3333-4333-8333-333333333333",
        employee_code: "S003",
        full_name: "Outsourced",
        staff_category: "HOSTEL_ESTATE_SECURITY",
        designation: "Security Guard",
        system_role_key: "operator",
        employment_type: "OUTSOURCED",
      }),
      { auth: { userId: "1", role: "admin" } }
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.success).toBe(false);
  });

  it("400 on an invalid staff_category", async () => {
    const res = await postStaff(
      staffReq("POST", "http://x/api/admin/staff", {
        staff_id: "44444444-4444-4444-8444-444444444444",
        employee_code: "S004",
        full_name: "X",
        staff_category: "NOT_A_CATEGORY",
        designation: "Y",
        system_role_key: "faculty",
        employment_type: "PERMANENT",
      }),
      { auth: { userId: "1", role: "admin" } }
    );
    expect(res.status).toBe(400);
  });
});

describe("POST /api/admin/staff/[id]/escalation", () => {
  it("opens a PENDING escalation governance_action", async () => {
    mockQuery
      .mockResolvedValueOnce({
        // staff profile load
        rows: [
          {
            staff_id: "55555555-5555-4555-8555-555555555555",
            employee_code: "S005",
            full_name: "Dr. C",
            system_role_key: "faculty",
            reporting_to_role: "hod",
            active_policy_version: "66666666-6666-4666-8666-666666666666",
            owner_role: "admin",
            lock_reason: "Locked by policy v3",
          },
        ],
      })
      .mockResolvedValueOnce({
        // matrix row lookup (staff_field_unlock)
        rows: [{ id: "77777777-7777-4777-8777-777777777777" }],
      })
      .mockResolvedValueOnce({
        // insert governance_actions
        rows: [{ id: "88888888-8888-4888-8888-888888888888", status: "PENDING" }],
      })
      .mockResolvedValueOnce({ rows: [] }); // insert history
    const res = await postEscalation(
      staffReq(
        "POST",
        "http://x/api/admin/staff/55555555-5555-4555-8555-555555555555/escalation",
        { field: "primary_department", reason: "Transfer to ECE" }
      ),
      { auth: { userId: "1", role: "admin" } }
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.governance_action_id).toBe("88888888-8888-4888-8888-888888888888");
    expect(body.data.status).toBe("PENDING");
    expect(body.data.target_role).toBe("hod");
  });

  it("404 when the staff profile does not exist", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const res = await postEscalation(
      staffReq(
        "POST",
        "http://x/api/admin/staff/99999999-9999-4999-8999-999999999999/escalation",
        { field: "x", reason: "y" }
      ),
      { auth: { userId: "1", role: "admin" } }
    );
    expect(res.status).toBe(404);
  });

  it("409 when the field has no lock lineage (no active policy_version)", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          staff_id: "aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa",
          employee_code: "S006",
          full_name: "X",
          system_role_key: "faculty",
          reporting_to_role: "hod",
          active_policy_version: null,
          owner_role: "admin",
          lock_reason: null,
        },
      ],
    });
    const res = await postEscalation(
      staffReq(
        "POST",
        "http://x/api/admin/staff/aaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa/escalation",
        { field: "x", reason: "y" }
      ),
      { auth: { userId: "1", role: "admin" } }
    );
    expect(res.status).toBe(409);
  });
});

describe("staff_profiles schema (static conformance)", () => {
  const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const sql = readFileSync(
    resolve(ROOT, "database/migrations/20271230000005_staff_profiles.sql"),
    "utf8"
  );

  it("has all 3 layers (baseline + self-service + lock lineage)", () => {
    // LAYER 1
    for (const col of [
      "staff_category", "employment_type", "primary_department",
      "reporting_to_role", "escalation_sla_hours", "allowed_campus_zones",
      "map_visibility_mode", "vendor_contract_ref",
    ]) {
      expect(sql, `missing LAYER 1 col ${col}`).toContain(col);
    }
    // LAYER 2
    for (const col of ["verified_phone", "verified_email", "emergency_contact", "notification_channel", "shift_acknowledged_at"]) {
      expect(sql, `missing LAYER 2 col ${col}`).toContain(col);
    }
    // LAYER 3
    for (const col of ["active_policy_version", "steward_id", "owner_role", "lock_reason"]) {
      expect(sql, `missing LAYER 3 col ${col}`).toContain(col);
    }
  });

  it("enforces the OUTSOURCED vendor-contract invariant", () => {
    expect(sql).toMatch(/chk_outsourced_contract/);
    expect(sql).toMatch(/vendor_contract_ref IS NOT NULL/);
  });

  it("enables RLS with the self-service + admin write policies", () => {
    expect(sql).toMatch(/ENABLE ROW LEVEL SECURITY/);
    expect(sql).toMatch(/staff_profiles_self_service/);
    expect(sql).toMatch(/staff_profiles_write_admin/);
  });

  it("the staff_field_unlock matrix action is registered", () => {
    const matrixSql = readFileSync(
      resolve(ROOT, "database/migrations/20271230000006_staff_field_unlock_matrix.sql"),
      "utf8"
    );
    expect(matrixSql).toContain("'staff_field_unlock'");
    expect(matrixSql).toMatch(/step_up_quorum/);
  });
});
