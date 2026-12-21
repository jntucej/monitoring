// /api/caretaker/mess/presence
//
// GET  — list residents in the caretaker's block with their present/absent
//        status for the active meal day.
// POST — mark a resident present (insert mess_meal_served) or absent
//        (remove the served row) for the active meal day.
//
// Caretaker-scoped: only the caretaker's assigned block.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import {
  resolveHostelScope,
  resolveStudentHostelByUserId,
  scopeAllowsStudent,
  scopeToStudentGender,
} from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  // Block + gender scoping: admin/sysadmin may pass any block_id; caretaker
  // and hostel_manager are confined to their assigned block and, when the
  // scope is gender-specific, to matching-gender residents.
  const scope = await resolveHostelScope(auth);
  if (!scope.isPrivileged && !scope.allowed) {
    return fail("NO_BLOCK_ASSIGNED", "No hostel block assigned to this account", 403);
  }

  const requestedBlock = req.nextUrl.searchParams.get("block_id");
  if (!scope.isPrivileged && requestedBlock && scope.block
      && requestedBlock.trim().toUpperCase() !== scope.block.trim().toUpperCase()) {
    return fail("FORBIDDEN_BLOCK", "You can only view your assigned hostel block", 403);
  }

  const blockId = requestedBlock ?? (scope.isPrivileged ? null : scope.block);
  if (!blockId) return fail("MISSING_BLOCK", "block_id is required", 400);

  const studentGender = scope.isPrivileged ? null : scopeToStudentGender(scope.gender);

  // Active meal day
  const { rows: dayRows } = await query<{
    id: string; meal_date: string; meal_type: string;
  }>(
    `SELECT id, meal_date::text, meal_type
       FROM public.mess_days WHERE is_active = true
       ORDER BY window_opens_at DESC LIMIT 1`,
    [],
  );
  const day = dayRows[0];
  if (!day) return fail("NO_ACTIVE_DAY", "No active mess day", 404);

  // Residents in this block (student block lives on student_details);
  // gender-specific scopes fail closed on unknown student gender.
  const { rows: residents } = await query<{
    id: string; name: string; unique_id: string;
  }>(
    `SELECT u.id, u.name, u.unique_id
       FROM public.users u
       JOIN public.student_details sd ON sd.user_id = u.id
      WHERE sd.hostel_block = $1
        AND u.status = 'ACTIVE'
        ${studentGender ? `AND sd.gender = $2` : ""}
      ORDER BY u.name`,
    studentGender ? [blockId, studentGender] : [blockId],
  );

  // Who has been served for this meal day
  const { rows: served } = await query<{ user_id: string }>(
    `SELECT user_id FROM public.mess_meal_served WHERE mess_day_id = $1::uuid`,
    [day.id],
  );
  const servedSet = new Set(served.map((r) => r.user_id));

  const list = residents.map((r) => ({
    id: r.id,
    name: r.name,
    rollNo: r.unique_id,
    present: servedSet.has(r.id),
  }));

  return ok({
    blockId,
    meal: { id: day.id, date: day.meal_date, type: day.meal_type },
    residents: list,
    total: list.length,
    present: list.filter((r) => r.present).length,
    absent: list.filter((r) => !r.present).length,
  });
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;

  const body = await req.json().catch(() => ({}));
  const studentId = String(body?.student_id ?? "").trim();
  const present = Boolean(body?.present);

  if (!studentId) return fail("INVALID_INPUT", "student_id is required", 400);

  // Block + gender ownership: a scoped caretaker/hostel_manager may only
  // mark present/absent for residents of their own block and gender.
  // Fail-closed when the student's block or gender is unknown.
  const scope = await resolveHostelScope(auth);
  if (!scope.isPrivileged) {
    const info = await resolveStudentHostelByUserId(studentId);
    if (!scopeAllowsStudent(scope, info)) {
      return fail("FORBIDDEN_HOSTEL_SCOPE", "Student not in your hostel block/gender scope", 403);
    }
  }

  // Active meal day
  const { rows: dayRows } = await query<{ id: string }>(
    `SELECT id FROM public.mess_days WHERE is_active = true ORDER BY window_opens_at DESC LIMIT 1`,
    [],
  );
  const dayId = dayRows[0]?.id;
  if (!dayId) return fail("NO_ACTIVE_DAY", "No active mess day", 404);

  if (present) {
    await query(
      `INSERT INTO public.mess_meal_served (mess_day_id, user_id, served_at, method, served_by)
       VALUES ($1::uuid, $2::uuid, NOW(), 'caretaker', $3::uuid)
       ON CONFLICT (mess_day_id, user_id) DO NOTHING`,
      [dayId, studentId, auth.userId],
    );
  } else {
    await query(
      `DELETE FROM public.mess_meal_served WHERE mess_day_id = $1::uuid AND user_id = $2::uuid`,
      [dayId, studentId],
    );
  }

  return ok({ student_id: studentId, present, updated: true });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["caretaker", "hostel_manager", "admin", "sysadmin"],
});
export const POST = withAuthorization(handlePost, {
  requiredRole: ["caretaker", "hostel_manager", "admin", "sysadmin"],
});
