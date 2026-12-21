// src/app/api/admin/notifications/route.ts
// GET/POST/PATCH/DELETE /api/admin/notifications — full control over notifications.
// Admin/sysadmin only. Postgres pool. Null-tolerant.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

const COLS = "id, type, priority, title, message, recipient_id, recipient_type, channels, delivered_at, read_at, created_at";
const PRIORITIES = ["low", "medium", "high", "critical"];
const RECIPIENT_TYPES = ["user", "role", "department", "all", "parent"];

async function list(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(`SELECT ${COLS} FROM notifications ORDER BY created_at DESC LIMIT 200`).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
    return ok(rows);
  } catch (err) {
    console.error("notifications GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load notifications.", 500);
  }
}

async function create(req: NextRequest, ctx: { auth: AuthContext }) {
  const b = (await req.json().catch(() => ({}))) as {
    type?: string; priority?: string; title?: string; message?: string;
    recipient_id?: string; recipient_type?: string; channels?: string[] | string;
  };
  const title = b.title?.trim();
  const message = b.message?.trim();
  const recipient_id = b.recipient_id?.trim();
  if (!b.type?.trim() || !title || !message || !recipient_id || !b.recipient_type) {
    return fail("VALIDATION_ERROR", "type, title, message, recipient_id, recipient_type are required.", 400);
  }
  if (!PRIORITIES.includes(b.priority ?? "")) return fail("VALIDATION_ERROR", `priority must be one of ${PRIORITIES.join(", ")}.`, 400);
  if (!RECIPIENT_TYPES.includes(b.recipient_type)) return fail("VALIDATION_ERROR", `recipient_type must be one of ${RECIPIENT_TYPES.join(", ")}.`, 400);
  const channels = Array.isArray(b.channels) ? b.channels : b.channels ? [b.channels] : ["in_app"];
  const id = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await query(
      `INSERT INTO notifications (id, type, priority, title, message, recipient_id, recipient_type, channels)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id, b.type.trim(), b.priority, title, message, recipient_id, b.recipient_type, channels],
    );
    return ok({ id, title }, 201);
  } catch (err) {
    console.error("notifications POST:", err);
    return fail("INTERNAL_ERROR", "Failed to create notification.", 500);
  }
}

async function update(req: NextRequest, ctx: { auth: AuthContext }) {
  const b = (await req.json().catch(() => ({}))) as { id?: string; priority?: string; title?: string; message?: string; read_at?: boolean };
  if (!b.id) return fail("VALIDATION_ERROR", "id is required.", 400);
  if (b.priority && !PRIORITIES.includes(b.priority)) return fail("VALIDATION_ERROR", "Invalid priority.", 400);
  try {
    const { rowCount } = await query(
      `UPDATE notifications SET
         title = COALESCE($2, title),
         message = COALESCE($3, message),
         priority = COALESCE($4, priority),
         read_at = CASE WHEN $5 THEN NOW() ELSE read_at END
       WHERE id = $1`,
      [b.id, b.title?.trim() ?? null, b.message?.trim() ?? null, b.priority ?? null, !!b.read_at],
    );
    if (!rowCount) return fail("NOT_FOUND", "Notification not found.", 404);
    return ok({ id: b.id, updated: true });
  } catch (err) {
    console.error("notifications PATCH:", err);
    return fail("INTERNAL_ERROR", "Failed to update notification.", 500);
  }
}

async function remove(req: NextRequest, ctx: { auth: AuthContext }) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail("VALIDATION_ERROR", "id query param required.", 400);
  try {
    const { rowCount } = await query(`DELETE FROM notifications WHERE id = $1`, [id]);
    if (!rowCount) return fail("NOT_FOUND", "Notification not found.", 404);
    return ok({ id, deleted: true });
  } catch (err) {
    console.error("notifications DELETE:", err);
    return fail("INTERNAL_ERROR", "Failed to delete notification.", 500);
  }
}

export const GET = withApiChain(list, {
  route: "/api/admin/notifications", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "ntf_list", maxRequests: 60 },
});
export const POST = withApiChain(create, {
  route: "/api/admin/notifications", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "ntf_create", maxRequests: 30 },
});
export const PATCH = withApiChain(update, {
  route: "/api/admin/notifications", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "ntf_update", maxRequests: 40 },
});
export const DELETE = withApiChain(remove, {
  route: "/api/admin/notifications", auth: "user", requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "ntf_delete", maxRequests: 20 },
});