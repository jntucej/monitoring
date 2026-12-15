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

type Row = { id: string; department_id: string; year: number; section: string; name: string | null; room_number: string | null; capacity: number | null; is_active: boolean; created_at: string };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const { rows } = await query<Row>(
    `SELECT id, department_id, year, section, name, room_number, capacity, is_active, created_at
       FROM public.classes WHERE is_active ORDER BY department_id, year, section LIMIT $1 OFFSET $2`, [lim(req), off(req)]);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !b.department_id || b.year == null || !b.section) return fail("VALIDATION", "department_id, year, section are required", 400);
  const { rows } = await query<Row>(
    `INSERT INTO public.classes (department_id, year, section, name, room_number, capacity, created_by, last_modified_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$7)
     ON CONFLICT (department_id, year, section) DO UPDATE SET is_active = TRUE, updated_at = NOW()
     RETURNING id, department_id, year, section, name, room_number, capacity, is_active, created_at`,
    [String(b.department_id), Number(b.year), String(b.section), b.name ?? null, b.room_number ?? null, b.capacity ?? null, ctx.auth.userId]);
  return ok({ cls: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
