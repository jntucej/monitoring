import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/operator/emergency-dispatch
 * An operator claims/resolves an open emergency presence request.
 * Body: { requestId, action: "claim" | "resolve" }
 */
async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const b = await req.json().catch(() => null);
  const requestId = b?.requestId;
  const action = b?.action;

  if (!requestId || !action || !["claim", "resolve"].includes(action)) {
    return ok({ ok: false, error: "requestId and action (claim|resolve) required" }, 400);
  }

  let status: string;
  let updateSql: string;

  if (action === "claim") {
    status = "assigned";
    updateSql = `
      UPDATE public.security_presence_requests
      SET assigned_guard_id = $1::uuid,
          status = 'assigned'
      WHERE id = $2::uuid
        AND assigned_guard_id IS NULL
        AND status = 'open'
      RETURNING id, assigned_guard_id, status
    `;
  } else {
    status = "resolved";
    updateSql = `
      UPDATE public.security_presence_requests
      SET assigned_guard_id = $1::uuid,
          status = 'resolved',
          resolved_at = NOW()
      WHERE id = $2::uuid
        AND assigned_guard_id = $1::uuid
      RETURNING id, assigned_guard_id, status
    `;
  }

  const { rows } = await query<{
    id: string;
    assigned_guard_id: string;
    status: string;
  }>(updateSql, [auth.userId, requestId]);

  if (!rows[0]) {
    return ok({ ok: false, error: "Request not found or already handled" }, 404);
  }

  return ok({ ok: true, data: rows[0] });
}

export const POST = withMutationGuard(handlePost, {
  requiredRole: ["operator", "supervisor", "admin", "sysadmin"],
});
