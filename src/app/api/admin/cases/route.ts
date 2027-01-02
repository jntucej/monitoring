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

type Row = { id: string; ref: string | null; type: string | null; state: string | null; risk: string | null; created_at: string };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const state = req.nextUrl.searchParams.get("state");
  const { rows } = await query<Row>(
    `SELECT id, ref, type, state, risk, created_at FROM public.cases WHERE ($1::text IS NULL OR state=$1::text) ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
    [state, lim(req), off(req)]);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !b.type) return fail("VALIDATION", "type is required", 400);
  const ref = typeof b.ref === "string" && b.ref ? b.ref : `CASE-${Date.now()}`;
  const { rows } = await query<Row>(
    `INSERT INTO public.cases (ref, type, subject_type, subject_id, origin, state, risk, authority_role, entity_scope, payload, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)
     RETURNING id, ref, type, state, risk, created_at`,
    [ref, String(b.type), b.subject_type ?? null, b.subject_id ?? null, b.origin ?? null, b.state ?? "OPEN", b.risk ?? null, b.authority_role ?? null, b.entity_scope ?? null, JSON.stringify(b.payload ?? {}), ctx.auth.userId]);
  return ok({ case: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
