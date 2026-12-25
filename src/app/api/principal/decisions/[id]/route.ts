/**
 * GET /api/principal/decisions/[id]
 *
 * Full detail for a single decision record: the row itself (evidence,
 * impact, state transitions), the actor's name, linked delegations,
 * and the 5 most recent decisions by the same operation for context.
 */

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";

const READ_ROLES: Role[] = ["principal", "admin", "sysadmin", "vice_principal"];

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const url = new URL(req.url);
  const segments = url.pathname.split("/").filter(Boolean);
  const decisionId = segments[segments.length - 1] ?? "";
  if (!decisionId) {
    return fail("NOT_FOUND", "Decision ID required", 400);
  }

  try {
    const main = await query<Record<string, unknown>>(
      `SELECT d.id, d.decision_no, d.case_id, d.operation, d.actor_id,
              d.actor_role, d.role_context, d.authority_source,
              d.authority_ids, d.delegation_id, d.reason, d.evidence,
              d.impact, d.previous_state, d.resulting_state,
              d.timestamp, d.created_at,
              u.name AS actor_name, u.email AS actor_email,
              u2.name AS delegatee_name, u3.name AS delegator_name,
              dl.scope_entity AS delegation_scope, dl.expires_at AS delegation_expires
         FROM public.decisions d
         LEFT JOIN public.users u ON u.id = d.actor_id
         LEFT JOIN public.delegations dl ON dl.id = d.delegation_id
         LEFT JOIN public.users u2 ON u2.id = dl.delegatee_id
         LEFT JOIN public.users u3 ON u3.id = dl.delegator_id
        WHERE d.id = $1`,
      [decisionId],
    );

    const row = main.rows[0];
    if (!row) {
      return fail("NOT_FOUND", "Decision not found", 404);
    }

    // 5 most recent decisions on the same operation (context)
    const sameOp = await query<Record<string, unknown>>(
      `SELECT id, decision_no, operation, actor_role, resulting_state, reason, timestamp
         FROM public.decisions
        WHERE operation = $1 AND id != $2
        ORDER BY timestamp DESC
        LIMIT 5`,
      [row.operation ?? "", decisionId],
    );

    // 5 most recent decisions by the same actor
    const sameActor = await query<Record<string, unknown>>(
      `SELECT id, decision_no, operation, resulting_state, reason, timestamp
         FROM public.decisions
        WHERE actor_id = $1 AND id != $2
        ORDER BY timestamp DESC
        LIMIT 5`,
      [row.actor_id ?? "", decisionId],
    );

    // Evidence + impact may be JSONB
    let evidence = row.evidence;
    let impact = row.impact;
    try {
      if (typeof evidence === "string") evidence = JSON.parse(evidence);
      if (typeof impact === "string") impact = JSON.parse(impact);
    } catch { /* leave as-is */ }

    return ok({
      decision: {
        ...row,
        evidence,
        impact,
      },
      sameOperation: sameOp.rows,
      sameActor: sameActor.rows,
    });
  } catch (e) {
    return fail("INTERNAL", e instanceof Error ? e.message : "Failed to load decision", 500);
  }
}

export const GET = withAuthorization(implGet, { requiredRole: READ_ROLES });
