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

type Row = { id: string; code: string; label: string; is_primary: boolean; sort_order: number; is_active: boolean };
async function implGet(_req: NextRequest, _ctx: Ctx) {
  const { rows } = await query<Row>(
    `SELECT id, code, label, is_primary, sort_order, is_active FROM public.mess_menu_items ORDER BY sort_order, code`);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, _ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !b.code || !b.label) return fail("VALIDATION", "code (VEG|NON_VEG|CHICKEN|PANEER|SWEET|CURD|PAPAD) and label are required", 400);
  const { rows } = await query<Row>(
    `INSERT INTO public.mess_menu_items (code, label, is_primary, sort_order, is_active)
     VALUES ($1,$2,$3,$4,TRUE)
     ON CONFLICT (code) DO UPDATE SET label=EXCLUDED.label, is_primary=EXCLUDED.is_primary, sort_order=EXCLUDED.sort_order, is_active=TRUE
     RETURNING id, code, label, is_primary, sort_order, is_active`,
    [String(b.code), String(b.label), Boolean(b.is_primary ?? false), Number(b.sort_order ?? 0)]);
  return ok({ item: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
