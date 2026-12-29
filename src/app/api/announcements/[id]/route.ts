// src/app/api/announcements/[id]/route.ts
// GET    /api/announcements/[id] — fetch a single announcement's full details
// DELETE /api/announcements/[id] — delete an announcement.
// Admin-only (withAdminMutation).

import { NextRequest } from "next/server";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query, addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";

function getId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 2] ?? "");
}

async function handleGet(req: NextRequest): Promise<Response> {
  const id = getId(req);
  if (!id) return fail("VALIDATION_ERROR", "id required", 400);

  // Try announcements table first, then campus_feed_items
  const { rows, rowCount } = await query<{
    id: string;
    title: string;
    message: string | null;
    body: string | null;
    kind: string | null;
    priority: string | null;
    audience: string | null;
    created_at: string;
    expires_at: string | null;
    source: string;
  }>(
    `SELECT id, title, message, body, kind, priority, audience,
              created_at, expires_at, 'announcements' AS source
         FROM public.announcements
        WHERE id = $1
    UNION ALL
    SELECT id, title, message, body, kind, priority, audience,
              created_at, expires_at, 'campus_feed' AS source
         FROM public.campus_feed_items
        WHERE id = $1`,
    [id]
  );

  if (!rowCount || !rows[0]) return fail("NOT_FOUND", "Announcement not found", 404);

  return ok(rows[0]);
}

async function handleDelete(req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  const id = getId(req);
  if (!id) return fail("VALIDATION_ERROR", "id required", 400);

  const { rowCount } = await query(
    `DELETE FROM public.announcements WHERE id = $1`,
    [id],
  );
  if (!rowCount) return fail("NOT_FOUND", "Announcement not found", 404);

  await addAudit({
    action: "ANNOUNCEMENT_DELETED",
    userId: auth.userId,
    role: auth.role as Role,
    details: { id },
  });

  return ok({ deleted: true });
}

export const GET = withApiChain(handleGet, {
  route: "/api/announcements/[id]",
  auth: "user",
  rateLimit: { keyPrefix: "announcement_detail", maxRequests: 60, windowMs: 60_000 },
});
export const DELETE = withAdminMutation(handleDelete);
