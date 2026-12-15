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

type Row = { id: string; name: string; email: string; status: string; department_id: string | null; created_at: string };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  const { rows } = await query<Row>(
    `SELECT id, name, email, status, department_id, created_at FROM public.users
      WHERE role='worker' AND ($1='' OR name ILIKE '%'||$1||'%' OR email ILIKE '%'||$1||'%')
      ORDER BY created_at DESC LIMIT $2 OFFSET $3`, [q, lim(req), off(req)]);
  return ok({ items: rows });
}
async function implPost(_req: NextRequest, _ctx: Ctx) {
  return fail("USE_/api/admin/users", "Worker accounts are users with role=worker — create via POST /api/admin/users with role=worker. This endpoint is read-only.", 400);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
