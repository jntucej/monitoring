import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import { resolve } from "@/lib/identity/workspace-resolver";
import { loadAssignments as loadAssignmentRows } from "@/lib/identity/assignment-loader";

async function loadAssignments(auth: AuthContext) {
  return loadAssignmentRows(auth.userId);
}

async function loadPreferred(auth: AuthContext): Promise<string | null> {
  try {
    const r = await query<{ preferred_workspace_id: string | null }>(
      `SELECT preferred_workspace_id FROM public.workspace_preferences WHERE user_id = $1 LIMIT 1`,
      [auth.userId],
    );
    return r.rows[0]?.preferred_workspace_id ?? null;
  } catch {
    return null;
  }
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  const assignments = await loadAssignments(auth);
  const preferred = await loadPreferred(auth);
  const resolution = resolve(assignments, preferred);
  return ok({
    state: resolution.state,
    activeWorkspaceId: resolution.active?.id ?? null,
    activeWorkspace: resolution.active,
    workspaces: resolution.workspaces,
    defaultWorkspaceId: resolution.defaultWorkspaceId,
  });
}

async function handlePatch(req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  let body: { workspaceId?: string } = {};
  try { body = await req.json(); } catch { body = {}; }
  const workspaceId = body.workspaceId;
  if (!workspaceId) return fail("BAD_REQUEST", "workspaceId required", 400);

  const assignments = await loadAssignments(auth);
  const resolution = resolve(assignments, null);
  const allowed = resolution.workspaces.some((w) => w.id === workspaceId);
  if (!allowed) return fail("FORBIDDEN", "Workspace not eligible for this user", 403);

  await query(
    `INSERT INTO public.workspace_preferences (user_id, preferred_workspace_id, updated_at)
     VALUES ($1, $2, now())
     ON CONFLICT (user_id) DO UPDATE SET preferred_workspace_id = EXCLUDED.preferred_workspace_id, updated_at = now()`,
    [auth.userId, workspaceId],
  );
  return ok({ activeWorkspaceId: workspaceId });
}

export const GET = withApiChain(handleGet, { route: "/api/me/active-context", auth: "user", rateLimit: { keyPrefix: "me_active_ctx_get", maxRequests: 60 } });
export const PATCH = withApiChain(handlePatch, { route: "/api/me/active-context", auth: "user", rateLimit: { keyPrefix: "me_active_ctx_patch", maxRequests: 30 } });
