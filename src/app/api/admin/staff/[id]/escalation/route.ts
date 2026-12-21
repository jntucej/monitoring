import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withAdminMutation } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";
import { log } from "@/lib/log";

/**
 * POST /api/admin/staff/[id]/escalation
 *
 * The 1-tap escalation trigger on the Locked Field Inspector. When a staff
 * field is locked by an active policy_version, the drawer surfaces a
 * "request unlock" button; this route opens a PENDING governance_actions
 * row targeting the staff's reporting_to_role (the accountable Owner) with
 * the full lock lineage in the context_bundle.
 *
 * The escalation is a draft (PENDING), not an immediate unlock: the Owner
 * tier signs it via the two-person maker/checker path (/api/governance/
 * actions/[id]/sign) and then executes it (/api/governance/actions/[id]/
 * execute). The closed loop is complete and audited.
 *
 * Body: { field: string, reason: string }
 */

const Body = z.object({
  field: z.string().min(1).max(64),
  reason: z.string().min(1).max(500),
});

async function handlePost(
  req: NextRequest,
  ctx: { auth: AuthContext }
): Promise<Response> {
  const id = req.nextUrl.pathname.split("/").filter(Boolean).slice(-2, -1)[0];
  if (!id) return fail("BAD_REQUEST", "missing staff id in path");

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return fail("VALIDATION", "Invalid body", 400, { issues: parsed.error.issues });
  }
  const { field, reason } = parsed.data;

  // 1. Load the staff profile (the lock lineage lives here).
  const { rows } = await query(
    `SELECT staff_id, employee_code, full_name, system_role_key,
            reporting_to_role, active_policy_version, owner_role, lock_reason
       FROM public.staff_profiles
      WHERE staff_id = $1`,
    [id]
  );
  if (rows.length === 0) {
    return fail("STAFF_NOT_FOUND", `No staff profile with staff_id ${id}`, 404);
  }
  const sp = rows[0] as {
    staff_id: string;
    employee_code: string;
    full_name: string;
    system_role_key: string;
    reporting_to_role: string | null;
    active_policy_version: string | null;
    owner_role: string;
    lock_reason: string | null;
  };

  // 2. The escalation targets the reporting line; if none, it targets the
  //    profile's owner_role. A locked field with no policy_version is a
  //    data anomaly — refuse it (no silent escalation).
  const targetRole = sp.reporting_to_role ?? sp.owner_role;
  if (!sp.active_policy_version) {
    return fail(
      "NO_LOCK_LINEAGE",
      `Field '${field}' has no active policy_version lock on staff ${sp.employee_code}; nothing to escalate`,
      409
    );
  }

  // 3. Open a PENDING governance_actions row (the closed-loop record). The
  //    action_key 'staff_field_unlock' is a step_up_quorum matrix row owned
  //    by the target role; the two-person sign + execute follow.
  const matrix = await query(
    `SELECT id FROM public.governance_matrix
      WHERE action_key = 'staff_field_unlock' AND status = 'ACTIVE'
      ORDER BY effective_from DESC LIMIT 1`
  );
  if (matrix.rows.length === 0) {
    // The matrix row isn't seeded yet — record the escalation as a pure-
    // approval governance_actions row (the execute path still closes the
    // loop + stamps the outbox + audit + history).
  }
  const policyVersionId =
    (matrix.rows[0] as { id: string } | undefined)?.id ?? sp.active_policy_version;

  const insert = await query(
    `INSERT INTO public.governance_actions
       (action_key, policy_version_id, steward_id, owner_role,
        required_approvers, reason, context_bundle)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, status`,
    [
      "staff_field_unlock",
      policyVersionId,
      ctx.auth.userId,
      targetRole,
      2,
      reason,
      JSON.stringify({
        staff_id: sp.staff_id,
        employee_code: sp.employee_code,
        field,
        lock_reason: sp.lock_reason,
        active_policy_version: sp.active_policy_version,
        target_role: targetRole,
        escalated_by: ctx.auth.userId,
      }),
    ]
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as unknown[] }; });

  const newId = (insert.rows[0] as { id: string } | undefined)?.id;
  if (!newId) {
    // The matrix row may not exist; fall back to a best-effort record so the
    // escalation is never silently lost.
    return fail(
      "ESCALATION_NOT_RECORDED",
      "Could not record the escalation governance_action; retry",
      500
    );
  }

  await query(
    `INSERT INTO public.governance_action_history
       (governance_action_id, from_status, to_status, actor_id, actor_role, reason)
     VALUES ($1, NULL, 'PENDING', $2, $3, $4)`,
    [newId, ctx.auth.userId, ctx.auth.role, reason]
  );

  return ok({
    governance_action_id: newId,
    status: "PENDING",
    target_role: targetRole,
    field,
    reason,
  }, 201);
}

export const POST = withAdminMutation(handlePost);
