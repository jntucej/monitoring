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

type Row = { id: string; person_id: string; date: string; status: string; created_at: string };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const limit = lim(req), offset = off(req);
  const date = req.nextUrl.searchParams.get("date");
  const { rows } = await query<Row>(
    `SELECT id, person_id, to_char(date,'YYYY-MM-DD') AS date, status, created_at
       FROM public.attendance_records
      WHERE ($1::date IS NULL OR date = $1::date)
      ORDER BY created_at DESC LIMIT $2 OFFSET $3`, [date, limit, offset]);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !UUID_RE.test(String(b.personId ?? ""))) return fail("VALIDATION", "personId (UUID) is required", 400);
  const date = typeof b.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : new Date().toISOString().slice(0, 10);
  const status = typeof b.status === "string" && b.status ? b.status : "present_online";
  const dedupe = `${b.personId}-${date}`;
  const { rows } = await query<{ id: string; status: string }>(
    `INSERT INTO public.attendance_records (person_id, date, status, dedupe_key, meta)
     VALUES ($1::uuid,$2::date,$3,$4,$5::jsonb)
     ON CONFLICT (dedupe_key) DO UPDATE SET status=EXCLUDED.status, meta=EXCLUDED.meta, updated_at=NOW()
     RETURNING id, status`,
    [b.personId, date, status, dedupe, JSON.stringify({ source: "admin_attendance", by: ctx.auth.userId })]);
  return ok({ record: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
