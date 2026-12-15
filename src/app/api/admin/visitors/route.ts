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

type Row = { id: string; check_in_at: string | null; check_out_at: string | null; status: string | null; purpose: string | null };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const { rows } = await query<Row>(
    `SELECT id, check_in_at, check_out_at, status, purpose FROM public.visitor_logs ORDER BY COALESCE(check_in_at, now()) DESC LIMIT $1 OFFSET $2`,
    [lim(req), off(req)]);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !UUID_RE.test(String(b.userId ?? ""))) return fail("VALIDATION", "userId (UUID in users) is required", 400);
  const { rows } = await query<Row>(
    `INSERT INTO public.visitor_logs (user_id, purpose, status, host_user_id)
     VALUES ($1::uuid,$2,$3,$4) RETURNING id, check_in_at, check_out_at, status, purpose`,
    [b.userId, b.purpose ?? null, b.status ?? "checked_in", UUID_RE.test(String(b.hostUserId ?? "")) ? b.hostUserId : null]);
  return ok({ visit: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
