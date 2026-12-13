import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withAuthorization } from "@/middleware/authorization";
import { TIER } from "@/server/policy/roles";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

/**
 * /api/governance/actions — the closed-loop governance execution API.
 *
 * The governance_matrix (migration 55) defines *which* actions need quorum;
 * this API is the *execution record* that closes the loop between the
 * matrix and the domain mutation:
 *
 *   GET   — list governance_actions rows (every authenticated role).
 *   POST  — open a PENDING action for a step_up_quorum matrix row
 *           (Steward tier: admin / oie / principal / sysadmin).
 *
 * The two-person maker/checker sign happens on
 * /api/governance/actions/[id]/sign; EXECUTED only flips after the domain
 * mutation lands inside a withOutboxTransaction and an outbox_ref is
 * recorded (see the /sign route's EXECUTE path).
 */

// ── GET ─────────────────────────────────────────────────────────────────────
async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> {
  const status = req.nextUrl.searchParams.get("status");
  const actionKey = req.nextUrl.searchParams.get("action_key");

  const where: string[] = [];
  const params: unknown[] = [];
  if (status) {
    params.push(status);
    where.push(`ga.status = $${params.length}`);
  }
  if (actionKey) {
    params.push(actionKey);
    where.push(`ga.action_key = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const { rows } = await query(
    `SELECT ga.id, ga.action_key, ga.status, ga.steward_id, ga.owner_role,
            ga.required_approvers, ga.signed_approvers, ga.maker_id, ga.checker_id,
            ga.reason, ga.opened_at, ga.closed_at,
            gm.channel, gm.required_approvers_count AS matrix_quorum
       FROM public.governance_actions ga
       JOIN public.governance_matrix gm ON gm.id = ga.policy_version_id
       ${whereSql}
      ORDER BY ga.opened_at DESC
      LIMIT 200`,
    params
  );

  return ok({
    items: rows,
    total: rows.length,
    meta: {
      status: status ?? "all",
      action_key: actionKey ?? "all",
      request_id: crypto.randomUUID(),
    },
  });
}

// ── POST ────────────────────────────────────────────────────────────────────
const Body = z.object({
  action_key: z.string().min(2).max(64),
  owner_role: z.string().min(1).max(32),
  reason: z.string().min(1).max(500),
  context_bundle: z.record(z.string(), z.unknown()).optional(),
});

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> {
  const auth = ctx.auth;
  // Steward tier: the four roles that may draft a high-risk action.
  const stewardRoles = ["admin", "oie", "principal", "sysadmin"];
  if (!stewardRoles.includes(auth.role)) {
    return fail("FORBIDDEN", `Opening a governance action requires one of: ${stewardRoles.join(", ")}`, 403);
  }

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return fail("VALIDATION", "Invalid body", 400, { issues: parsed.error.issues });
  }
  const { action_key, owner_role, reason, context_bundle } = parsed.data;

  // 1. Resolve the ACTIVE governance_matrix row for this action_key.
  const matrix = await query(
    `SELECT id, channel, required_approvers_count, eligible_roles
       FROM public.governance_matrix
      WHERE action_key = $1 AND status = 'ACTIVE'
      ORDER BY effective_from DESC
      LIMIT 1`,
    [action_key]
  );
  if (matrix.rows.length === 0) {
    return fail("MATRIX_ROW_NOT_FOUND", `No ACTIVE governance_matrix row for action_key=${action_key}`, 404);
  }
  const m = matrix.rows[0] as {
    id: string;
    channel: string;
    required_approvers_count: number;
    eligible_roles: string[];
  };

  // 2. Only step_up_quorum actions need a governance_actions record.
  if (m.channel !== "step_up_quorum") {
    return fail(
      "NO_QUORUM_NEEDED",
      `action_key=${action_key} is ${m.channel}; it executes inline, not via governance_actions`,
      409
    );
  }

  // 3. The caller's role must be in the matrix's eligible_roles.
  if (!m.eligible_roles.includes(auth.role)) {
    return fail(
      "ROLE_NOT_ELIGIBLE",
      `Caller role '${auth.role}' is not in the eligible_roles for ${action_key} (${m.eligible_roles.join(", ")})`,
      403
    );
  }

  // 4. Insert the PENDING governance_actions row.
  const insert = await query(
    `INSERT INTO public.governance_actions
       (action_key, policy_version_id, steward_id, owner_role,
        required_approvers, reason, context_bundle)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, status`,
    [
      action_key,
      m.id,
      auth.userId,
      owner_role,
      m.required_approvers_count,
      reason,
      JSON.stringify(context_bundle ?? {}),
    ]
  );
  const newId = (insert.rows[0] as { id: string }).id;

  // 5. Append the first history row (NULL -> PENDING).
  await query(
    `INSERT INTO public.governance_action_history
       (governance_action_id, from_status, to_status, actor_id, actor_role, reason)
     VALUES ($1, NULL, 'PENDING', $2, $3, $4)`,
    [newId, auth.userId, auth.role, reason]
  );

  return ok({
    id: newId,
    status: "PENDING",
    action_key,
    steward_id: auth.userId,
  }, 201);
}

export const GET = withAuthorization(handleGet, { requiredRole: TIER.APP });
export const POST = withMutationGuard(handlePost, { requiredRole: TIER.APPROVER });
