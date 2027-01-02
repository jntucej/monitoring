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

type Row = { id: string; title: string; circular_no: string | null; status: string; effective_date: string | null; deadline: string | null; requested_by: string; created_at: string };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const status = req.nextUrl.searchParams.get("status");
  const { rows } = await query<Row>(
    `SELECT id, title, circular_no, status, to_char(effective_date,'YYYY-MM-DD') AS effective_date, to_char(deadline,'YYYY-MM-DD') AS deadline, requested_by, created_at
       FROM public.circular_requests WHERE ($1::text IS NULL OR status=$1::text) ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
    [status, lim(req), off(req)]);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !b.title) return fail("VALIDATION", "title is required", 400);
  const { rows } = await query<Row>(
    `INSERT INTO public.circular_requests (title, circular_no, issued_by, effective_date, deadline, summary, status, requested_by, requested_by_role, classified_targets)
     VALUES ($1,$2,$3,$4,$5,$6,'draft',$7,$8,$9::jsonb)
     RETURNING id, title, circular_no, status, to_char(effective_date,'YYYY-MM-DD') AS effective_date, to_char(deadline,'YYYY-MM-DD') AS deadline, requested_by, created_at`,
    [String(b.title), b.circular_no ?? null, b.issued_by ?? null, b.effective_date ?? null, b.deadline ?? null, b.summary ?? null, ctx.auth.userId, ctx.auth.role, JSON.stringify(b.classified_targets ?? {})]);
  return ok({ circular: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
