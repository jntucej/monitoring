// /api/students/[id]/movement-stop
// POST — stop / allow a student's in-out movement. **Hostel hierarchy only.**
//
// "stop": sets user.status = SUSPENDED. Gate check-in and any pass-based
// movement logic reject suspended users, so their in/out is blocked
// even if they hold a valid gate pass.
// "allow": restores user.status to ACTIVE.
//
// Authority levels (gated by requiredRole below) — hostel chain of command:
//   - admin / sysadmin     : any student (campus-wide)
//   - principal            : any student (campus-wide)
//   - supervisor           : any student (campus-wide)
//   - deputy_warden        : students in their managed hostel block
//   - hostel_manager       : students in their managed hostel block
//
// No reason field required. Any of the above roles may stop or re-allow
// a student's movement. No other role (hod, dean, faculty, guardian, parent,
// etc.) may stop/allow a student's movement.
//
// When a student's movement is stopped, a `student.movement_stopped`
// notification is sent to the student (and their guardian if linked).

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

interface Body {
  stop?: boolean;
  reason?: string;
}

async function implPost(req: NextRequest, { auth }: ApiChainContext<unknown, AuthContext>) {
  const segments = req.nextUrl.pathname.split("/").filter(Boolean);
  const studentId = decodeURIComponent(segments[segments.length - 2] ?? "");
  if (!studentId) return fail("VALIDATION_ERROR", "studentId missing", 400);

  const body = (await req.json().catch(() => null)) as Body | null;
  const stop = body?.stop ?? false;
  const reason = (body?.reason ?? "").trim();

  // ── Load the student; need their hostel block for scoping ──────────
  const { rows: [target] } = await query<{
    id: string; role: string; status: string;
    hostel_block: string | null;
  }>(
    `SELECT u.id, u.role, u.status, sd.hostel_block
       FROM public.users u
       LEFT JOIN public.student_details sd ON sd.user_id = u.id
      WHERE u.id = $1::uuid
      LIMIT 1`,
    [studentId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });

  if (!target || target.role !== "student") {
    return fail("NOT_FOUND", "No student found with that id", 404);
  }

  const targetBlock = target.hostel_block; // may be null (day scholar)

  // ── Hostel hierarchy scoping ───────────────────────────────────────
  const callerRole = auth.role;
  const isSuper = callerRole === "admin" || callerRole === "sysadmin";
  const isCampus = callerRole === "principal" || callerRole === "supervisor";
  const isBlock = callerRole === "deputy_warden" || callerRole === "hostel_manager";

  let allowed = false;

  if (isSuper || isCampus) {
    allowed = true;
  } else if (isBlock) {
    allowed = true;
    if (targetBlock) {
      // Block-scoped roles must match the student's block.
      const { rows: [callerRow] } = await query<{ assigned_hostel: string | null }>(
        `SELECT assigned_hostel FROM public.users WHERE id = $1::uuid LIMIT 1`,
        [auth.userId],
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [ { assigned_hostel: null } as { assigned_hostel: string | null } ] }); });
      const callerBlock = callerRow.assigned_hostel;
      if (callerBlock && callerBlock !== targetBlock) {
        allowed = false;
      }
    }
  }

  if (!allowed) {
    return fail(
      "FORBIDDEN",
      "Only the hostel hierarchy (admin, sysadmin, principal, supervisor, deputy warden, hostel manager) may stop or allow a student's movement.",
      403,
    );
  }

  const newStatus = stop ? "SUSPENDED" : "ACTIVE";
  await query(
    `UPDATE public.users SET status = $1, updated_at = now() WHERE id = $2::uuid`,
    [newStatus, studentId],
  );

  await addAudit({
    action: "STUDENT_MOVEMENT_STOP",
    userId: auth.userId,
    role: auth.role,
    details: `[Hostel] ${stop ? "Stopped" : "Allowed"} movement for student ${studentId} (${newStatus}). Actor: ${auth.role}. Reason: ${reason || "n/a"}`,
  }).catch(() => { /* audit is best-effort */ });

  // ── Notify the student (and their guardian if linked) ─────────────
  if (stop) {
    await query(
      `INSERT INTO public.notifications (id, user_id, type, title, body, created_at)
       VALUES (gen_random_uuid(), $1::uuid, 'student.movement_stopped',
               'Movement stopped',
               'Your in/out movement has been stopped by a hostel authority. Gate check-in is blocked even with a valid pass.',
               now())`,
      [studentId],
    ).catch(() => { /* notify is best-effort */ });

    // If the student has a linked guardian/parent, notify them too.
    await query(
      `INSERT INTO public.notifications (id, user_id, type, title, body, created_at)
       FROM public.linked_persons lp
       JOIN public.users g ON g.id = lp.parent_id
       WHERE lp.child_id = $1::uuid AND g.role IN ('guardian','parent')
       AND NOT EXISTS (
         SELECT 1 FROM public.notifications n
          WHERE n.user_id = g.id AND n.type = 'student.movement_stopped'
            AND n.created_at > now() - interval '1 hour'
       )`,
      [studentId],
    ).catch(() => { /* guardian notify is best-effort */ });
  }

  return ok({ studentId, stopped: stop, status: newStatus, reason: reason || null });
}

export const POST = withApiChain(implPost, {
  route: "/api/students/[id]/movement-stop",
  auth: "user",
  requiredRole: [
    "admin", "sysadmin", "principal", "supervisor",
    "deputy_warden", "hostel_manager",
  ],
});
