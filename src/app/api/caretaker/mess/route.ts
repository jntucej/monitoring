import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import { resolveHostelScope, scopeToStudentGender } from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/caretaker/mess?block_id=&session_id=
 * Block + gender scoped lens: admin/sysadmin see any block; caretaker and
 * hostel_manager are confined to their assigned block and, when the scope is
 * gender-specific, to matching-gender residents (fail-closed on unknown
 * gender).
 */
async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const requestedBlock = req.nextUrl.searchParams.get("block_id");
  const sessionIdParam = req.nextUrl.searchParams.get("session_id");

  const scope = await resolveHostelScope(auth);
  if (!scope.isPrivileged && !scope.allowed) {
    return fail("NO_BLOCK_ASSIGNED", "No hostel block assigned to this account", 403);
  }
  if (!scope.isPrivileged && requestedBlock && scope.block
      && requestedBlock.trim().toUpperCase() !== scope.block.trim().toUpperCase()) {
    return fail("FORBIDDEN_BLOCK", "You can only view your assigned hostel block", 403);
  }

  const blockId = requestedBlock ?? (scope.isPrivileged ? null : scope.block);
  if (!blockId) {
    return fail("MISSING_BLOCK", "block_id is required", 400);
  }

  // Fail-closed gender filter for gender-specific scopes.
  const studentGender = scope.isPrivileged ? null : scopeToStudentGender(scope.gender);

  const { rows: sessionRows } = await query<{
    id: string;
    meal_date: string;
    meal_type: string;
    window_opens_at: string;
    window_closes_at: string;
  }>(
    sessionIdParam
      ? `SELECT id, meal_date::text, meal_type, window_opens_at, window_closes_at
           FROM public.mess_days WHERE id = $1::uuid LIMIT 1`
      : `SELECT id, meal_date::text, meal_type, window_opens_at, window_closes_at
           FROM public.mess_days WHERE is_active = true ORDER BY window_opens_at DESC LIMIT 1`,
    sessionIdParam ? [sessionIdParam] : [],
  );
  const session = sessionRows[0];
  if (!session) return fail("NO_SESSION", "No active meal session", 404);

  const { rows: residents } = await query<{
    id: string;
    roll_no: string;
    name: string;
    hostel_block: string;
    last_scan: string | null;
  }>(
    `SELECT u.id, u.unique_id AS roll_no, u.name, sd.hostel_block,
            MAX(mse.scanned_at) FILTER (WHERE mse.session_id = $1::uuid AND mse.outcome = 'ok') AS last_scan
       FROM public.users u
       JOIN public.student_details sd ON sd.user_id = u.id
       LEFT JOIN public.mess_scan_events mse ON mse.student_id = u.id
      WHERE sd.hostel_block = $2
        AND u.role = 'student'
        AND u.deleted_at IS NULL
        ${studentGender ? `AND sd.gender = $3` : ""}
      GROUP BY u.id, sd.hostel_block
      ORDER BY last_scan NULLS FIRST, u.unique_id ASC`,
    studentGender ? [session.id, blockId, studentGender] : [session.id, blockId],
  );

  const { rows: feed } = await query(
    `SELECT mse.id, mse.scanned_at, mse.outcome, mse.reason_text,
            u.unique_id AS roll_no, u.name AS student_name
       FROM public.mess_scan_events mse
       JOIN public.users u ON u.id = mse.student_id
       JOIN public.student_details sd ON sd.user_id = u.id
      WHERE mse.session_id = $1::uuid
        AND sd.hostel_block = $2
        ${studentGender ? `AND sd.gender = $3` : ""}
      ORDER BY mse.scanned_at DESC
      LIMIT 30`,
    studentGender ? [session.id, blockId, studentGender] : [session.id, blockId],
  );

  const scannedCount = residents.filter((r) => r.last_scan !== null).length;

  return ok({
    block_id: blockId,
    session,
    expected: residents.length,
    scanned: scannedCount,
    not_scanned: residents.length - scannedCount,
    residents,
    feed,
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["caretaker", "hostel_manager", "admin", "sysadmin"],
});
