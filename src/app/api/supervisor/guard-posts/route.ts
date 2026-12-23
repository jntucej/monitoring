import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function handleGet() {
  const { rows: posts } = await query(
    `SELECT gp.id, gp.code, gp.name, gp.location, gp.hostel_id, gp.gender_scope, gp.location_id,
            g.name AS location_name, gp.is_temporary, gp.assigned_guard_id, u.name AS assigned_guard_name,
            cb.name AS created_by_name, gp.created_at, gp.updated_at
       FROM public.guard_posts gp
       LEFT JOIN public.users u ON u.id = gp.assigned_guard_id
       LEFT JOIN public.users cb ON cb.id = gp.created_by
       LEFT JOIN public.locations g ON g.id = gp.location_id
      ORDER BY gp.is_temporary ASC, gp.code ASC`
  );
  const { rows: guards } = await query(
    `SELECT id, name FROM public.users WHERE role='operator' AND status='ACTIVE' ORDER BY name ASC`
  );
  const { rows: gates } = await query(
    `SELECT id, name FROM public.locations ORDER BY name ASC`
  );
  return ok({ posts, guards, gates });
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const b = await req.json().catch(() => null);
  const code = String(b?.code ?? "").trim();
  const name = String(b?.name ?? "").trim();
  const location = b?.location ? String(b.location).trim() : null;
  const hostel_id = b?.hostel_id ? String(b.hostel_id).trim() : null;
  const gender_scope = b?.gender_scope ?? "all";
  const is_temporary = Boolean(b?.is_temporary ?? true);
  const location_id = b?.location_id ? String(b.location_id).trim() : null;
  if (!code || !name) return ok({ ok: false, error: "code and name required" }, 400);
  const { rows } = await query<{ id: string }>(
    `INSERT INTO public.guard_posts (code, name, location, hostel_id, gender_scope, location_id, is_temporary, assigned_guard_id, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,NULL,$8) RETURNING id`,
    [code, name, location, hostel_id, gender_scope, location_id, is_temporary, auth.userId]
  );
  await query(
    `INSERT INTO public.guard_post_audit (post_id, actor_id, action, details)
     VALUES ($1,$2,'created', $3::jsonb)`,
    [rows[0].id, auth.userId, JSON.stringify({ code, name, hostel_id, gender_scope, location_id, is_temporary })]
  );
  return ok({ ok: true, id: rows[0].id });
}

async function handlePatch(req: NextRequest, { auth }: { auth: AuthContext }) {
  const b = await req.json().catch(() => null);
  const id = String(b?.id ?? "").trim();
  const assigned_guard_id = b?.assigned_guard_id ? String(b.assigned_guard_id).trim() : null;
  const location_id = b?.location_id ? String(b.location_id).trim() : null;
  if (!id) return ok({ ok: false, error: "id required" }, 400);
  const { rows: before } = await query<{ assigned_guard_id: string | null; location_id: string | null }>(
    `SELECT assigned_guard_id, location_id FROM public.guard_posts WHERE id=$1::uuid`, [id]
  );
  if (!before[0]) return ok({ ok: false, error: "post not found" }, 404);
  await query(
    `UPDATE public.guard_posts SET assigned_guard_id=$2::uuid, location_id=$3::uuid, updated_at=NOW() WHERE id=$1::uuid`,
    [id, assigned_guard_id, location_id]
  );
  // Bind the gate to the operator so they know which gate they own.
  if (assigned_guard_id && location_id) {
    await query(`UPDATE public.users SET location_id=$2::uuid WHERE id=$1::uuid`, [assigned_guard_id, location_id]);
  }
  await query(
    `INSERT INTO public.guard_post_audit (post_id, actor_id, action, details)
     VALUES ($1,$2,'assigned', $3::jsonb)`,
    [id, auth.userId, JSON.stringify({ previous: before[0], current: { assigned_guard_id, location_id } })]
  );
  return ok({ ok: true });
}

async function handleDelete(req: NextRequest, { auth }: { auth: AuthContext }) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id")?.trim() ?? "";
  const { rows } = await query<{ is_temporary: boolean }>(
    `SELECT is_temporary FROM public.guard_posts WHERE id=$1::uuid`, [id]
  );
  if (!rows[0]) return ok({ ok: false, error: "post not found" }, 404);
  if (!rows[0].is_temporary) return ok({ ok: false, error: "permanent posts cannot be deleted" }, 403);
  await query(`DELETE FROM public.guard_posts WHERE id=$1::uuid`, [id]);
  await query(
    `INSERT INTO public.guard_post_audit (post_id, actor_id, action, details)
     VALUES ($1,$2,'deleted', $3::jsonb)`,
    [id, auth.userId, JSON.stringify({ post_id: id })]
  );
  return ok({ ok: true });
}

export const GET = withAuthorization(handleGet, { requiredRole: ["supervisor", "admin", "sysadmin"] });
export const POST = withMutationGuard(handlePost, { requiredRole: ["supervisor", "admin", "sysadmin"] });
export const PATCH = withMutationGuard(handlePatch, { requiredRole: ["supervisor", "admin", "sysadmin"] });
export const DELETE = withMutationGuard(handleDelete, { requiredRole: ["supervisor", "admin", "sysadmin"] });
