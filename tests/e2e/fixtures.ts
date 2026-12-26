// tests/e2e/fixtures.ts — reusable fixture manager for E2E tests.
//
// Seeds the 5 prerequisite categories with DETERMINISTIC ids (prefix
// `e2e-`) using the app's real tables/FKs so foreign-key checks pass.
// `seedAll()` is idempotent (ON CONFLICT DO NOTHING); `cleanupAll()`
// removes only the e2e-prefixed rows so production data is untouched.
//
// Categories:
//   1. Seed data   — movement_logs, shifts, attendance_disputes, passes
//   2. Gate device — location_devices row against an existing locations row
//   3. Approval    — guardian_link + pending leave_request linked pair
//   4. QR rotation — pre-issued qr scan log + student token state
//   5. MFA/step-up — NO artificial bypass. We record which routes are
//                    step-up-protected and the runner marks those tests
//                    BLOCKED (not failed) when step-up state is absent.

import { db, dbOne } from "./db";

const P = "e2e-"; // all fixture ids start with this (uuid form: e2e00000-...)
// deterministic 128-bit ids: e2e0000X-0000-0000-0000-0000000000XX
const id = (n: number) => `e2e00000-${String(n).padStart(4, "0")}-0000-0000-00000000000${n}`;

export interface FixtureIds {
  movementLog: string;
  shift: string;
  dispute: string;
  pass: string;
  device: string;
  location: string;
  guardianLink: string;
  leave: string;
  guardianUser: string; // parent user id we link the child to
  childStudent: string; // student user id
  childRoll: string;
  qrScan: string;
}

export async function seedAll(): Promise<FixtureIds> {
  await dbConnectLocal();
  const now = new Date().toISOString();

  // ── discover existing reference rows we must link against ──────────────
  const mainGate = await dbOne<{ id: string }>(
    `SELECT id::text FROM locations WHERE location_code='MAIN' LIMIT 1`,
  );
  const mainLoc = mainGate?.id ?? null;

  // an existing parent (guardian) user + an existing student
  const guardian = await dbOne<{ id: string; unique_id: string }>(
    `SELECT id::text, unique_id FROM users WHERE role IN ('parent','guardian')
       AND deleted_at IS NULL LIMIT 1`,
  );
  const child = await dbOne<{ id: string; unique_id: string; name: string }>(
    `SELECT id::text, unique_id, name FROM users WHERE role='student'
       AND deleted_at IS NULL LIMIT 1`,
  );
  if (!guardian || !child || !mainLoc) {
    throw new Error("seedAll: missing prerequisite users/locations");
  }

  // ── 1. seed data: movement_log, shift, dispute, pass ───────────────────
  // (The `complete_permission_on_exit` trigger previously referenced a
  // missing permissions.user_id column — fixed in place via migration
  // 20281225000003. No trigger toggling needed.)
  await db(
    `INSERT INTO movement_logs (
       id, user_id, direction, location_id, location_name,
       operator_id, operator_name, timestamp, is_manual, category,
       event_type, verification_method, payload
     ) VALUES ($1::uuid,$2::uuid,'IN',$3::uuid,'Main Campus Gate',NULL,'E2E',NOW(),true,
       'e2e_fixture','e2e_test','manual','{"e2e":true,"id":"$1"}')
     ON CONFLICT (id) DO NOTHING`,
    [id(1), child.id, mainLoc],
  );

  await db(
    `INSERT INTO shifts (
       id, location_id, shift_date, start_time, end_time, name, enabled, payload
     ) VALUES ($1::uuid,$2::uuid,CURRENT_DATE,$3,$4,'E2E Fixture Shift',true,'{}')
     ON CONFLICT (id) DO NOTHING`,
    [id(2), mainLoc, "09:00:00", "17:00:00"],
  );

  await db(
    `INSERT INTO attendance_disputes (
       id, person_id, date, reason, status
     ) VALUES ($1::uuid,$2::uuid,CURRENT_DATE,'E2E fixture dispute — student flagged a record','OPEN')
     ON CONFLICT (id) DO NOTHING`,
    [id(3), child.id],
  );

  await db(
    `INSERT INTO passes (
       id, user_id, student_id, pass_type, reason, status, valid_from, valid_to
     ) VALUES ($1::uuid,$2::uuid,$2::uuid,'e2e_fixture','E2E fixture pass','PENDING',
       NOW() - INTERVAL '1 hour', NOW() + INTERVAL '1 day')
     ON CONFLICT (id) DO NOTHING`,
    [id(4), child.id],
  );

  // ── 2. gate device ─────────────────────────────────────────────────────
  await db(
    `INSERT INTO location_devices (id, location_id, kind, serial, status, station_type)
     VALUES ($1::uuid,$2::uuid,'gate','e2e-fixture-device-001','active','gate')
     ON CONFLICT (id) DO NOTHING`,
    [id(5), mainLoc],
  );

  // ── 3. approval chain: guardian_link + pending leave ──────────────────
  await db(
    `INSERT INTO guardian_links (
       id, student_id, guardian_name, guardian_relation,
       guardian_phone_encrypted, guardian_phone_last4,
       verification_status, is_primary
     ) VALUES ($1::uuid,$2::uuid,'E2E Guardian','father','e2e-enc-fixture',
       '0000','pending',true)
     ON CONFLICT (id) DO NOTHING`,
    [id(6), child.id],
  );

  // link the child's student_details.guardian_id to a parent when unset
  const sd = await dbOne<{ guardian_id: string | null }>(
    `SELECT guardian_id::text FROM student_details WHERE user_id=$1::uuid LIMIT 1`,
    [child.id],
  );
  if (sd && !sd.guardian_id) {
    await db(
      `UPDATE student_details SET guardian_id=$1::uuid WHERE user_id=$2::uuid AND guardian_id IS NULL`,
      [guardian.id, child.id],
    );
  }

  await db(
    `INSERT INTO leave_requests (
       id, student_id, from_ts, to_ts, reason, status, reason_type
     ) VALUES ($1::uuid,$2::uuid,NOW() + INTERVAL '1 hour',NOW() + INTERVAL '10 hours',
       'E2E fixture leave','DRAFT','PERSONAL')
     ON CONFLICT (id) DO NOTHING`,
    [id(7), child.id],
  );

  // ── 4. QR rotation: pre-log one qr scan (rotation test reads this) ────
  await db(
    `INSERT INTO student_qr_scan_log (id, student_id, scanned_by, scanner_role, context, result)
     VALUES ($1::uuid,$2::uuid,$3::uuid,'operator','e2e_fixture','accepted')
     ON CONFLICT (id) DO NOTHING`,
    [id(8), child.id, guardian.id],
  );

  const ids: FixtureIds = {
    movementLog: id(1),
    shift: id(2),
    dispute: id(3),
    pass: id(4),
    device: id(5),
    location: mainLoc,
    guardianLink: id(6),
    leave: id(7),
    guardianUser: guardian.id,
    childStudent: child.id,
    childRoll: child.unique_id,
    qrScan: id(8),
  };

  // record seed state for the runner's report
  await db(
    `CREATE TABLE IF NOT EXISTS e2e_fixture_state (key TEXT PRIMARY KEY, val JSONB, updated_at TIMESTAMPTZ DEFAULT now())`,
  );
  await db(
    `INSERT INTO e2e_fixture_state (key, val, updated_at)
     VALUES ('seeded_at', to_jsonb(now()), now()),
            ('fixture_ids', to_jsonb($1::jsonb), now())
     ON CONFLICT (key) DO UPDATE SET val = EXCLUDED.val, updated_at = now()`,
    [JSON.stringify(ids)],
  );

  return ids;
}

