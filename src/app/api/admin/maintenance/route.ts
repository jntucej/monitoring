// src/app/api/admin/maintenance/route.ts
// GET/POST/PATCH/DELETE /api/admin/maintenance — full control over maintenance windows.
// Admin/sysadmin only. Postgres pool. Null-tolerant.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { randomUUID } from "crypto";
import { log } from "@/lib/log";

const COLS = "id, name, description, starts_at, ends_at, enabled, created_at, updated_at";

async function list(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(`SELECT ${COLS} FROM maintenance_windows ORDER BY starts_at ASC`).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
    return ok(rows);
  } catch (err) {
    console.error("maintenance GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load maintenance windows.", 500);
  }
}

async function create(req: NextRequest, ctx: { auth: AuthContext }) {
  const b = (await req.json().catch(() => ({}))) as { name?: string; description?: string; starts_at?: string; ends_at?: string };
  const name = b.name?.trim();
  if (!name || !b.starts_at || !b.ends_at) return fail("VALIDATION_ERROR", "name, starts_at, ends_at are required.", 400);
  if (new Date(b.ends_at) <= new Date(b.starts_at)) return fail("VALIDATION_ERROR", "ends_at must be after starts_at.", 400);
  const id = randomUUID();
  try {
    await query(
      `INSERT INTO maintenance_windows (id, name, description, starts_at, ends_at, enabled)
       VALUES ($1,$2,$3,$4,$5,true)`,
      [id, name, b.description?.trim() || null, b.starts_at, b.ends_at],
    );
    return ok({ id, name }, 201);
  } catch (err) {
    console.error("maintenance POST:", err);
    return fail("INTERNAL_ERROR", "Failed to create maintenance window.", 500);
  }
}

async function update(req: NextRequest, ctx: { auth: AuthContext }) {
  const b = (await req.json().catch(() => ({}))) as { id?: string; name?: string; description?: string; starts_at?: string; ends_at?: string; enabled?: boolean };
  if (!b.id) return fail("VALIDATION_ERROR", "id is required.", 400);
  try {
    const { rowCount } = await query(
      `UPDATE maintenance_windows SET
         name = COALESCE($2, name),
         description = COALESCE($3, description),
         starts_at = COALESCE($4, starts_at),
         ends_at = COALESCE($5, ends_at),
         enabled = COALESCE($6, enabled),
         updated_at = NOW()
       WHERE id = $1`,
      [b.id, b.name?.trim() ?? null, b.description?.trim() ?? null, b.starts_at ?? null, b.ends_at ?? null, b.enabled ?? null],
    );
    if (!rowCount) return fail("NOT_FOUND", "Maintenance window not found.", 404);
    return ok({ id: b.id, updated: true });
  } catch (err) {
    console.error("maintenance PATCH:", err);
    return fail("INTERNAL_ERROR", "Failed to update maintenance window.", 500);
  }
}

async function remove(req: NextRequest, ctx: { auth: AuthContext }) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail("VALIDATION_ERROR", "id query param required.", 400);
  try {
    const { rowCount } = await query(`DELETE FROM maintenance_windows WHERE id = $1`, [id]);
    if (!rowCount) return fail("NOT_FOUND", "Maintenance window not found.", 404);
    return ok({ id, deleted: true });
  } catch (err) {
    console.error("maintenance DELETE:", err);
    return fail("INTERNAL_ERROR", "Failed to delete maintenance window.", 500);
  }
}

export const GET = withApiChain(list, {
  route: "/api/admin/maintenance", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "mnt_list", maxRequests: 60 },
});
export const POST = withApiChain(create, {
  route: "/api/admin/maintenance", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "mnt_create", maxRequests: 30 },
});
export const PATCH = withApiChain(update, {
  route: "/api/admin/maintenance", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "mnt_update", maxRequests: 40 },
});
export const DELETE = withApiChain(remove, {
  route: "/api/admin/maintenance", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "mnt_delete", maxRequests: 20 },
});