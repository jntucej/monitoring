// /api/principal/class-attendance?classId=<uuid>&date=<YYYY-MM-DD>
// GET — per-class, per-day attendance rollup + roster detail.
//
// Returns:
//   - rollup: enrolled, present, absent, late, excused, attendance_pct
//   - roster: every student in the class with their status today
//   - classMeta: class name, teacher, room, year/section
//
// principal/admin/sysadmin/hod. Null-tolerant: if attendance_daily has no
// row for (classId, date), it computes the rollup live from
// attendance_records + student_details.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function safeRows<T extends Record<string, unknown>>(
  sql: string,
  params?: unknown[],
): Promise<T[]> {
  return query<T>(sql, params as never[]).then((r) => r.rows ?? []).catch(() => [] as T[]);
}

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const sp = new URLSearchParams(req.nextUrl.searchParams);
  const classId = sp.get("classId");
  if (!classId) return fail("VALIDATION_ERROR", "classId is required.", 400);

  const date = sp.get("date") ?? new Date().toISOString().slice(0, 10);

  const [classMeta, rollupRow, rosterRows] = await Promise.all([
    safeRows<Record<string, unknown>>(
      `SELECT c.id, c.department_id, c.year, c.section, c.name, c.room_number, c.capacity,
              c.start_time, c.end_time, c.status AS class_status,
              u.name AS teacher_name,
              d.code AS dept_code, d.name AS dept_name
         FROM classes c
         LEFT JOIN users u ON u.id = c.class_teacher_id
         LEFT JOIN departments d ON d.code = c.department_id
        WHERE c.id = $1::uuid`,
      [classId],
    ),
    safeRows<Record<string, unknown>>(
      `SELECT enrolled, present, absent, late, excused
         FROM attendance_daily
        WHERE class_id = $1::uuid AND date = $2::date
        LIMIT 1`,
      [classId, date],
    ),
    safeRows<Record<string, unknown>>(
      `SELECT u.id AS student_id, u.name AS student_name, sd.roll, sd.student_type,
              ar.status, ar.time_in, ar.time_out
         FROM users u
         JOIN student_details sd ON sd.user_id = u.id
         LEFT JOIN attendance_records ar
           ON ar.person_id = u.id AND ar.date = $2::date
        WHERE u.department_id = (SELECT department_id FROM classes WHERE id = $1::uuid)
          AND u.role = 'student' AND u.is_active
        ORDER BY u.name`,
      [classId, date],
    ),
  ]);

  const meta = classMeta[0] ?? null;

  // If attendance_daily has no row, compute the rollup from the live roster.
  let rollup: Record<string, unknown>;
  if (rollupRow.length > 0) {
    const r = rollupRow[0];
    const enrolled = Number(r.enrolled ?? 0);
    rollup = {
      enrolled,
      present: Number(r.present ?? 0),
      absent: Number(r.absent ?? 0),
      late: Number(r.late ?? 0),
      excused: Number(r.excused ?? 0),
      pct: enrolled > 0 ? Math.round((Number(r.present ?? 0) / enrolled) * 100) : null,
    };
  } else {
    const present = rosterRows.filter((r) => r.status === "PRESENT").length;
    const absent = rosterRows.filter((r) => r.status === "ABSENT").length;
    const enrolled = rosterRows.length;
    rollup = {
      enrolled,
      present,
      absent,
      late: 0,
      excused: 0,
      pct: enrolled > 0 ? Math.round((present / enrolled) * 100) : null,
    };
  }

  return ok({
    classMeta: meta,
    rollup,
    roster: rosterRows,
    date,
  });
}

export const GET = withApiChain(handleGet, {
  route: "/api/principal/class-attendance",
  auth: "user",
  requiredRole: ["principal", "admin", "sysadmin", "hod"],
  rateLimit: { windowMs: 60_000, maxRequests: 60 },
});
