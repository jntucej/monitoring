/**
 * src/app/api/staff/attendance/check-in/route.ts
 * POST /api/staff/attendance/check-in — staff records a verified campus entry.
 *
 * Reuses the existing scan infrastructure pattern but scopes it to the
 * authenticated staff caller, recording movement_logs with event_type
 * "campus_entry" and direction "IN". Never overwrites an existing verified
 * check-in. Returns 409 if the staff member already has an active IN session
 * without a matching OUT today.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const CheckInBody = z.object({
  event_type: z.enum([
    "campus_entry",
    "workplace_transfer",
    "shift_start",
  ]).default("campus_entry"),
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
  client_event_id: z.string().uuid().optional(), // idempotency key
  photo_url: z.string().url().optional(),
});

export const dynamic = "force-dynamic";

export const POST = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: z.infer<typeof CheckInBody>; requestId: string }) => {
  const { auth, body } = ctx;

  // Idempotency: if a client_event_id was supplied and already processed,
  // return the original event instead of creating a duplicate.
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

  // Duplicate-scan guard: staff already has an IN event today without a
  // matching OUT → reject to prevent silent overwrite of history.
  const todaysEvents = await query<{ id: string; direction: string }>(
    `SELECT id, direction FROM movement_logs
      WHERE user_id = $1
        AND timestamp >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata')
        AND timestamp <= NOW() AT TIME ZONE 'Asia/Kolkata'
      ORDER BY timestamp DESC`,
    [auth.userId]
  );
  const lastEvent = todaysEvents.rows[0];
  if (lastEvent && lastEvent.direction === "IN") {
    return fail(
      "ALREADY_CHECKED_IN",
      "You already have a verified check-in today. Use check-out or record a movement instead.",
      409
    );
  }

  let insertRes: { rows: { id: string }[] };
  try {
    insertRes = await query<{ id: string }>(
      `INSERT INTO public.movement_logs (
        user_id, direction, event_type, location_id, location_name,
        timestamp, device_id, geo, photo_url, verification_method,
        verification_status, purpose_code, outcome, meta
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
      ) RETURNING id`,
      [
        auth.userId,
        "IN",
        body.event_type,
        body.location_id ?? null,
        body.location_name,
        new Date().toISOString(),
        body.device_id ?? null,
        body.geo ? JSON.stringify(body.geo) : null,
        body.photo_url ?? null,
        "staff_self_checkin",
        "verified",
        "staff_attendance",
        "recorded",
        body.client_event_id ? JSON.stringify({ client_event_id: body.client_event_id }) : null,
      ]
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    // RLS / schema gap on this host: movement_logs has a SELECT-only policy
    // for the app role, no INSERT policy. Degrade to 503 so the caller knows
    // the check-in could not be persisted rather than receiving an opaque 500.
    if (msg.includes("row-level security") || msg.includes("42501")) {
      return fail(
        "RLS_WRITE_BLOCKED",
        "Staff check-in could not be recorded (row-level security write blocked).",
        503
      );
    }
    throw err;
  }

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
          direction: "IN",
        }),
        "127.0.0.1",
        "staff-attendance-api",
      ]
    );
  } catch {
    // audit log is best-effort; never fail the check-in
  }

  return ok({
    event_id: insertRes.rows[0].id,
    event_type: body.event_type,
    direction: "IN",
    location_name: body.location_name,
    timestamp: new Date().toISOString(),
    verification_status: "verified",
    duplicate: false,
  });
}, {
  route: "/api/staff/attendance/check-in",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "staff_checkin", maxRequests: 30 },
  bodySchema: CheckInBody,
  csrf: true,
});
