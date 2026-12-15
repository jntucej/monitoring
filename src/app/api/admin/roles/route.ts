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

type Row = { code: string; display_name: string; is_active: boolean | null; created_at: string };
async function implGet(_req: NextRequest, _ctx: Ctx) {
  const { rows } = await query<Row>(`SELECT code, display_name, is_active, created_at FROM public.config_roles ORDER BY code`);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, _ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !b.code || !b.display_name) return fail("VALIDATION", "code and display_name are required", 400);
  const { rows } = await query<Row>(
    `INSERT INTO public.config_roles (code, display_name, permissions, is_active)
     VALUES ($1,$2,$3::jsonb,TRUE)
     ON CONFLICT (code) DO UPDATE SET display_name=EXCLUDED.display_name, permissions=EXCLUDED.permissions, updated_at=NOW()
     RETURNING code, display_name, is_active, created_at`,
    [String(b.code), String(b.display_name), JSON.stringify(b.permissions ?? {})]);
  return ok({ role: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
