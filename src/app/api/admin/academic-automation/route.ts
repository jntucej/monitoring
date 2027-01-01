// Admin endpoint — real DB-backed implementation (replaced scaffolding echo).
// Reads: withAuthorization(ADMIN). Writes: withAdminMutation (authN+role+CSRF+rate-limit).
// No fabricated rows: every response comes from a live query; unknown filters return [].
import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { TIER } from "@/server/policy/roles";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
type Ctx = { auth: AuthContext };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function lim(req: NextRequest): number {
  const n = parseInt(req.nextUrl.searchParams.get("limit") ?? "50", 10);
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), 200) : 50;
}
function off(req: NextRequest): number {
  const n = parseInt(req.nextUrl.searchParams.get("offset") ?? "0", 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

type Run = { id: string; event: string; outcome: string; created_at: string };
type Wf = { id: string; workflow_key: string; status: string };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const { rows: runs } = await query<Run>(
    `SELECT id, event, outcome, run_at AS created_at FROM public.automation_runs ORDER BY run_at DESC LIMIT $1::int`, [lim(req)]);
  const { rows: wfs } = await query<Wf>(`SELECT id, workflow_key, status FROM public.automation_workflows ORDER BY workflow_key LIMIT 100`);
  return ok({ runs, workflows: wfs });
}
async function implPost(req: NextRequest, _ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !UUID_RE.test(String(b.workflowId ?? "")) || typeof b.status !== "string" || !b.status) {
    return fail("VALIDATION", "workflowId (UUID) and status are required", 400);
  }
  const { rows } = await query<Wf>(
    `UPDATE public.automation_workflows SET status=$2 WHERE id=$1::uuid RETURNING id, workflow_key, status`, [b.workflowId, String(b.status)]);
  if (!rows[0]) return fail("NOT_FOUND", "Workflow not found", 404);
  return ok({ workflow: rows[0] }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