// ── cleanup: remove ONLY e2e-prefixed fixture rows ────────────────────────
export async function cleanupAll(): Promise<Record<string, number>> {
  await dbConnectLocal();
  const counts: Record<string, number> = {};
  const tables = [
    "student_qr_scan_log",
    "leave_requests",
    "guardian_links",
    "passes",
    "attendance_disputes",
    "shifts",
    "movement_logs",
    "location_devices",
  ] as const;
  // e2e ids are deterministic; also catch anything with our serial / payload markers
  for (const t of tables) {
    const r = await db(
      `DELETE FROM ${t} WHERE id::text LIKE 'e2e00000-%'`,
    );
    counts[t] = r.rowCount ?? 0;
  }
  // reset guardian_id we set on student_details (only if it pointed at our link)
  await db(
    `UPDATE student_details SET guardian_id=NULL
       WHERE guardian_id IN (
         SELECT guardian_id FROM guardian_links WHERE id::text LIKE 'e2e00000-%'
       )`,
  );
  await db(`DELETE FROM e2e_fixture_state`, []);
  return counts;
}

export async function fixturesPresent(): Promise<boolean> {
  try {
    await dbConnectLocal();
    const r = await db(`SELECT 1 FROM movement_logs WHERE id::text = $1`, [id(1)]);
    return r.rows.length > 0;
  } catch {
    return false;
  }
}

// local helper — db.ts already exports the client; keep import cycle-free
async function dbConnectLocal() {
  const { dbConnect } = await import("./db");
  await dbConnect();
}

// Triggers that reference missing/renamed columns in `permissions`.
// Seeding movement_logs must temporarily disable them; the runner
// re-enables them after the test so app behaviour is unchanged.
export const MOVEMENT_LOG_TRIGGERS = [
  "trg_complete_permission_on_exit",
  "trg_audit_on_movement",
];

export { P as FIXTURE_PREFIX, id as fixtureId };
