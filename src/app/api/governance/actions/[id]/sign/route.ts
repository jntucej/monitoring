import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { TIER } from "@/server/policy/roles";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

/**
 * POST /api/governance/actions/[id]/sign
 *
 * Records one maker/checker sign on a PENDING governance_actions row.
 *
 * Body:
 *   { role: "maker" | "checker" }
 *
 * State machine:
 *   PENDING + maker   -> PENDING (signed_approvers = 1)
 *   PENDING + checker  -> APPROVED (signed_approvers = 2, status flips)
 *   APPROVED + ...    -> 409 (no more signs accepted)
 *
 * The two-person invariant (maker_id <> checker_id, both non-NULL on
 * APPROVED) is enforced by the DB CHECK constraint in
 * 20271230000001_closed_loop_governance_actions.sql — the API layer
 * additionally rejects a second sign from the same user id.
 *
 * The id is the last path segment (e.g. /api/governance/actions/<uuid>/sign).
 */

const Body = z.object({
  role: z.enum(["maker", "checker"]),
});

async function handleSign(req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> {
  const auth = ctx.auth;
  const id = req.nextUrl.pathname.split("/").filter(Boolean).slice(-2, -1)[0];
  if (!id) return fail("BAD_REQUEST", "missing action id in path");

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return fail("VALIDATION", "Invalid body", 400, { issues: parsed.error.issues });
  }
  const { role: signRole } = parsed.data;

  // 1. Load the action row.
  const action = await query(
    `SELECT ga.id, ga.action_key, ga.status, ga.steward_id, ga.owner_role,
            ga.required_approvers, ga.signed_approvers, ga.maker_id, ga.checker_id,
            gm.eligible_roles, gm.channel
       FROM public.governance_actions ga
       JOIN public.governance_matrix gm ON gm.id = ga.policy_version_id
      WHERE ga.id = $1`,
    [id]
  );
  if (action.rows.length === 0) {
    return fail("NOT_FOUND", `No governance_action with id ${id}`, 404);
  }
  const a = action.rows[0] as {
    id: string;
    action_key: string;
    status: string;
    steward_id: string;
    owner_role: string;
    required_approvers: number;
    signed_approvers: number;
    maker_id: string | null;
    checker_id: string | null;
    eligible_roles: string[];
    channel: string;
  };

  // 2. Only PENDING actions accept signs.
  if (a.status !== "PENDING") {
    return fail("NOT_PENDING", `Action ${a.id} is ${a.status}; no more signs accepted`, 409);
  }

  // 3. The signer's role must be in the matrix's eligible_roles.
  if (!a.eligible_roles.includes(auth.role)) {
    return fail(
      "ROLE_NOT_ELIGIBLE",
      `Signer role '${auth.role}' is not in the eligible_roles for ${a.action_key} (${a.eligible_roles.join(", ")})`,
      403
    );
  }

  // 4. Two-person invariant: the checker must be a different user than the
  //    maker. The DB CHECK constraint enforces this on APPROVED; the API
  //    layer also rejects it early so the caller gets a clean 409.
  if (signRole === "checker" && a.maker_id === auth.userId) {
    return fail("SAME_USER", "The checker must be a different user than the maker", 409);
  }
  if (signRole === "maker" && a.maker_id !== null) {
    return fail("MAKER_ALREADY_SET", `Maker is already ${a.maker_id}`, 409);
  }
  if (signRole === "checker" && a.checker_id !== null) {
    return fail("CHECKER_ALREADY_SET", `Checker is already ${a.checker_id}`, 409);
  }

  // 5. Record the sign.
  const newSigned = a.signed_approvers + 1;
  const newStatus = newSigned >= a.required_approvers ? "APPROVED" : "PENDING";

  if (signRole === "maker") {
    await query(
      `UPDATE public.governance_actions
          SET maker_id = $2, signed_approvers = $3, status = $4,
              updated_at = NOW()
        WHERE id = $1`,
      [id, auth.userId, newSigned, newStatus]
    );
  } else {
    await query(
      `UPDATE public.governance_actions
          SET checker_id = $2, signed_approvers = $3, status = $4,
              updated_at = NOW()
        WHERE id = $1`,
      [id, auth.userId, newSigned, newStatus]
    );
  }

  // 6. Append the history row.
  await query(
    `INSERT INTO public.governance_action_history
       (governance_action_id, from_status, to_status, actor_id, actor_role, reason)
     VALUES ($1, 'PENDING', $2, $3, $4, $5)`,
    [id, newStatus, auth.userId, auth.role, `${signRole} sign`]
  );

  return ok({
    id,
    status: newStatus,
    signed_approvers: newSigned,
    required_approvers: a.required_approvers,
    [signRole === "maker" ? "maker_id" : "checker_id"]: auth.userId,
  });
}

export const POST = withMutationGuard(handleSign, { requiredRole: TIER.APPROVER });
