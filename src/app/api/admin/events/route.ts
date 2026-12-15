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

type Row = { id: string; title: string; category: string | null; location: string | null; starts_at: string; ends_at: string | null; capacity: number | null; is_published: boolean };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const { rows } = await query<Row>(
    `SELECT id, title, category, location, starts_at, ends_at, capacity, is_published FROM public.campus_events ORDER BY starts_at DESC LIMIT $1 OFFSET $2`,
    [lim(req), off(req)]);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !b.title || !b.starts_at) return fail("VALIDATION", "title and starts_at are required", 400);
  const { rows } = await query<Row>(
    `INSERT INTO public.campus_events (title, description, category, location, starts_at, ends_at, capacity, is_public, is_published, published_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING id, title, category, location, starts_at, ends_at, capacity, is_published`,
    [String(b.title), b.description ?? null, b.category ?? null, b.location ?? null, String(b.starts_at), b.ends_at ?? null, b.capacity ?? null, Boolean(b.is_public ?? true), Boolean(b.is_published ?? false), ctx.auth.userId]);
  return ok({ event: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
