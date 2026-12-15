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

type Row = { id: string; category: string | null; title: string; owner_role: string | null; is_published: boolean; updated_at: string };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  const { rows } = await query<Row>(
    `SELECT id, category, title, owner_role, is_published, updated_at FROM public.campus_knowledge_docs
      WHERE ($1='' OR title ILIKE '%'||$1||'%' OR body ILIKE '%'||$1||'%') ORDER BY updated_at DESC LIMIT $2 OFFSET $3`,
    [q, lim(req), off(req)]);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, _ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !b.title || !b.body) return fail("VALIDATION", "title and body are required", 400);
  const { rows } = await query<Row>(
    `INSERT INTO public.campus_knowledge_docs (category, title, body, owner_role, is_published)
     VALUES ($1,$2,$3,$4,$5) RETURNING id, category, title, owner_role, is_published, updated_at`,
    [b.category ?? null, String(b.title), String(b.body), b.owner_role ?? null, Boolean(b.is_published ?? false)]);
  return ok({ doc: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
