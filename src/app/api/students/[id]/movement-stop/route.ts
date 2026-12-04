// /api/students/[id]/movement-stop
// POST — stop / allow a student's in-out movement. **Hostel hierarchy only.**
//
// "stop": sets user.status = SUSPENDED. Gate check-in and any pass-based
// movement logic reject suspended users, so their in/out is blocked
// even if they hold a valid gate pass.
// "allow": restores user.status to ACTIVE.
//
// Authority levels (gated by requiredRole below) — hostel chain of command:
//   - admin / sysadmin     : any student (campus-wide), reason optional
//   - principal            : any student (campus-wide), reason required
//   - supervisor           : any student (campus-wide), reason required
//   - deputy_warden        : students in their managed hostel block, reason required
//   - hostel_manager       : students in their managed hostel block, reason required
//
// No other role (hod, dean, faculty, guardian, parent, etc.) may stop/allow
// a student's movement.

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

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
  ).catch(() => ({ rows: [] as never[] }));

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
  let reasonRequired = false;

  if (isSuper) {
    allowed = true;
    reasonRequired = false;
  } else if (isCampus) {
    allowed = true;
    reasonRequired = true;
  } else if (isBlock) {
    allowed = true;
    reasonRequired = true;
    if (targetBlock) {
      // Block-scoped roles must match the student's block.
      const { rows: [callerRow] } = await query<{ assigned_hostel: string | null }>(
        `SELECT assigned_hostel FROM public.users WHERE id = $1::uuid LIMIT 1`,
        [auth.userId],
      ).catch(() => ({ rows: [ { assigned_hostel: null } as { assigned_hostel: string | null } ] }));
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

  if (reasonRequired && reason.length === 0) {
    return fail("VALIDATION_ERROR", "A reason is required to change a student's movement status.", 400);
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
    details: `[Hostel] Stopped/allowed movement for student ${studentId} (${stop ? "SUSPENDED" : "ACTIVE"}). Reason: ${reason || "n/a"}`,
  }).catch(() => { /* audit is best-effort */ });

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
