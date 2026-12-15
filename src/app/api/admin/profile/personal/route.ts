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

type Row = { id: string; name: string; email: string; phone: string | null; department_id: string | null };
async function implGet(_req: NextRequest, ctx: Ctx) {
  const { rows } = await query<Row>(`SELECT id, name, email, phone, department_id FROM public.users WHERE id=$1::uuid`, [ctx.auth.userId]);
  return ok({ personal: rows[0] ?? null });
}
async function implPost(req: NextRequest, ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") return fail("VALIDATION", "JSON body required", 400);
  const { rows } = await query<Row>(
    `UPDATE public.users SET name=COALESCE($2,name), phone=COALESCE($3,phone), updated_at=NOW() WHERE id=$1::uuid RETURNING id, name, email, phone, department_id`,
    [ctx.auth.userId, typeof b.name === "string" ? b.name : null, typeof b.phone === "string" ? b.phone : null]);
  return ok({ personal: rows[0] ?? null });
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
