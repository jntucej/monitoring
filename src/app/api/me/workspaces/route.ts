import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import {
  resolve,
  type AssignmentRow,
} from "@/lib/identity/workspace-resolver";

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  try {
    const { rows } = await query<AssignmentRow>(
      `SELECT role, scope_type, scope_id, status, valid_from, valid_until
         FROM public.user_assignments
        WHERE user_id = $1`,
      [auth.userId],
    );

    // Preferred workspace from preferences table (if present).
    let preferred: string | null = null;
    try {
      const pref = await query<{ preferred_workspace_id: string | null }>(
        `SELECT preferred_workspace_id FROM public.workspace_preferences WHERE user_id = $1 LIMIT 1`,
        [auth.userId],
      );
      preferred = pref.rows[0]?.preferred_workspace_id ?? null;
    } catch {
      preferred = null;
    }

    const resolution = resolve(rows, preferred);
    return ok({
      state: resolution.state,
      workspaces: resolution.workspaces,
      active: resolution.active,
      defaultWorkspaceId: resolution.defaultWorkspaceId,
    });
  } catch (e) {
    return fail("INTERNAL", e instanceof Error ? e.message : "Failed to resolve workspaces", 500);
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/me/workspaces",
  auth: "user",
  rateLimit: { keyPrefix: "me_workspaces", maxRequests: 60 },
});
