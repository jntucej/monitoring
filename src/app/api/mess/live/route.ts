import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import { resolveHostelScope, scopeToStudentGender } from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";
import { categorizeHostelBlock, ALL_BLOCKS } from "@/lib/mess/block-categorization";

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const sessionIdParam = req.nextUrl.searchParams.get("session_id");
  const blockParam = req.nextUrl.searchParams.get("block");

  const { rows: sessionRows } = await query<{
    id: string;
    meal_date: string;
    meal_type: string;
    window_opens_at: string;
    window_closes_at: string;
    is_active: boolean;
  }>(
    sessionIdParam
      ? `SELECT id, meal_date::text, meal_type, window_opens_at, window_closes_at, is_active
           FROM public.mess_days WHERE id = $1::uuid LIMIT 1`
      : `SELECT id, meal_date::text, meal_type, window_opens_at, window_closes_at, is_active
           FROM public.mess_days
          WHERE is_active = true
          ORDER BY window_opens_at DESC LIMIT 1`,
    sessionIdParam ? [sessionIdParam] : [],
  );
  const session = sessionRows[0];
  if (!session) return fail("NO_SESSION", "No meal session found", 404);

  // Caretaker is strictly block-scoped; a shared scan link (?block=) can also
  // pre-scope the counters to one hostel-block category.
  // The caller's block comes from users.assigned_hostel (users has no
  // hostel_block column) via the shared resolver; gender-specific scopes
  // restrict the resident counts to matching-gender students (fail-closed).
  let rawBlock: string | null = null;
  let studentGender: "male" | "female" | null = null;
  if (auth.role === "caretaker") {
    const scope = await resolveHostelScope(auth);
    if (!scope.allowed) {
      return fail("NO_BLOCK_ASSIGNED", "Caretaker has no assigned hostel block", 403);
    }
    rawBlock = scope.block;
    if (!scope.isPrivileged && !rawBlock) {
      return fail("NO_BLOCK_ASSIGNED", "Caretaker has no assigned hostel block", 403);
    }
    if (!scope.isPrivileged) studentGender = scopeToStudentGender(scope.gender);
  } else if (blockParam) {
    const categorized = categorizeHostelBlock(blockParam);
    if ((ALL_BLOCKS as string[]).includes(categorized) && categorized !== "UNASSIGNED") {
      rawBlock = categorized;
    }
  }
  const caretakerBlock = rawBlock;

  const { rows: counters } = await query(
    `SELECT c.id, c.name, c.block_id,
            COALESCE(sc.served, 0) AS served,
            sc.capacity
       FROM public.mess_counters c
       LEFT JOIN public.mess_session_counters sc
         ON sc.counter_id = c.id AND sc.session_id = $1::uuid
      WHERE c.active = true
        AND ($2::text IS NULL OR c.block_id IS NULL OR c.block_id = $2)
      ORDER BY c.name ASC`,
    [session.id, caretakerBlock],
  );

  const { rows: specials } = await query(
    `SELECT s.*, c.name AS counter_name
       FROM public.mess_special_schedules s
       JOIN public.mess_counters c ON c.id = s.counter_id
      WHERE s.session_id = $1::uuid
      ORDER BY s.created_at DESC`,
    [session.id],
  );

  const { rows: anomalies } = await query(
    `SELECT e.id, e.student_id, u.unique_id AS roll_no, u.name AS student_name,
            sd.hostel_block, e.counter_id, e.outcome, e.reason_text, e.scanned_at
       FROM public.mess_scan_events e
       JOIN public.users u ON u.id = e.student_id
       LEFT JOIN public.student_details sd ON sd.user_id = u.id
      WHERE e.session_id = $1::uuid
        AND e.outcome <> 'ok'
        AND ($2::text IS NULL OR sd.hostel_block = $2)
        ${studentGender ? `AND sd.gender = $3` : ""}
      ORDER BY e.scanned_at DESC
      LIMIT 30`,
    studentGender ? [session.id, caretakerBlock, studentGender] : [session.id, caretakerBlock],
  );

  const { rows: expectedRows } = await query<{ cnt: string }>(
    caretakerBlock
      ? `SELECT COUNT(*)::text AS cnt
           FROM public.users u
           JOIN public.student_details sd ON sd.user_id = u.id
          WHERE u.role = 'student' AND u.deleted_at IS NULL
            AND sd.hostel_block = $1
            ${studentGender ? `AND sd.gender = $2` : ""}`
      : `SELECT COUNT(*)::text AS cnt FROM public.mess_eligibility WHERE mess_day_id = $1::uuid AND eligible = true`,
    caretakerBlock
      ? (studentGender ? [caretakerBlock, studentGender] : [caretakerBlock])
      : [session.id],
  );

  const { rows: servedRows } = await query<{ cnt: string }>(
    caretakerBlock
      ? `SELECT COUNT(DISTINCT e.student_id)::text AS cnt
           FROM public.mess_scan_events e
           JOIN public.users u ON u.id = e.student_id
           LEFT JOIN public.student_details sd ON sd.user_id = u.id
          WHERE e.session_id = $1::uuid AND e.outcome = 'ok'
            AND sd.hostel_block = $2
            ${studentGender ? `AND sd.gender = $3` : ""}`
      : `SELECT COUNT(DISTINCT student_id)::text AS cnt
           FROM public.mess_scan_events
          WHERE session_id = $1::uuid AND outcome = 'ok'`,
    caretakerBlock
      ? (studentGender ? [session.id, caretakerBlock, studentGender] : [session.id, caretakerBlock])
      : [session.id],
  );

  return ok({
    session,
    block_scope: caretakerBlock,
    total_expected: parseInt(expectedRows[0]?.cnt ?? "0", 10),
    total_served: parseInt(servedRows[0]?.cnt ?? "0", 10),
    counters,
    specials,
    anomalies,
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["mess_incharge", "hostel_manager", "caretaker", "admin", "sysadmin"],
});
