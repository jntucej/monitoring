// tests/unit/staff-operations-circulars.test.ts
//
// Phase 6 — E2E verification tests against real DB.
//
// Covers:
//   GET /api/staff/circulars — list active announcements with ack status
//   POST /api/staff/circulars/[id]/acknowledge — acknowledge a circular
//
// Uses real postgres pool via @/lib/postgres `query()`. Auth mocked via
// @/lib/authContext. No mocks on data — every assertion reads/writes real DB.
//
// DB-gated: these are real-DB E2E tests, so they only run when DATABASE_URL is
// set (the repo convention — see institutional-audit-hardening.test.ts). Without
// a DB they are skipped rather than failing with ECONNREFUSED, so `npm test`
// stays green in environments without a database. CI provides DATABASE_URL and
// exercises them fully.

import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from "vitest";
import { query } from "@/lib/postgres";
import { NextRequest } from "next/server";
import { GET as getCirculars } from "@/app/api/staff/circulars/route";
import { POST as postAcknowledge } from "@/app/api/staff/circulars/[announcementId]/acknowledge/route";

const STAFF_ID = "00000000-0000-0000-0000-000000000002";

vi.mock("@/lib/authContext", () => ({
  requireAuthenticatedUser: async () => ({
    userId: "00000000-0000-0000-0000-000000000002",
    role: "staff",
    isActive: true,
  }),
  requirePermission: vi.fn().mockResolvedValue(undefined),
  validateResourceOperation: vi.fn().mockResolvedValue(undefined),
  getGateStudentInfo: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/lib/auth-token", () => ({
  verifyAccessToken: vi.fn().mockResolvedValue({ sub: "00000000-0000-0000-0000-000000000002" }),
}));

async function ensureStaffUser() {
  await query(
    `INSERT INTO users (id, unique_id, handle, email, name, role, status, password_hash, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', $7, NOW())
     ON CONFLICT (id) DO UPDATE SET
       role = 'staff',
       status = 'ACTIVE'`,
    [STAFF_ID, "STF-TEST-002", "stf-test-002", "stf-test-002@gate.local", "Test Staff 2", "staff", null]
  );
}

async function seedAnnouncements() {
  await query(
    `INSERT INTO public.announcements (id, title, message, priority, audience, scheduled_at, expires_at, is_published, created_by, created_at, updated_at)
     VALUES
      ('A-001', 'Fire drill Monday', 'Fire drill at 10am Monday.', 'high', 'all', NULL, NOW() + INTERVAL '30 days', TRUE, 'system', NOW(), NOW()),
      ('A-002', 'Holiday notice', 'Campus closed Dec 25.', 'medium', 'staff', NULL, NOW() - INTERVAL '1 day', TRUE, 'system', NOW(), NOW()),
      ('A-003', 'Draft internal', 'Not yet published.', 'low', 'staff', NULL, NOW() + INTERVAL '30 days', FALSE, 'system', NOW(), NOW())`,
    []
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
      $1, 'EMP-002', 'Test Staff 2', 'TEACHING', 'Lab Assistant',
      'staff', 'PERMANENT', 'Computer Science',
      '+91-90000-00002', 'stf-test-002@gate.local', '+91-90000-00003',
      'email', NOW(), NOW()
    )
    ON CONFLICT (staff_id) DO NOTHING`,
    [STAFF_ID]
  );
}

const HAS_DB = !!process.env.DATABASE_URL;

describe("Staff circulars & announcements (real DB)", () => {
  if (!HAS_DB) {
    it("skipped — no DATABASE_URL set", () => {
      expect(true).toBe(true);
    });
    return;
  }

  beforeEach(async () => {
    await ensureStaffUser();
    await ensureStaffProfile();
    await seedAnnouncements();
  });

  afterEach(async () => {
    await query("DELETE FROM public.announcement_acknowledgements WHERE staff_id = $1", [STAFF_ID]);
    await query("DELETE FROM public.announcement_acknowledgements WHERE announcement_id IN ('A-001','A-002','A-003')");
    await query("DELETE FROM public.announcements WHERE id IN ('A-001','A-002','A-003')");
    await query("DELETE FROM public.staff_profiles WHERE staff_id = $1", [STAFF_ID]);
    await query("DELETE FROM users WHERE id = $1", [STAFF_ID]);
  });

  afterAll(async () => {
    await query("DELETE FROM public.announcement_acknowledgements WHERE staff_id = $1", [STAFF_ID]);
    await query("DELETE FROM public.announcement_acknowledgements WHERE announcement_id IN ('A-001','A-002','A-003')");
    await query("DELETE FROM public.announcements WHERE id IN ('A-001','A-002','A-003')");
    await query("DELETE FROM public.staff_profiles WHERE staff_id = $1", [STAFF_ID]);
    await query("DELETE FROM users WHERE id = $1", [STAFF_ID]);
  });

  it("GET returns active announcements with ack status", async () => {
    const res = await getCirculars(new NextRequest("http://localhost/api/staff/circulars"));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);

    const byId = Object.fromEntries(json.data.announcements.map((a) => [a.id, a]));
    expect(byId["A-001"]).toBeDefined();
    expect(byId["A-001"].acknowledged).toBe(false);
    expect(byId["A-001"].priority).toBe("high");
    // A-002 expired -> excluded; A-003 draft -> excluded
    expect(byId["A-002"]).toBeUndefined();
    expect(byId["A-003"]).toBeUndefined();
  });

  it("POST acknowledge marks a circular acknowledged", async () => {
    const res = await postAcknowledge(
      new NextRequest("http://localhost/api/staff/circulars/A-001/acknowledge", {
        method: "POST",
        body: JSON.stringify({ acknowledgement_note: "Noted" }),
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.acknowledged).toBe(true);

    // Verify persisted
    const ack = await query(
      `SELECT acknowledged_at, acknowledgement_note FROM public.announcement_acknowledgements
       WHERE announcement_id = 'A-001' AND staff_id = $1`,
      [STAFF_ID]
    );
    expect(ack.rows.length).toBe(1);
    expect(ack.rows[0].acknowledgement_note).toBe("Noted");

    // GET now shows acknowledged=true
    const res2 = await getCirculars(new NextRequest("http://localhost/api/staff/circulars"));
    const json2 = await res2.json();
    const byId = Object.fromEntries(json2.data.announcements.map((a) => [a.id, a]));
    expect(byId["A-001"].acknowledged).toBe(true);
  });

  it("POST acknowledge is idempotent (no overwrite)", async () => {
    await postAcknowledge(
      new NextRequest("http://localhost/api/staff/circulars/A-001/acknowledge", {
        method: "POST",
        body: JSON.stringify({ acknowledgement_note: "First" }),
      })
    );
    const res2 = await postAcknowledge(
      new NextRequest("http://localhost/api/staff/circulars/A-001/acknowledge", {
        method: "POST",
        body: JSON.stringify({ acknowledgement_note: "Second" }),
      })
    );
    const json2 = await res2.json();

    expect(res2.status).toBe(200);
    expect(json2.data.acknowledged).toBe(false); // already acknowledged

    const acks = await query(
      `SELECT acknowledgement_note FROM public.announcement_acknowledgements
       WHERE announcement_id = 'A-001' AND staff_id = $1`,
      [STAFF_ID]
    );
    expect(acks.rows.length).toBe(1);
    expect(acks.rows[0].acknowledgement_note).toBe("First");
  });
});
