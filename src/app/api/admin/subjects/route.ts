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

type Row = { code: string; title: string; branch_code: string; regulation_code: string; semester_number: number; credits: string; is_active: boolean };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const { rows } = await query<Row>(
    `SELECT code, title, branch_code, regulation_code, semester_number, credits, is_active
       FROM public.academic_courses WHERE is_active ORDER BY code LIMIT $1 OFFSET $2`, [lim(req), off(req)]);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, _ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !b.code || !b.title || !b.branch_code || !b.regulation_code) return fail("VALIDATION", "code, title, branch_code, regulation_code are required", 400);
  const { rows } = await query<Row>(
    `INSERT INTO public.academic_courses (code, title, branch_code, regulation_code, semester_number, credits, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,TRUE)
     ON CONFLICT (code) DO UPDATE SET title=EXCLUDED.title, credits=EXCLUDED.credits, is_active=TRUE
     RETURNING code, title, branch_code, regulation_code, semester_number, credits, is_active`,
    [String(b.code), String(b.title), String(b.branch_code), String(b.regulation_code), Number(b.semester_number ?? 1), Number(b.credits ?? 3)]);
  return ok({ subject: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
