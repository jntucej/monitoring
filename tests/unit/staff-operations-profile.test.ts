// tests/unit/staff-operations-profile.test.ts
//
// Phase 6 — E2E verification tests against real DB.
//
// Covers:
//   GET /api/staff/profile  — profile + computed performance metrics
//   PUT /api/staff/profile  — self-service field updates (idempotent-ish)
//
// Uses the real postgres pool via @/lib/postgres `query()`. Auth (U7 chain)
// is mocked via @/lib/authContext so requests arrive as an authenticated staff
// user. No mocks on data — every assertion reads/writes the real database.
//
// DB-gated: these are real-DB E2E tests, so they only run when DATABASE_URL is
// set (the repo convention — see institutional-audit-hardening.test.ts). Without
// a DB they are skipped rather than failing with ECONNREFUSED, so `npm test`
// stays green in environments without a database. CI provides DATABASE_URL and
// exercises them fully.

import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from "vitest";
import { query } from "@/lib/postgres";
import { NextRequest } from "next/server";
import { GET as getProfile, PUT as putProfile } from "@/app/api/staff/profile/route";

const STAFF_ID = "00000000-0000-0000-0000-000000000001";

vi.mock("@/lib/authContext", () => ({
  requireAuthenticatedUser: async () => ({
    userId: "00000000-0000-0000-0000-000000000001",
    role: "staff",
    isActive: true,
  }),
  requirePermission: vi.fn().mockResolvedValue(undefined),
  validateResourceOperation: vi.fn().mockResolvedValue(undefined),
  getGateStudentInfo: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/lib/auth-token", () => ({
  verifyAccessToken: vi.fn().mockResolvedValue({ sub: "00000000-0000-0000-0000-000000000001" }),
}));

async function ensureStaffUser() {
  await query(
    `INSERT INTO users (id, unique_id, handle, email, name, role, status, password_hash, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', $7, NOW())
     ON CONFLICT (id) DO UPDATE SET
       role = 'staff',
       status = 'ACTIVE'`,
    [STAFF_ID, "STF-TEST-001", "stf-test-001", "stf-test-001@gate.local", "Test Staff", "staff", null]
  );
}

async function ensureStaffProfile() {
  await query(
    `INSERT INTO public.staff_profiles (
      staff_id, employee_code, full_name, staff_category, designation,
      system_role_key, employment_type, primary_department,
      verified_phone, verified_email, emergency_contact,
      notification_channel, created_at, updated_at
    ) VALUES (
      $1, 'EMP-001', 'Test Staff', 'TEACHING', 'Lab Assistant',
      'staff', 'PERMANENT', 'Computer Science',
      '+91-90000-00001', 'stf-test-001@gate.local', '+91-90000-00002',
      'email', NOW(), NOW()
    )
    ON CONFLICT (staff_id) DO NOTHING`,
    [STAFF_ID]
  );
}

async function seedTasks() {
  await query(
    `INSERT INTO public.staff_tasks (
      id, task_id, title, description, priority, status, assigned_to,
      deadline, actual_started_at, actual_completed_at,
      required_evidence, verification_required, created_at, updated_at
    ) VALUES
      ($1, 'T-001', 'Security sweep A', null, 'high', 'completed', $2,
       NOW() + INTERVAL '1 day', NOW() - INTERVAL '2 hours',
       NOW() - INTERVAL '1 hour', false, true, NOW(), NOW()),
      ($3, 'T-002', 'Gate patrol', null, 'medium', 'assigned', $4,
       NOW() - INTERVAL '1 day', null, null, false, false, NOW(), NOW()),
      ($5, 'T-003', 'Report filing', null, 'low', 'overdue', $6,
       NOW() - INTERVAL '2 days', null, null, false, false, NOW(), NOW())`,
    [crypto.randomUUID(), STAFF_ID, crypto.randomUUID(), STAFF_ID, crypto.randomUUID(), STAFF_ID]
  );
}

const HAS_DB = !!process.env.DATABASE_URL;

describe("Staff profile & performance (real DB)", () => {
  if (!HAS_DB) {
    it("skipped — no DATABASE_URL set", () => {
      expect(true).toBe(true);
    });
    return;
  }

  beforeEach(async () => {
    await ensureStaffUser();
    await ensureStaffProfile();
  });

  afterEach(async () => {
    await query("DELETE FROM public.staff_tasks WHERE assigned_to = $1", [STAFF_ID]);
    await query("DELETE FROM public.staff_profiles WHERE staff_id = $1", [STAFF_ID]);
    await query("DELETE FROM users WHERE id = $1", [STAFF_ID]);
  });

  afterAll(async () => {
    await query("DELETE FROM public.staff_tasks WHERE assigned_to = $1", [STAFF_ID]);
    await query("DELETE FROM public.staff_profiles WHERE staff_id = $1", [STAFF_ID]);
    await query("DELETE FROM users WHERE id = $1", [STAFF_ID]);
  });

  it("GET returns profile + performance metrics", async () => {
    await seedTasks();

    const res = await getProfile(new NextRequest("http://localhost/api/staff/profile"));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.profile.staff_id).toBe(STAFF_ID);
    expect(json.data.profile.employee_code).toBe("EMP-001");
    expect(json.data.performance.total_tasks).toBe(3);
    expect(json.data.performance.completed_tasks).toBe(1);
    expect(json.data.performance.overdue_tasks).toBe(2);
    expect(typeof json.data.performance.on_time_rate).toBe("number");
  });

  it("PUT updates self-service fields only", async () => {
    const res = await putProfile(
      new NextRequest("http://localhost/api/staff/profile", {
        method: "PUT",
        body: JSON.stringify({ verified_email: "new@gate.local", notification_channel: "sms" }),
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);

    // Verify persisted via direct DB read
    const row = await query(
      `SELECT verified_email, notification_channel FROM public.staff_profiles WHERE staff_id = $1`,
      [STAFF_ID]
    );
    expect(row.rows[0].verified_email).toBe("new@gate.local");
    expect(row.rows[0].notification_channel).toBe("sms");
  });

  it("PUT rejects unknown fields", async () => {
    const res = await putProfile(
      new NextRequest("http://localhost/api/staff/profile", {
        method: "PUT",
        body: JSON.stringify({ performance_rating: 99 }),
      })
    );
    expect(res.status).toBe(400);
  });
});
