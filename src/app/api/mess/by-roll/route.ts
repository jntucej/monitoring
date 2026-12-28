import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/mess/by-roll?roll=xxx — look up student profile by unique_id (roll number).
 *
 * Returns name, roll (unique_id), and current meal_type from their active mess token
 * (for the current mess_day). This is used by the manual roll entry flow in the
 * mess scanner.
 */
async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const roll = req.nextUrl.searchParams.get("roll")?.trim();
  if (!roll) return fail("VALIDATION_ERROR", "roll parameter required", 400);

  try {
    // Find user by unique_id
    const { rows } = await query(
      `SELECT u.id, u.name, u.unique_id, u.role
       FROM public.users u
       WHERE u.unique_id = $1 AND u.role = 'student' AND u.deleted_at IS NULL`,
      [roll],
    );

    if (rows.length === 0) return fail("STUDENT_NOT_FOUND", "Student not found", 404);

    const user = rows[0];

    // Find their active mess token (for current mess_day)
    const { rows: tokenRows } = await query(
      `SELECT t.primary_item AS meal_type, t.expires_at, d.meal_date
       FROM public.mess_tokens t
       JOIN public.mess_days d ON d.id = t.mess_day_id
       WHERE t.user_id::text = $1
       ORDER BY t.expires_at DESC
       LIMIT 1`,
      [user.id],
    );

    const meal_type = tokenRows.length > 0 ? tokenRows[0].meal_type : null;

    return ok({
      data: {
        name: user.name,
        roll: user.unique_id,
        photo_url: "",  // placeholder; scanner has its own photo handling
        meal_type,
      },
    });
  } catch (err) {
    return fail("VALIDATION_ERROR", "invalid roll", 400);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["operator", "caretaker", "hostel_manager", "admin", "sysadmin"],
});
