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

type Row = { id: string; ticket_number: string; user_name: string | null; category: string | null; priority: string | null; subject: string; status: string | null; created_at: string };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const status = req.nextUrl.searchParams.get("status");
  const { rows } = await query<Row>(
    `SELECT id, ticket_number, user_name, category, priority, subject, status, created_at
       FROM public.support_tickets WHERE ($1::text IS NULL OR status=$1::text) ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
    [status, lim(req), off(req)]);
  const { rows: c } = await query<{ status: string; n: number }>(`SELECT status, COUNT(*)::int AS n FROM public.support_tickets GROUP BY status`);
  return ok({ items: rows, byStatus: Object.fromEntries(c.map((r) => [r.status, r.n])) });
}
async function implPost(req: NextRequest, ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !b.subject) return fail("VALIDATION", "subject is required", 400);
  const ticketNumber = `SUP-${Date.now()}`;
  const { rows } = await query<Row>(
    `INSERT INTO public.support_tickets (ticket_number, user_id, subject, description, category, priority, status)
     VALUES ($1,$2::uuid,$3,$4,$5,$6,'OPEN')
     RETURNING id, ticket_number, user_name, category, priority, subject, status, created_at`,
    [ticketNumber, UUID_RE.test(String(b.userId ?? "")) ? b.userId : ctx.auth.userId, String(b.subject), b.description ?? null, b.category ?? null, b.priority ?? "normal"]);
  return ok({ ticket: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
