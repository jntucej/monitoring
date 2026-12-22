// src/app/api/admin/webhooks/route.ts
// GET/POST/PATCH/DELETE /api/admin/webhooks — full control over webhooks.
// Admin/sysadmin only. Postgres pool. Null-tolerant.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { randomUUID } from "crypto";
import { log } from "@/lib/log";

const COLS = "id, name, url, event, secret, enabled, last_status, last_at, created_at, updated_at";

async function list(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(`SELECT ${COLS} FROM webhooks ORDER BY name ASC`).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
    return ok(rows);
  } catch (err) {
    console.error("webhooks GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load webhooks.", 500);
  }
}

async function create(req: NextRequest, ctx: { auth: AuthContext }) {
  const b = (await req.json().catch(() => ({}))) as { name?: string; url?: string; event?: string; secret?: string };
  const name = b.name?.trim();
  const url = b.url?.trim();
  if (!name || !url) return fail("VALIDATION_ERROR", "name + url are required.", 400);
  const id = randomUUID();
  try {
    await query(
      `INSERT INTO webhooks (id, name, url, event, secret, enabled)
       VALUES ($1,$2,$3,$4,$5,true)`,
      [id, name, url, b.event?.trim() || "*", b.secret?.trim() || null],
    );
    return ok({ id, name, url }, 201);
  } catch (err) {
    console.error("webhooks POST:", err);
    return fail("INTERNAL_ERROR", "Failed to create webhook.", 500);
  }
}

async function update(req: NextRequest, ctx: { auth: AuthContext }) {
  const b = (await req.json().catch(() => ({}))) as { id?: string; name?: string; url?: string; event?: string; secret?: string; enabled?: boolean };
  if (!b.id) return fail("VALIDATION_ERROR", "id is required.", 400);
  try {
    const { rowCount } = await query(
      `UPDATE webhooks SET
         name = COALESCE($2, name),
         url = COALESCE($3, url),
         event = COALESCE($4, event),
         secret = COALESCE($5, secret),
         enabled = COALESCE($6, enabled),
         updated_at = NOW()
       WHERE id = $1`,
      [b.id, b.name?.trim() ?? null, b.url?.trim() ?? null, b.event?.trim() ?? null, b.secret?.trim() ?? null, b.enabled ?? null],
    );
    if (!rowCount) return fail("NOT_FOUND", "Webhook not found.", 404);
    return ok({ id: b.id, updated: true });
  } catch (err) {
    console.error("webhooks PATCH:", err);
    return fail("INTERNAL_ERROR", "Failed to update webhook.", 500);
  }
}

async function remove(req: NextRequest, ctx: { auth: AuthContext }) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail("VALIDATION_ERROR", "id query param required.", 400);
  try {
    const { rowCount } = await query(`DELETE FROM webhooks WHERE id = $1`, [id]);
    if (!rowCount) return fail("NOT_FOUND", "Webhook not found.", 404);
    return ok({ id, deleted: true });
  } catch (err) {
    console.error("webhooks DELETE:", err);
    return fail("INTERNAL_ERROR", "Failed to delete webhook.", 500);
  }
}

export const GET = withApiChain(list, {
  route: "/api/admin/webhooks", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "wh_list", maxRequests: 60 },
});
export const POST = withApiChain(create, {
  route: "/api/admin/webhooks", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "wh_create", maxRequests: 30 },
});
export const PATCH = withApiChain(update, {
  route: "/api/admin/webhooks", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "wh_update", maxRequests: 40 },
});
export const DELETE = withApiChain(remove, {
  route: "/api/admin/webhooks", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "wh_delete", maxRequests: 20 },
});