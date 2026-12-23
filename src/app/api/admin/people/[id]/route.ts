// src/app/api/admin/people/[id]/route.ts
// GET /api/admin/people/:id — the universal person-profile BFF.
//
// One call returns the FULL record for ANY campus person (student, staff,
// worker, faculty, security/supervisor, guardian, …):
//   identity + contact + status + flags
//   current campus state (IN/OUT from campus_occupancy)
//   recent in/out movement (movement_logs)
//   role-specific details:
//     - student  -> student_details (roll, year, section, hostel, attendance)
//     - faculty  -> employee_details + classes they teach
//     - worker   -> employee_details + worker attendance
//     - security -> supervised_locations + recent gate scans they performed
//
// Admin/sysadmin only (they are the ones navigating the roster / branch /
// hierarchy views). Null-tolerant: every loader degrades to empty when a
// table or row is missing — never a 500, never fabricated data.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { getRoleTier } from "@/lib/alert-hierarchy";

function getParam(req: NextRequest, name: string): string {
  const segments = req.nextUrl.pathname.split("/").filter(Boolean);
  return segments[segments.indexOf(name) + 1] ?? "";
}

async function safeRows<T extends Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> {
  try {
    const { rows } = await query<T>(sql, params as never[]);
    return rows ?? [];
  } catch {
    return [];
  }
}

export const GET = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> => {
  const { auth } = ctx;
  // The universal profile is read-only and serves the Data Owner + custodians.
  if (!["admin", "sysadmin", "principal"].includes(auth.role)) {
    return fail("FORBIDDEN", "Requires admin/sysadmin/principal.", 403);
  }
  const id = getParam(req, "id");
  if (!id) return fail("VALIDATION_ERROR", "id is required.", 400);

  // ── identity (users) ──────────────────────────────────────────────────────
  const user = (await safeRows<{
    id: string; unique_id: string; name: string; role: string; email: string;
    phone: string | null; department_id: string | null; status: string;
    flag_status: string | null; created_at: string; last_login_at: string | null;
  }>(
    `SELECT id, unique_id, name, role, email, phone, department_id, status,
            flag_status, created_at, last_login_at
       FROM users WHERE id = $1::uuid`,
    [id],
  ))[0];

  if (!user) return fail("NOT_FOUND", "No such person.", 404);

  // ── current campus state ──────────────────────────────────────────────────
  const occupancy = (await safeRows<{
    current_status: string; last_location_name: string | null; last_updated: string;
  }>(
    `SELECT o.current_status, g.name AS last_location_name, o.last_updated
       FROM campus_occupancy o
       LEFT JOIN locations g ON g.id = o.last_location_id
      WHERE o.user_id = $1::uuid`,
    [id],
  ))[0] ?? null;

  // ── recent in/out movement ────────────────────────────────────────────────
  const movement = await safeRows<{
    direction: string; reason: string | null; location_name: string; timestamp: string; is_manual: boolean;
  }>(
    `SELECT direction, reason, location_name, timestamp, is_manual
       FROM movement_logs
      WHERE user_id = $1::uuid
      ORDER BY timestamp DESC
      LIMIT 25`,
    [id],
  );

  // ── role-specific detail loaders (null-tolerant) ─────────────────────────
  const role = user.role;
  let studentDetails: Record<string, unknown> | null = null;
  let employeeDetails: Record<string, unknown> | null = null;
  let taughtClasses: Array<Record<string, unknown>> = [];
  let attendanceStats: Record<string, unknown> | null = null;

  if (role === "student") {
    studentDetails = (await safeRows<Record<string, unknown>>(
      `SELECT * FROM student_details WHERE user_id = $1::uuid LIMIT 1`,
      [id],
    ))[0] ?? null;
    attendanceStats = (await safeRows<Record<string, unknown>>(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status = 'PRESENT')::int AS present,
              COUNT(*) FILTER (WHERE status = 'ABSENT')::int AS absent,
              ROUND(100.0 * COUNT(*) FILTER (WHERE status='PRESENT') / GREATEST(COUNT(*),1))::int AS pct
         FROM attendance_records WHERE user_id = $1::uuid`,
      [id],
    ))[0] ?? null;
  }

  if (["faculty", "hod", "staff", "worker"].includes(role)) {
    employeeDetails = (await safeRows<Record<string, unknown>>(
      `SELECT * FROM employee_details WHERE user_id = $1::uuid LIMIT 1`,
      [id],
    ))[0] ?? null;
    if (role === "faculty" || role === "hod") {
      taughtClasses = await safeRows<Record<string, unknown>>(
        `SELECT c.id AS class_id, c.label, c.section
           FROM classes c
          WHERE c.class_teacher_id = $1::uuid
          LIMIT 10`,
        [id],
      );
    }
  }

  // ── security/supervisor: gates they operate ──────────────────────────────
  let operatedGates: Array<Record<string, unknown>> = [];
  if (["supervisor", "operator", "worker"].includes(role)) {
    const sup = (await safeRows<{ supervised_locations: string[] }>(
      `SELECT COALESCE(supervised_locations, ARRAY[]::uuid[]) AS supervised_locations FROM users WHERE id = $1::uuid`,
      [id],
    ))[0];
    if (sup?.supervised_locations?.length) {
      operatedGates = await safeRows<Record<string, unknown>>(
        `SELECT g.id, g.location_code, g.name FROM locations g WHERE g.id = ANY($1::uuid[]) LIMIT 12`,
        [sup.supervised_locations],
      );
    }
  }

  // ── duty / shift roster (all roles that hold a gate or duty) ─────────────
  const shifts = await safeRows<Record<string, unknown>>(
    `SELECT s.id, s.weekday, s.start_time, s.end_time, s.role_label, s.notes,
            s.enabled, g.location_code, g.name AS location_name
       FROM shifts s
       LEFT JOIN locations g ON g.id = s.location_id
      WHERE s.user_id = $1::uuid AND s.enabled
      ORDER BY s.weekday, s.start_time`,
    [id],
  );
  const nextShifts = await safeRows<Record<string, unknown>>(
    `SELECT si.shift_date, si.starts_at, si.ends_at, si.status,
            g.location_code, g.name AS location_name
       FROM shift_instances si
       LEFT JOIN locations g ON g.id = si.location_id
      WHERE si.user_id = $1::uuid AND si.starts_at > NOW()
      ORDER BY si.starts_at ASC
      LIMIT 10`,
    [id],
  );

  return ok({
    person: {
      id: user.id,
      uniqueId: user.unique_id,
      name: user.name,
      role,
      email: user.email,
      phone: user.phone,
      departmentId: user.department_id,
      status: user.status,
      flagStatus: user.flag_status,
      createdAt: user.created_at,
      lastLoginAt: user.last_login_at,
    },
    presence: occupancy ? {
      state: occupancy.current_status,
      lastGate: occupancy.last_location_name,
      since: occupancy.last_updated,
    } : null,
    movement,
    student: studentDetails,
    employee: employeeDetails,
    taughtClasses,
    attendance: attendanceStats,
    operatedGates,
    shifts,
    nextShifts,
  });
}, {
  route: "/api/admin/people",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "principal"],
  rateLimit: { windowMs: 60_000, maxRequests: 60 },
});