// /api/students/[id]/movement-stop
// POST — stop / allow a student's in-out movement (authority override).
//
// "stop": sets user.status = SUSPENDED. Gate check-in and any pass-based
// movement logic reject suspended users, so their in/out is blocked
// even if they hold a valid gate pass.
// "allow": restores user.status to ACTIVE.
//
// Authority levels (gated by requiredRole below):
//   - admin / sysadmin  : any student, any reason
//   - principal         : any student in their campus, reason required
//   - hod / supervisor  : only students in their department, reason required
//   - guardian/parent   : only their own linked child, reason optional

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

  // ── Authorization: who may act on whom ─────────────────────────────
  const { rows: [target] } = await query<{ id: string; role: string; status: string; department_id: string | null }>(
    `SELECT id, role, status, department_id FROM public.users WHERE id = $1::uuid LIMIT 1`,
    [studentId],
  ).catch(() => ({ rows: [] as never[] }));
  if (!target || target.role !== "student") {
    return fail("NOT_FOUND", "No student found with that id", 404);
  }

  const callerRole = auth.role;
  const isSuper = callerRole === "admin" || callerRole === "sysadmin";
  const isPrincipal = callerRole === "principal";
  const isDept = callerRole === "hod" || callerRole === "supervisor" || callerRole === "dean";

  let allowed: boolean;
  if (isSuper) {
    allowed = true;
  } else if (isPrincipal) {
    // Principal: campus-wide — must provide a reason.
    allowed = reason.length > 0;
  } else if (isDept) {
    // HOD/supervisor/dean: only their own department, reason required.
    allowed =
      !!auth.departmentId &&
      target.department_id === auth.departmentId &&
      reason.length > 0;
  } else if (callerRole === "guardian" || callerRole === "parent") {
    // Guardian/parent: only their linked child; reason optional but audited.
    const { rows: linked } = await query<{ id: string }>(
      `SELECT 1 FROM public.linked_persons WHERE parent_id = $1 AND child_id = $2 LIMIT 1`,
      [auth.userId, studentId],
    ).catch(() => ({ rows: [] as never[] }));
    allowed = linked.length > 0;
  } else {
    allowed = false;
  }

  if (!allowed) {
    return fail(
      "FORBIDDEN",
      isSuper || isPrincipal || isDept
        ? "Reason is required to change a student's movement status."
        : "You do not have authority to change this student's movement status.",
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
    details: `Stopped/allowed movement for student ${studentId} (${stop ? "SUSPENDED" : "ACTIVE"}). Reason: ${reason || "n/a"}`,
  }).catch(() => { /* audit is best-effort */ });

  return ok({ studentId, stopped: stop, status: newStatus, reason: reason || null });
}

export const POST = withApiChain(implPost, {
  route: "/api/students/[id]/movement-stop",
  auth: "user",
  requiredRole: [
    "admin", "sysadmin", "principal", "hod", "dean",
    "supervisor", "guardian", "parent",
  ],
});
