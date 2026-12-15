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

async function implGet(req: NextRequest, _ctx: Ctx) {
  const { rows } = await query<{ id: string; name: string; cron_expression: string | null; enabled: boolean | null; last_run: string | null; next_run: string | null }>(
    `SELECT id, name, cron_expression, enabled, last_run, next_run FROM public.scheduled_jobs ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
    [lim(req), off(req)]);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, _ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !b.name) return fail("VALIDATION", "name is required to create a scheduled job row", 400);
  const id = typeof b.id === "string" && b.id ? b.id : `job-${Date.now()}`;
  const { rows } = await query<{ id: string; name: string; enabled: boolean | null }>(
    `INSERT INTO public.scheduled_jobs (id, name, description, cron_expression, enabled) VALUES ($1,$2,$3,$4,TRUE)
     ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, cron_expression=EXCLUDED.cron_expression, enabled=TRUE, updated_at=NOW()
     RETURNING id, name, enabled`,
    [id, String(b.name), b.description ?? null, String(b.cron_expression ?? "0 * * * *")]);
  return ok({ job: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
