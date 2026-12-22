// src/app/api/admin/settings/route.ts
// GET/POST/PATCH/DELETE /api/admin/settings — full control over system_settings keys.
// Admin/sysadmin only. Postgres pool. Null-tolerant.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function list(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT id, value, updated_at FROM system_settings ORDER BY id ASC`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
    return ok(rows);
  } catch (err) {
    console.error("settings GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load settings.", 500);
  }
}

async function create(req: NextRequest, ctx: { auth: AuthContext }) {
  const b = (await req.json().catch(() => ({}))) as { id?: string; value?: unknown };
  const id = b.id?.trim();
  if (!id) return fail("VALIDATION_ERROR", "id (key) is required.", 400);
  try {
    await query(
      `INSERT INTO system_settings (id, value) VALUES ($1, $2)
       ON CONFLICT (id) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [id, JSON.stringify(b.value ?? {})],
    );
    return ok({ id }, 201);
  } catch (err) {
    console.error("settings POST:", err);
    return fail("INTERNAL_ERROR", "Failed to save setting.", 500);
  }
}

async function update(req: NextRequest, ctx: { auth: AuthContext }) {
  const b = (await req.json().catch(() => ({}))) as { id?: string; value?: unknown };
  if (!b.id) return fail("VALIDATION_ERROR", "id is required.", 400);
  try {
    const { rowCount } = await query(
      `UPDATE system_settings SET value = $2, updated_at = NOW() WHERE id = $1`,
      [b.id, JSON.stringify(b.value ?? {})],
    );
    if (!rowCount) return fail("NOT_FOUND", "Setting not found.", 404);
    return ok({ id: b.id, updated: true });
  } catch (err) {
    console.error("settings PATCH:", err);
    return fail("INTERNAL_ERROR", "Failed to update setting.", 500);
  }
}

async function remove(req: NextRequest, ctx: { auth: AuthContext }) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail("VALIDATION_ERROR", "id query param required.", 400);
  try {
    const { rowCount } = await query(`DELETE FROM system_settings WHERE id = $1`, [id]);
    if (!rowCount) return fail("NOT_FOUND", "Setting not found.", 404);
    return ok({ id, deleted: true });
  } catch (err) {
    console.error("settings DELETE:", err);
    return fail("INTERNAL_ERROR", "Failed to delete setting.", 500);
  }
}

export const GET = withApiChain(list, {
  route: "/api/admin/settings", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "set_list", maxRequests: 60 },
});
export const POST = withApiChain(create, {
  route: "/api/admin/settings", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "set_create", maxRequests: 30 },
});
export const PATCH = withApiChain(update, {
  route: "/api/admin/settings", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "set_update", maxRequests: 40 },
});
export const DELETE = withApiChain(remove, {
  route: "/api/admin/settings", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "set_delete", maxRequests: 20 },
});