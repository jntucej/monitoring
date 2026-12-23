/**
 * GET /api/principal/delegations/[id]
 *
 * Full detail for one delegation record: the delegation_logs row,
 * the delegator/legatee identities, and related audit events.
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
  const delegationId = segments[segments.length - 1] ?? "";
  if (!delegationId) {
    return fail("NOT_FOUND", "Delegation ID required", 400);
  }

  try {
    const row = await query<Record<string, unknown>>(
      `SELECT l.id, l.delegator_role, l.delegatee_role, l.scope,
              l.reason AS note, l.created_at, l.expires_at,
              u.name AS delegator_name, u2.name AS delegatee_name,
              (l.expires_at IS NULL OR l.expires_at > NOW()) AS is_active
         FROM public.delegation_logs l
         LEFT JOIN public.users u ON u.id = l.created_by
         LEFT JOIN public.users u2 ON u2.role = l.delegatee_role
        WHERE l.id = $1`,
      [delegationId],
    );
    const main = row.rows[0];
    if (!main) {
      return fail("NOT_FOUND", "Delegation not found", 404);
    }

    // Audit trail for this delegation
    const audit = await query<Record<string, unknown>>(
      `SELECT id, action, user_name, user_role, details, timestamp
         FROM public.audit_logs
        WHERE details->>'delegationId' = $1 OR details @> $1::jsonb
        ORDER BY timestamp DESC
        LIMIT 20`,
      [JSON.stringify({ delegationId })],
    );

    // Other delegations by the same delegator (context)
    const related = await query<Record<string, unknown>>(
      `SELECT l.id, l.delegatee_role, l.scope, l.created_at, l.expires_at,
              (l.expires_at IS NULL OR l.expires_at > NOW()) AS is_active
         FROM public.delegation_logs l
        WHERE l.created_by = (
          SELECT created_by FROM public.delegation_logs WHERE id = $1
        )
          AND l.id != $1
        ORDER BY l.created_at DESC
        LIMIT 5`,
      [delegationId],
    );

    return ok({
      delegation: { ...main, is_active: Boolean(main.is_active) },
      auditTrail: audit.rows,
      relatedDelegations: related.rows,
    });
  } catch (e) {
    return fail("INTERNAL", e instanceof Error ? e.message : "Failed to load delegation", 500);
  }
}

export const GET = withAuthorization(implGet, { requiredRole: READ_ROLES });
