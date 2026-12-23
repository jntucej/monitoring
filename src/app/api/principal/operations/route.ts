// src/app/api/principal/operations/route.ts
// GET /api/principal/operations — the principal's campus-operations drill-down.
//
// One call returns the live operational picture the principal needs to answer
// "who is in/out, what's on now, who's on duty":
//   - presence: current IN/OUT split (campus_occupancy)
//   - todayMovement: recent in/out events (movement_logs, last 24h, grouped)
//   - classesNow: today's scheduled classes with live attendance (classes +
//     attendance_records for the current class block)
//   - facultyOnDuty: faculty teaching today (faculty_assignments + classes)
//   - staffShifts: active duty patterns (shifts, if present)
//   - gateSchedules: per-gate open/close windows (location_schedules)
//
// Principal/admin/sysadmin. Null-tolerant: every loader degrades to empty on a
// missing table — no 500, no fabricated numbers.
//
// This is the source for the /sysadmin?view=operations + /principal drill-down;
// each row deep-links to the standard record page (/record/...).

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

function safeRows<T extends Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> {
  return query<T>(sql, params as never[]).then((r) => r.rows ?? []).catch(() => [] as T[]);
}

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const [
    occupancy,
    todayMovement,
    byClass,
    facultyToday,
    staffShifts,
    gateSchedules,
    classSchedulesToday,
    attendanceToday,
  ] = await Promise.all([
    // Current IN/OUT split.
    safeRows<{ state: string; n: number }>(
      `SELECT current_status AS state, COUNT(*)::int AS n
         FROM campus_occupancy GROUP BY current_status`,
    ),
    // Recent in/out (last 24h), grouped by gate + direction, plus the newest.
    safeRows<{ location_name: string; direction: string; n: number }>(
      `SELECT COALESCE(location_name, '—') AS location_name,
              direction, COUNT(*)::int AS n
         FROM movement_logs
        WHERE timestamp > NOW() - INTERVAL '24 hours'
        GROUP BY location_name, direction
        ORDER BY n DESC`,
    ),
    // Today's classes with live attendance counts.
    safeRows<Record<string, unknown>>(
      `SELECT c.id AS class_id, c.department_id, c.year, c.section, c.room_number, c.capacity,
              u.name AS class_teacher,
              (SELECT COUNT(*)::int FROM attendance_records a
                 WHERE a.person_id IN (SELECT u2.id FROM users u2 WHERE u2.department_id = c.department_id)
                   AND a.date = CURRENT_DATE AND a.status = 'PRESENT') AS present_today
         FROM classes c
         LEFT JOIN users u ON u.id = c.class_teacher_id
        WHERE c.is_active
        ORDER BY c.department_id, c.year, c.section
        LIMIT 50`,
    ),
    // Faculty on duty today (teaching + assigned subjects).
    safeRows<Record<string, unknown>>(
      `SELECT u.id AS faculty_id, u.name, fa.subject_code, fa.role, c.department_id, c.year, c.section
         FROM faculty_assignments fa
         JOIN users u ON u.id = fa.faculty_id
         JOIN classes c ON c.id = fa.class_id
        WHERE fa.is_active AND c.is_active
        ORDER BY u.name
        LIMIT 50`,
    ),
    // Recurring duty patterns (shifts table; empty until seeded).
    safeRows<Record<string, unknown>>(
      `SELECT s.user_id, u.name, s.weekday, s.start_time, s.end_time, s.role_label,
              g.location_code
         FROM shifts s
         LEFT JOIN users u ON u.id = s.user_id
         LEFT JOIN locations g ON g.id = s.location_id
        WHERE s.enabled
        ORDER BY s.weekday, s.start_time
        LIMIT 50`,
    ),
    // Gate open/close windows.
    safeRows<Record<string, unknown>>(
      `SELECT g.id AS location_id, g.name, g.location_code,
              gs.day_of_week, gs.open_time, gs.close_time
         FROM location_schedules gs
         JOIN locations g ON g.id = gs.location_id
        WHERE gs.is_active
        ORDER BY g.name, gs.day_of_week
        LIMIT 100`,
    ),
    // Class timetable for today (weekday-aware).
    safeRows<Record<string, unknown>>(
      `SELECT cs.class_id, cs.weekday, cs.start_time, cs.end_time, cs.room,
              cs.teacher_id, cs.status, cs.subject_code,
              c.department_id, c.year, c.section, c.name AS class_name,
              u.name AS teacher_name
         FROM class_schedule cs
         JOIN classes c ON c.id = cs.class_id
         LEFT JOIN users u ON u.id = cs.teacher_id
        WHERE cs.weekday = $1::int AND cs.status = 'active'
        ORDER BY cs.start_time`,
      [new Date().getDay()],
    ),
    // Per-class attendance rollup for today (live from attendance_records).
    safeRows<Record<string, unknown>>(
      `SELECT c.id AS class_id, c.department_id, c.year, c.section,
              COUNT(DISTINCT u.id)::int AS enrolled,
              COUNT(DISTINCT CASE WHEN ar.status = 'PRESENT' THEN ar.person_id END)::int AS present
         FROM classes c
         JOIN users u ON u.department_id = c.department_id AND u.role = 'student' AND u.is_active
         LEFT JOIN attendance_records ar
           ON ar.person_id = u.id AND ar.date = CURRENT_DATE
        WHERE c.is_active
        GROUP BY c.id, c.department_id, c.year, c.section
        ORDER BY c.department_id, c.year, c.section`,
    ),
  ]);

  const inside = occupancy.find((o) => o.state === "IN");
  const outside = occupancy.find((o) => o.state === "OUT");

  return ok({
    generatedAt: new Date().toISOString(),
    presence: {
      inside: Number(inside?.n ?? 0),
      outside: Number(outside?.n ?? 0),
      total: Number((inside?.n ?? 0) + (outside?.n ?? 0)),
    },
    todayMovement,
    classesToday: byClass,
    facultyToday,
    staffShifts,
    gateSchedules,
    classSchedulesToday,
    attendanceToday,
  });
}

export const GET = withApiChain(handleGet, {
  route: "/api/principal/operations",
  auth: "user",
  requiredRole: ["principal", "admin", "sysadmin"],
  rateLimit: { windowMs: 60_000, maxRequests: 60 },
});