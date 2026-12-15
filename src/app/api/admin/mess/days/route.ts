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

type Row = { id: string; meal_date: string; meal_type: string; day_type: string | null; is_active: boolean };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const { rows } = await query<Row>(
    `SELECT id, to_char(meal_date,'YYYY-MM-DD') AS meal_date, meal_type, day_type, is_active FROM public.mess_days ORDER BY meal_date DESC LIMIT $1 OFFSET $2`,
    [lim(req), off(req)]);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, _ctx: Ctx) {
  return fail("USE_MESS_DAY_ROUTES", "Mess days are created by the mess day pipeline (see /api/caretaker/mess). This admin endpoint is read-only aggregation.", 400);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
