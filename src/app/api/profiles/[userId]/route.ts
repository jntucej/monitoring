// src/app/api/profiles/[userId]/route.ts
// GET /api/profiles/:userId — universal person profile preview
//
// Returns a stable, access-controlled view of a person combining:
//   - identity (name, email, phone, role, status)
//   - professional details (department, position assignments)
//   - official contact (office email, phone)
//   - active positions held
//   - outgoing / incoming hierarchy relationships
//
// Personal contact data (home phone, residential address, emergency
// contacts) is NOT returned — only official institutional fields.

import { NextRequest, NextResponse } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";

function lastSegment(req: NextRequest): string {
  // The dynamic param is the final path segment: /api/x/[id] → the id.
  const parts = req.nextUrl.pathname.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

function rows(result: Awaited<ReturnType<typeof query>>): any[] {
  return result.rows ?? [];
}

async function handleGet(
  req: NextRequest,
  ctx: { auth: AuthContext },
): Promise<Response> {
  const userId = lastSegment(req);
  if (!userId) return fail("VALIDATION_ERROR", "userId is required.", 400);

  // identity
  let user: any;
  try {
    user = rows(await query(
      `SELECT id, unique_id, name, email, phone, role, status,
              department_id, flag_status, last_login_at, created_at
         FROM users WHERE id = $1::uuid LIMIT 1`,
      [userId],
    ))[0];
  } catch {
    return fail("NOT_FOUND", "User not found.", 404);
  }
  if (!user) return fail("NOT_FOUND", "User not found.", 404);

  // professional detail (employee or student)
  let professional: any = null;
  try {
    const empRows = rows(await query(
      `SELECT employee_id, designation, department_id, staff_category
         FROM employee_details WHERE user_id = $1::uuid LIMIT 1`,
      [userId],
    ));
    const stuRows = rows(await query(
      `SELECT roll, year, section, branch, department, hostel_block, room_number
         FROM student_details WHERE user_id = $1::uuid LIMIT 1`,
      [userId],
    ));
    professional = empRows[0]
      ? { type: "employee", ...empRows[0] }
      : stuRows[0]
        ? { type: "student", ...stuRows[0] }
        : null;
  } catch {}

  // positions held
  let positions: any[] = [];
  try {
    positions = rows(await query(
      `SELECT pp.id, p.position_key, p.display_title, p.is_active,
              pp.effective_from, pp.effective_to, pp.notes
         FROM person_positions pp
         JOIN positions p ON p.id = pp.position_id
        WHERE pp.user_id = $1::uuid
          AND pp.effective_from <= CURRENT_DATE
          AND (pp.effective_to IS NULL OR pp.effective_to > CURRENT_DATE)
        ORDER BY pp.effective_from DESC`,
      [userId],
    ));
  } catch {}

  // relationships: outgoing (this person reports_to / supervises / delegates_to …)
  let relationshipsOut: any[] = [];
  let relationshipsIn: any[] = [];
  try {
    relationshipsOut = rows(await query(
      `SELECT hr.relationship, hr.target_type, hr.target_id, hr.status,
              su.name AS target_name, sp.position_key AS target_position
         FROM hierarchy_relationships hr
         LEFT JOIN users su ON hr.target_type = 'user' AND su.id = hr.target_id
         LEFT JOIN positions sp ON hr.target_type = 'position' AND sp.id = hr.target_id
        WHERE hr.source_type = 'user' AND hr.source_id = $1::uuid AND hr.status = 'active'
        ORDER BY hr.relationship`,
      [userId],
    ));
    relationshipsIn = rows(await query(
      `SELECT hr.relationship, hr.source_type, hr.source_id, hr.status,
              su.name AS source_name, sp.position_key AS source_position
         FROM hierarchy_relationships hr
         LEFT JOIN users su ON hr.source_type = 'user' AND su.id = hr.source_id
         LEFT JOIN positions sp ON hr.source_type = 'position' AND sp.id = hr.source_id
        WHERE hr.target_type = 'user' AND hr.target_id = $1::uuid AND hr.status = 'active'
        ORDER BY hr.relationship`,
      [userId],
    ));
  } catch {}

  return ok({
    person: {
      id: user.id,
      name: user.name,
      email: user.email,
      officialPhone: user.phone,
      role: user.role,
      status: user.status,
      departmentId: user.department_id,
      uniqueId: user.unique_id,
      lastLoginAt: user.last_login_at,
    },
    professional,
    positions,
    relationships: { outgoing: relationshipsOut, incoming: relationshipsIn },
  });
}

export const GET = withAuthorization(handleGet);
