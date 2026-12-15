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

async function implGet(_req: NextRequest, _ctx: Ctx) {
  const { rows: days } = await query<{ id: string; meal_type: string; day_type: string | null; is_active: boolean }>(
    `SELECT id, meal_type, day_type, is_active FROM public.mess_days WHERE meal_date = CURRENT_DATE ORDER BY meal_type`);
  const { rows: items } = await query<{ code: string; label: string }>(
    `SELECT code, label FROM public.mess_menu_items WHERE is_active ORDER BY sort_order, code`);
  return ok({ date: new Date().toISOString().slice(0, 10), days, items });
}
async function implPost(_req: NextRequest, _ctx: Ctx) {
  return fail("READ_ONLY", "Today's mess view is read-only here; menu changes go through /api/admin/mess/items.", 400);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
