// src/app/api/notifications/[id]/route.ts
// GET    /api/notifications/[id] — fetch a single notification's full details
//        for its recipient (ownership rules mirror PATCH/DELETE).
// PATCH  /api/notifications/[id] — mark a notification read or unread for its
//        recipient. Body: { "read"?: boolean } (defaults to read=true; "unread":
//        true is also accepted for backwards compatibility).

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

function getId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 1] ?? "");
}

async function resolveReadFlag(req: NextRequest): Promise<boolean> {
  try {
    const body = (await req.json()) as { read?: unknown; unread?: unknown } | null;
    if (body && typeof body.read === "boolean") return body.read;
    if (body && typeof body.unread === "boolean") return !body.unread;
  } catch {
    // Empty/non-JSON body keeps the legacy "mark as read" behavior.
  }
  return true;
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  const id = getId(req);
  if (!id) return fail("VALIDATION_ERROR", "id required", 400);

  // Ownership: recipient may read rows addressed to them, their role, or
  // campus-wide broadcasts. Admins/sysadmins may read any.
  const isPrivileged = auth.role === "admin" || auth.role === "sysadmin";

  const sql = isPrivileged
    ? `SELECT id, recipient_id, recipient_type, type, title, message, body,
              kind, priority, audience, created_at, read_at,
              data, ticket_number
         FROM public.notifications
        WHERE id = $1`
    : `SELECT id, recipient_id, recipient_type, type, title, message, body,
              kind, priority, audience, created_at, read_at,
              data, ticket_number
         FROM public.notifications
        WHERE id = $1
          AND (
            recipient_id = $2
            OR recipient_type = $3
            OR recipient_id = 'all'
            OR recipient_type = 'all'
          )`;

  const params = isPrivileged ? [id] : [id, auth.userId, auth.role];

  const { rows, rowCount } = await query<{
    id: string;
    recipient_id: string;
    recipient_type: string;
    type: string;
    title: string;
    message: string | null;
    body: string | null;
    kind: string | null;
    priority: string | null;
    audience: string | null;
    created_at: string;
    read_at: string | null;
    data: Record<string, unknown> | null;
    ticket_number: string | null;
  }>(sql, params);

  if (!rowCount || !rows[0]) return fail("NOT_FOUND", "Notification not found", 404);

  return ok(rows[0]);
}

async function handlePatch(req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  const id = getId(req);
  if (!id) return fail("VALIDATION_ERROR", "id required", 400);

  const read = await resolveReadFlag(req);

  // §8 recipient ownership. A user may only update rows addressed to them
  // (recipient_id = their id), their role (recipient_id/recipient_type = role),
  // or true campus-wide broadcasts (recipient_type = 'all' / recipient_id =
  // 'all'). This mirrors GET /api/notifications and /api/notifications/read-all
  // so the buttons operate on exactly the rows the user can see. Admins /
  // sysadmins retain cross-recipient management.
  const isPrivileged = auth.role === "admin" || auth.role === "sysadmin";

  const readAtExpr = read ? "COALESCE(read_at, NOW())" : "NULL";
  const sql = isPrivileged
    ? `UPDATE public.notifications
         SET read_at = ${readAtExpr}
       WHERE id = $1
       RETURNING id, recipient_id, read_at`
    : `UPDATE public.notifications
         SET read_at = ${readAtExpr}
       WHERE id = $1
         AND (
           recipient_id = $2
           OR recipient_id = $3
           OR recipient_type = $3
           OR recipient_id = 'all'
           OR recipient_type = 'all'
         )
       RETURNING id, recipient_id, read_at`;
  const params: string[] = isPrivileged ? [id] : [id, auth.userId, auth.role];

  const { rows, rowCount } = await query<{
    id: string;
    recipient_id: string;
    read_at: string | null;
  }>(sql, params);
  if (!rowCount || !rows[0]) return fail("NOT_FOUND", "Notification not found", 404);

  return ok({ id: rows[0].id, readAt: rows[0].read_at, read });
}

/**
 * DELETE /api/notifications/[id] — remove a notification for its recipient.
 * Same ownership rule as PATCH: only the recipient (or a campus-wide
 * broadcast they received) may delete; admins/sysadmins may remove any.
 */
async function handleDelete(req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  const id = getId(req);
  if (!id) return fail("VALIDATION_ERROR", "id required", 400);

  const isPrivileged = auth.role === "admin" || auth.role === "sysadmin";

  const sql = isPrivileged
    ? `DELETE FROM public.notifications WHERE id = $1 RETURNING id`
    : `DELETE FROM public.notifications
         WHERE id = $1 AND (recipient_type = 'all' OR recipient_id = $2)
         RETURNING id`;
  const params: string[] = isPrivileged ? [id] : [id, auth.userId];

  const { rowCount } = await query<{ id: string }>(sql, params);
  if (!rowCount) return fail("NOT_FOUND", "Notification not found or not yours", 404);

  return ok({ deleted: true, id });
}

export const GET = withApiChain(handleGet, {
  route: "/api/notifications/[id]",
  auth: "user",
  rateLimit: { keyPrefix: "notification_detail", maxRequests: 60, windowMs: 60_000 },
});
export const PATCH = withMutationGuard(handlePatch);
export const DELETE = withMutationGuard(handleDelete);
