/**
 * src/app/api/staff/notifications/route.ts
 * GET /api/staff/notifications — unified notification center for staff.
 * Returns paginated notifications scoped to the authenticated staff member,
 * with category filtering and unread count.
 * POST /api/staff/notifications — mark notifications as read.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const NotificationListQuery = z.object({
  category: z
    .enum(["all", "unread", "attendance", "tasks", "requests", "workplace", "circulars", "system"])
    .default("all"),
  limit: z.coerce.number().min(1).max(200).default(50),
  offset: z.coerce.number().min(0).default(0),
});

export const dynamic = "force-dynamic";

export const GET = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: unknown; requestId: string }) => {
  const { auth } = ctx;

  const search = Object.fromEntries(req.nextUrl.searchParams.entries());
  const q = NotificationListQuery.parse({
    category: search.category ?? "all",
    limit: search.limit ?? undefined,
    offset: search.offset ?? undefined,
  });

  let conditions: string[] = ["recipient_id = $1 OR recipient_type = 'all'"];
  const params: (string | number)[] = [auth.userId];
  let paramIndex = 2;

  if (q.category !== "all") {
    if (q.category === "unread") {
      conditions.push(`read_at IS NULL`);
    } else {
      conditions.push(`type = $${paramIndex}`);
      params.push(q.category);
      paramIndex++;
    }
  }

  params.push(q.limit, q.offset);

  const rows = await query<{
    id: string;
    type: string;
    priority: string;
    title: string;
    message: string;
    recipient_id: string;
    recipient_type: string;
    channels: string[];
    data: Record<string, unknown> | null;
    delivered_at: string | null;
    read_at: string | null;
    created_at: string;
  }[]>(
    `SELECT id, type, priority, title, message, recipient_id, recipient_type,
            channels, data, delivered_at, read_at::text AS read_at,
            created_at::text AS created_at
     FROM public.notifications
     WHERE ${conditions.join(" AND ")}
     ORDER BY created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    params
  );

  const unreadRes = await query<{ count: string }>(
    `SELECT count(*) AS count FROM public.notifications
     WHERE (recipient_id = $1 OR recipient_type = 'all') AND read_at IS NULL`,
    [auth.userId]
  );

  return ok({
    notifications: rows.rows,
    count: rows.rows.length,
    unread_count: Number(unreadRes.rows[0].count),
    category: q.category,
  });
}, {
  route: "/api/staff/notifications",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: false,
  csrf: false,
});

const MarkReadBody = z.object({
  notification_ids: z.array(z.string()).min(1).max(100),
});

export const POST = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: z.infer<typeof MarkReadBody>; requestId: string }) => {
  const { auth, body } = ctx;

  await query(
    `UPDATE public.notifications
     SET read_at = NOW()
     WHERE id = ANY($1::text[])
       AND (recipient_id = $2 OR recipient_type = 'all')
       AND read_at IS NULL`,
    [body.notification_ids, auth.userId]
  );

  return ok({ marked_read: body.notification_ids.length });
}, {
  route: "/api/staff/notifications",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "staff_notifications", maxRequests: 30 },
  bodySchema: MarkReadBody,
  csrf: true,
});
