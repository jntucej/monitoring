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

type Row = { status: string; n: number };
async function implGet(_req: NextRequest, _ctx: Ctx) {
  const { rows } = await query<Row>(`SELECT status, COUNT(*)::int AS n FROM public.anti_ragging_cases GROUP BY status`);
  const { rows: cfg } = await query<{ id: string; value: unknown; updated_at: string }>(
    `SELECT id, value, updated_at FROM public.system_settings WHERE id = 'anti_ragging_config'`);
  return ok({ byStatus: Object.fromEntries(rows.map((r) => [r.status, r.n])), config: cfg[0]?.value ?? null, configUpdatedAt: cfg[0]?.updated_at ?? null });
}
async function implPost(req: NextRequest, _ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") return fail("VALIDATION", "JSON config object is required", 400);
  const { rows } = await query<{ id: string; value: unknown; updated_at: string }>(
    `INSERT INTO public.system_settings (id, value) VALUES ('anti_ragging_config', $1::jsonb)
     ON CONFLICT (id) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
     RETURNING id, value, updated_at`, [JSON.stringify(b)]);
  return ok({ config: rows[0]?.value ?? null, updatedAt: rows[0]?.updated_at ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
