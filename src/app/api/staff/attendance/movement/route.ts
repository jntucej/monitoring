/**
 * src/app/api/staff/attendance/movement/route.ts
 * GET /api/staff/attendance/movement — returns the authenticated staff
 * member's movement events for a date range (default: today, Asia/Kolkata).
 *
 * Read-only. Never mutates historical records. Returns verified movement
 * events sorted chronologically.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const MovementQuery = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  limit: z.coerce.number().min(1).max(500).default(200),
});

export const dynamic = "force-dynamic";

export const GET = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: unknown; requestId: string }) => {
  const { auth } = ctx;

  const search = Object.fromEntries(req.nextUrl.searchParams.entries());
  const q = MovementQuery.parse({
    from: search.from ?? undefined,
    to: search.to ?? undefined,
    limit: search.limit ?? undefined,
  });

  let from: string;
  let to: string;

  if (q.from && q.to) {
    from = q.from;
    to = q.to;
  } else {
    const todayKolkata = new Date().toLocaleDateString("en-CA", {
      timeZone: "Asia/Kolkata",
    }); // YYYY-MM-DD
    from = `${todayKolkata}T00:00:00Z`;
    to = `${todayKolkata}T23:59:59Z`;
  }

  const rows = await query<{
    id: string;
    direction: string;
    event_type: string;
    location_id: string | null;
    location_name: string | null;
    timestamp: string;
    server_received_at: string | null;
    verification_status: string;
    verification_method: string | null;
    device_id: string | null;
    is_correction: boolean | null;
    original_log_id: string | null;
    correction_reason: string | null;
    photo_url: string | null;
    created_at: string;
  }>(
    `SELECT id, direction, event_type, location_id, location_name,
            timestamp, server_received_at, verification_status,
            verification_method, device_id, is_correction, original_log_id,
            correction_reason, photo_url, server_received_at AS created_at
     FROM public.movement_logs
     WHERE user_id = $1
       AND timestamp >= $2
       AND timestamp <= $3
     ORDER BY timestamp ASC
     LIMIT $4`,
    [auth.userId, from, to, q.limit]
  );

  return ok({
    events: rows.rows,
    count: rows.rows.length,
    range: { from, to },
  });
}, {
  route: "/api/staff/attendance/movement",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: false,
  csrf: false,
});
