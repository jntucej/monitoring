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

type Row = { id: string; name: string; email: string; status: string; created_at: string };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const status = req.nextUrl.searchParams.get("status");
  const { rows } = await query<Row>(
    `SELECT id, name, email, status, created_at FROM public.users
      WHERE role='student' AND status <> 'ACTIVE' AND ($1::text IS NULL OR status=$1::text)
      ORDER BY created_at DESC LIMIT $2 OFFSET $3`, [status, lim(req), off(req)]);
  return ok({ items: rows, model: "alumni = students with non-ACTIVE status (no separate alumni table; see /api/admin/alumni/overview)" });
}
async function implPost(req: NextRequest, _ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !UUID_RE.test(String(b.userId ?? "")) || typeof b.status !== "string" || !b.status) {
    return fail("VALIDATION", "userId (UUID student) and status are required; POST transitions a student into the alumni cohort", 400);
  }
  const { rows } = await query<Row>(
    `UPDATE public.users SET status=$2, updated_at=NOW() WHERE id=$1::uuid AND role='student' RETURNING id, name, email, status, created_at`,
    [b.userId, String(b.status)]);
  if (!rows[0]) return fail("NOT_FOUND", "Student user not found", 404);
  return ok({ alumnus: rows[0] }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
