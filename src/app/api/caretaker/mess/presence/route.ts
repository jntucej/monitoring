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
import type { AuthContext } from "@/lib/authContext";

async function getMyBlock(auth: AuthContext): Promise<string | null> {
  const { rows } = await query<{ hostel_block: string | null; assigned_hostel: string | null }>(
    `SELECT hostel_block, assigned_hostel FROM public.users WHERE id = $1::uuid LIMIT 1`,
    [auth.userId],
  );
  return rows[0]?.hostel_block ?? rows[0]?.assigned_hostel ?? null;
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const myBlock = await getMyBlock(auth);
  if (auth.role === "caretaker" && !myBlock) {
    return fail("NO_BLOCK_ASSIGNED", "Caretaker has no assigned hostel block", 403);
  }

  const blockId = req.nextUrl.searchParams.get("block_id") ?? myBlock;
  if (!blockId) return fail("MISSING_BLOCK", "block_id is required", 400);

  if (auth.role === "caretaker" && blockId !== myBlock) {
    return fail("FORBIDDEN_BLOCK", "Caretaker can only view their own hostel block", 403);
  }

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

  // Residents in this block
  const { rows: residents } = await query<{
    id: string; name: string; unique_id: string;
  }>(
    `SELECT u.id, u.name, u.unique_id
       FROM public.users u
       JOIN public.student_details sd ON sd.user_id = u.id
      WHERE sd.hostel_block = $1 AND u.status = 'ACTIVE'
      ORDER BY u.name`,
    [blockId],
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

  const myBlock = await getMyBlock(auth);
  if (auth.role === "caretaker" && !myBlock) {
    return fail("NO_BLOCK_ASSIGNED", "Caretaker has no assigned hostel block", 403);
  }

  const body = await req.json().catch(() => ({}));
  const studentId = String(body?.student_id ?? "").trim();
  const present = Boolean(body?.present);

  if (!studentId) return fail("INVALID_INPUT", "student_id is required", 400);

  // Verify student belongs to caretaker's block
  const { rows: stuRows } = await query<{ hostel_block: string | null }>(
    `SELECT sd.hostel_block FROM public.student_details sd WHERE sd.user_id = $1::uuid LIMIT 1`,
    [studentId],
  );
  const stuBlock = stuRows[0]?.hostel_block;
  if (auth.role === "caretaker" && stuBlock !== myBlock) {
    return fail("FORBIDDEN_BLOCK", "Student not in your block", 403);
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
