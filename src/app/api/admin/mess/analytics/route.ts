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
  let rates: unknown[] = [];
  try {
    const { rows } = await query<Record<string, unknown>>(
      `SELECT * FROM public.daily_mess_rates ORDER BY 1 DESC LIMIT 30`);
    rates = rows;
  } catch { rates = []; }
  const { rows: dayCounts } = await query<{ meal_type: string; n: number }>(
    `SELECT meal_type, COUNT(*)::int AS n FROM public.mess_days GROUP BY meal_type`);
  return ok({ rates, dayCountsByMeal: Object.fromEntries(dayCounts.map((r) => [r.meal_type, r.n])) });
}
async function implPost(_req: NextRequest, _ctx: Ctx) {
  return fail("READ_ONLY", "Mess analytics is read-only.", 400);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
