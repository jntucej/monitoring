import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/roles";
import {
  isDutyEligible,
  findScheduleConflicts,
  loadPostOccupancy,
} from "@/server/services/shifts/workforce";
import { publishNotification } from "@/lib/notifications/bus";
import { log } from "@/lib/log";

const ROLES: Role[] = ["supervisor", "principal", "admin", "sysadmin"];

/**
 * GET /api/supervisor/team/assignments
 * Active + recent post assignments (the "who is on which post" board).
 *
 * POST /api/supervisor/team/assignments
 * { operator_id, post_id, shift_id?, status? }
 * Assigns an eligible operator to a post. Conflict-checked, role-validated,
 * audit-logged, and the operator is notified. Assignment ≠ duty start:
 * a future assignment does not open a duty session.
 */
async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const { rows } = await query(
    `SELECT spa.id::text, spa.post_id::text, spa.operator_id::text,
            spa.shift_id::text, spa.status, spa.checked_in_at::text,
            spa.checked_out_at::text,
            u.name AS operator_name, u.role AS operator_role,
            sp.code AS post_code, sp.name AS post_name,
            sh.shift_date::text, sh.starts_at::text AS shift_starts, sh.ends_at::text AS shift_ends
       FROM public.shift_post_assignments spa
       JOIN public.users u ON u.id = spa.operator_id
       LEFT JOIN public.security_posts sp ON sp.id = spa.post_id
       LEFT JOIN public.security_shifts sh ON sh.id = spa.shift_id
      WHERE spa.checked_out_at IS NULL OR spa.checked_out_at > NOW() - INTERVAL '1 day'
      ORDER BY spa.checked_in_at DESC NULLS LAST
      LIMIT 200`
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); });
  const { stats } = await loadPostOccupancy();
  return ok({ assignments: rows, occupancy: { stats } });
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const b = await req.json().catch(() => null);
  const operatorId = String(b?.operator_id ?? "").trim();
  const postId = String(b?.post_id ?? "").trim();
  const shiftId = b?.shift_id ? String(b.shift_id).trim() : null;
  const status = b?.status === "checked_in" ? "checked_in" : "assigned";
  if (!operatorId || !postId)
    return ok({ ok: false, error: "operator_id and post_id are required" }, 400);

  // Backend decides eligibility — not the dropdown.
  const elig = await isDutyEligible(operatorId);
  if (!elig.eligible)
    return ok({ ok: false, error: "operator is not eligible for duty" }, 403);

  // Schedule conflict check (only for a dated shift window; a bare
  // assignment without a shift has no window to collide with).
  if (shiftId) {
    const sh = await query<{ starts_at: string; ends_at: string }>(
      `SELECT starts_at::text, ends_at::text FROM public.security_shifts WHERE id = $1::uuid`,
      [shiftId]
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); });
    const win = sh.rows[0];
    if (win) {
      const conflicts = await findScheduleConflicts(operatorId, win.starts_at, win.ends_at);
      if (conflicts.length > 0)
        return ok({ ok: false, error: "schedule_conflict", conflicts }, 409);
    }
  }

  const ins = await query<{ id: string }>(
    `INSERT INTO public.shift_post_assignments (shift_id, post_id, operator_id, status, checked_in_at, handover_from)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, CASE WHEN $4 = 'checked_in' THEN NOW() ELSE NULL END, NULL)
     RETURNING id`,
    [shiftId, postId, operatorId, status]
  );
  const id = ins.rows[0]?.id;

  await query(
    `INSERT INTO public.audit_logs (action, user_id, user_name, user_role, details, timestamp)
     VALUES ('POST_ASSIGNMENT', $1::uuid, $2, $3, $4::jsonb, NOW())`,
    [
      auth.userId,
      auth.email ?? "supervisor",
      auth.role,
      JSON.stringify({ assignment_id: id, operator_id: operatorId, post_id: postId, shift_id: shiftId, status }),
    ]
  ).catch(() => null);

  await publishNotification({
    eventType: "security.shift.assigned",
    actorId: auth.userId,
    actorRole: auth.role,
    scope: `user:${operatorId}`,
    title: "Shift post assigned",
    message: "You have been assigned to a security post.",
    payload: { assignment_id: id, post_id: postId, shift_id: shiftId },
    priority: "normal",
    channels: ["in_app"],
  }).catch(() => {});

  return ok({ ok: true, id }, 201);
}

export const GET = withAuthorization(handleGet, { requiredRole: ROLES });
export const POST = withMutationGuard(handlePost, { requiredRole: ROLES });
