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

type Row = { id: string; name: string; email: string; roll: string | null; status: string; department_id: string | null; created_at: string };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const limit = lim(req), offset = off(req), q = req.nextUrl.searchParams.get("q") ?? "";
  const { rows } = await query<Row>(
    `SELECT u.id, u.name, u.email, sd.roll, u.status, u.department_id, u.created_at
       FROM public.users u LEFT JOIN public.student_details sd ON sd.user_id = u.id
      WHERE u.role = 'student' AND ($1 = '' OR u.name ILIKE '%' || $1 || '%' OR u.email ILIKE '%' || $1 || '%' OR sd.roll ILIKE '%' || $1 || '%')
      ORDER BY u.created_at DESC LIMIT $2 OFFSET $3`, [q, limit, offset]);
  const { rows: c } = await query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM public.users WHERE role='student'`);
  return ok({ items: rows, total: c[0]?.n ?? 0 });
}
async function implPost(req: NextRequest, ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !b.roll) return fail("VALIDATION", "roll is required (student_details.roll UNIQUE NOT NULL)", 400);
  // POST creates the student_details linkage for an existing user; user creation stays in /admin/users.
  const userId = typeof b.userId === "string" && UUID_RE.test(b.userId) ? b.userId : null;
  if (!userId) return fail("VALIDATION", "userId (UUID of an existing users row) is required; create the user via POST /api/admin/users first", 400);
  const { rows } = await query<{ user_id: string; roll: string }>(
    `INSERT INTO public.student_details (user_id, roll) VALUES ($1,$2)
     ON CONFLICT (user_id) DO UPDATE SET roll = EXCLUDED.roll
     RETURNING user_id, roll`, [userId, String(b.roll)]);
  return ok({ created: rows[0] ?? null, actor: ctx.auth.userId }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
