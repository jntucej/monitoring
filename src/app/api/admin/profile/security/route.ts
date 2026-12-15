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

async function implGet(_req: NextRequest, ctx: Ctx) {
  const { rows } = await query<{ session_version: number | null; status: string }>(
    `SELECT session_version, status FROM public.users WHERE id=$1::uuid`, [ctx.auth.userId]);
  return ok({ userId: ctx.auth.userId, role: ctx.auth.role, sessionVersion: rows[0]?.session_version ?? null, status: rows[0]?.status ?? null, note: "Secrets are never returned; change password/PIN/TOTP via the identity security flows." });
}
async function implPost(_req: NextRequest, _ctx: Ctx) {
  return fail("USE_IDENTITY_SECURITY", "Password/PIN/TOTP changes must go through the identity security endpoints, not this profile stub.", 400);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
