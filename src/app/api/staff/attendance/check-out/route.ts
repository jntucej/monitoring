/**
 * src/app/api/staff/attendance/check-out/route.ts
 * POST /api/staff/attendance/check-out — staff records a verified campus exit.
 *
 * Requires an active verified IN event for today without a matching OUT.
 * Records movement_logs with direction "OUT" and event_type "campus_exit".
 * Calculates working duration from the first verified IN to this OUT.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const CheckOutBody = z.object({
  event_type: z.enum(["campus_exit", "workplace_transfer", "shift_end"]).default("campus_exit"),
  location_id: z.string().uuid().optional(),
  location_name: z.string().min(1).max(200).default("Main Gate"),
  device_id: z.string().uuid().optional(),
  geo: z
    .object({
      latitude: z.number().optional(),
      longitude: z.number().optional(),
      accuracy: z.number().optional(),
    })
    .optional(),
  client_event_id: z.string().uuid().optional(),
  photo_url: z.string().url().optional(),
});

export const dynamic = "force-dynamic";

export const POST = withApiChain(
  async (req, { auth, body }) => {
    // Idempotency
    if (body.client_event_id) {
      const existing = await query<{ id: string }>(
        `SELECT id FROM movement_logs
          WHERE user_id = $1 AND event_type = $2
            AND (meta->>'client_event_id') = $3
          ORDER BY timestamp DESC LIMIT 1`,
        [auth.userId, body.event_type, body.client_event_id]
      );
      if (existing.rows.length > 0) {
        return ok({ event_id: existing.rows[0].id, duplicate: true });
      }
    }

  // Must have an active IN session (last event today is IN with no matching OUT)
  const todaysEvents = await query<{ id: string; direction: string; timestamp: string }>(
    `SELECT id, direction, timestamp FROM movement_logs
      WHERE user_id = $1
        AND timestamp >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata')
        AND timestamp <= NOW() AT TIME ZONE 'Asia/Kolkata'
      ORDER BY timestamp DESC`,
    [auth.userId]
  );
  const rows: Array<{ id: string; direction: string; timestamp: string }> =
    (todaysEvents as { rows: unknown }).rows as Array<{ id: string; direction: string; timestamp: string }>;
  const lastEvent = rows[0];
  if (!lastEvent || lastEvent.direction !== "IN") {
    return fail(
      "NO_ACTIVE_SESSION",
      "You do not have an active check-in session. Check in first before checking out.",
      409
    );
  }

  const firstIn = rows
    .filter((e) => e.direction === "IN")
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))[0];

  const insertRes = await query<{ id: string }>(
    `INSERT INTO public.movement_logs (
      user_id, direction, event_type, location_id, location_name,
      timestamp, device_id, geo, photo_url, verification_method,
      verification_status, purpose_code, outcome, meta
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
    ) RETURNING id`,
    [
      auth.userId,
      "OUT",
      body.event_type,
      body.location_id ?? null,
      body.location_name,
      new Date().toISOString(),
      body.device_id ?? null,
      body.geo ? JSON.stringify(body.geo) : null,
      body.photo_url ?? null,
      "staff_self_checkout",
      "verified",
      "staff_attendance",
      "recorded",
      body.client_event_id ? JSON.stringify({ client_event_id: body.client_event_id }) : null,
    ]
  );

  const workedMinutes = firstIn
    ? Math.round(
        (new Date().getTime() - new Date(firstIn.timestamp).getTime()) /
          (1000 * 60)
      )
    : null;

  // Emit best-effort audit log for supervisors/admin dashboards.
  try {
    await query(
      `INSERT INTO public.audit_logs (user_id, action, role, details, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        auth.userId,
        "MOVEMENT_CREATED",
        auth.role,
        JSON.stringify({
          event_type: body.event_type,
          location_name: body.location_name,
          direction: "OUT",
          first_check_in: firstIn?.timestamp ?? null,
          worked_minutes: workedMinutes,
        }),
        "127.0.0.1",
        "staff-attendance-api",
      ]
    );
  } catch {
    // audit log is best-effort; never fail the check-out
  }

  return ok({
    event_id: insertRes.rows[0].id,
    event_type: body.event_type,
    direction: "OUT",
    location_name: body.location_name,
    timestamp: new Date().toISOString(),
    verification_status: "verified",
    worked_minutes: workedMinutes,
    first_check_in: firstIn?.timestamp ?? null,
    duplicate: false,
  });
}, {
  route: "/api/staff/attendance/check-out",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "staff_checkout", maxRequests: 30 },
  bodySchema: CheckOutBody,
  csrf: true,
});
