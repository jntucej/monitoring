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

type Row = { id: string; user_id: string; student_id: string | null; pass_type: string; status: string; valid_from: string | null; valid_to: string | null };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const status = req.nextUrl.searchParams.get("status");
  const { rows } = await query<Row>(
    `SELECT id, user_id, student_id, pass_type, status, valid_from, valid_to FROM public.passes
      WHERE ($1 IS NULL OR status=$1) ORDER BY created_at DESC LIMIT $2 OFFSET $3`, [status, lim(req), off(req)]);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !UUID_RE.test(String(b.userId ?? ""))) return fail("VALIDATION", "userId (UUID) is required", 400);
  const { rows } = await query<Row>(
    `INSERT INTO public.passes (user_id, student_id, pass_type, reason, status, valid_from, valid_to, data)
     VALUES ($1::uuid,$2,$3,$4,'active',$5,$6,$7::jsonb)
     RETURNING id, user_id, student_id, pass_type, status, valid_from, valid_to`,
    [b.userId, UUID_RE.test(String(b.studentId ?? "")) ? b.studentId : null, String(b.passType ?? "general"), b.reason ?? null, b.validFrom ?? null, b.validTo ?? null, JSON.stringify({ by: ctx.auth.userId })]);
  return ok({ pass: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
