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

type Row = { id: string; category_code: string; position: number; role: string; sla_hours: number | null; auto_escalate_on_breach: boolean | null };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const cat = req.nextUrl.searchParams.get("category");
  const { rows } = await query<Row>(
    `SELECT id, category_code, position, role, sla_hours, auto_escalate_on_breach FROM public.complaint_escalation_chains
      WHERE ($1::text IS NULL OR category_code=$1::text) ORDER BY category_code, position LIMIT $2 OFFSET $3`,
    [cat, lim(req), off(req)]);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, _ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !b.category_code || b.position == null || !b.role) return fail("VALIDATION", "category_code, position, role are required", 400);
  const { rows } = await query<Row>(
    `INSERT INTO public.complaint_escalation_chains (category_code, position, role, sla_hours, auto_escalate_on_breach)
     VALUES ($1,$2,$3,$4,$5) RETURNING id, category_code, position, role, sla_hours, auto_escalate_on_breach`,
    [String(b.category_code), Number(b.position), String(b.role), b.sla_hours ?? null, Boolean(b.auto_escalate_on_breach ?? true)]);
  return ok({ chain: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
