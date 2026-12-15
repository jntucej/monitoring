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
  let db = false; let alerts = 0;
  try {
    await query(`SELECT 1`);
    db = true;
    const { rows } = await query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM public.system_alerts WHERE created_at > NOW() - INTERVAL '24 hours'`);
    alerts = rows[0]?.n ?? 0;
  } catch { db = false; }
  return ok({ db, alertsLast24h: alerts, timestamp: new Date().toISOString() }, db ? 200 : 503);
}
async function implPost(_req: NextRequest, _ctx: Ctx) {
  return fail("READ_ONLY", "Health is a probe endpoint; use GET.", 400);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
