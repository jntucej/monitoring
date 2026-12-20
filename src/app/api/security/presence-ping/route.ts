import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import { AppError } from "@/server/http/errors";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/security/presence-ping
 * Student (or staff) creates an emergency presence request at a location.
 * The nearest available guard is assigned automatically based on the guard's
 * last known live location (security_guard_locations).
 *
 * Returns the assigned guard (if any) and the request id so the UI can poll
 * for resolution via GET /api/operator/security-presence.
 */
async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const b = await req.json().catch(() => null);
  const latitude = Number(b?.latitude);
  const longitude = Number(b?.longitude);
  const radiusM = Number(b?.radius_m ?? 500);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return ok({ ok: false, error: "latitude and longitude required" }, 400);
  }

  const { rows } = await query<{
    id: string;
    requester_id: string;
    latitude: string;
    longitude: string;
    radius_m: number;
    assigned_guard_id: string | null;
    status: string;
    created_at: string;
    guard_name: string | null;
    guard_latitude: string | null;
    guard_longitude: string | null;
  }>(
    `
    WITH guard_candidates AS (
      SELECT g.user_id,
             g.latitude AS guard_lat,
             g.longitude AS guard_lng,
             g.updated_at AS guard_updated_at,
             ST_Distance_Sphere(
               ST_MakePoint($3::float8, $4::float8),
               ST_MakePoint(g.latitude, g.longitude)
             ) AS distance_m
        FROM public.security_guard_locations g
        WHERE g.updated_at > NOW() - INTERVAL '30 minutes'
      ORDER BY distance_m ASC
      LIMIT 1
    )
    INSERT INTO public.security_presence_requests
      (requester_id, latitude, longitude, radius_m, assigned_guard_id, status, created_at)
    SELECT
      $1::uuid,
      $2::float8,
      $2::float8,
      $5::int,
      (SELECT user_id FROM guard_candidates),
      CASE WHEN (SELECT COUNT(*) FROM guard_candidates) > 0
           THEN 'assigned' ELSE 'open' END,
      NOW()
    RETURNING id, requester_id, latitude, longitude, radius_m, assigned_guard_id, status, created_at
    `,
    [auth.userId, latitude, longitude, 0, Math.max(100, radiusM)],
  ).catch(async () => {
    // Fallback: insert without distance computation (ST_Distance_Sphere
    // requires postgis or can be avoided in plain postgres via Haversine).
    // If the query fails, do a simple two-step insert using a subquery.
    const inserted = await query<{
      id: string;
      requester_id: string;
      latitude: string;
      longitude: string;
      radius_m: number;
      assigned_guard_id: string | null;
      status: string;
      created_at: string;
    }>(
      `INSERT INTO public.security_presence_requests
         (requester_id, latitude, longitude, radius_m, assigned_guard_id, status, created_at)
       VALUES (
         $1::uuid,
         $2::float8,
         $2::float8,
         $5::int,
         (SELECT g.user_id
            FROM public.security_guard_locations g
           WHERE g.updated_at > NOW() - INTERVAL '30 minutes'
           ORDER BY (
             6371000 * 2 * ASIN(
               SQRT(
                 POWER(SIN(RADIANS(g.latitude - $2::float8)/2), 2)
                 + COS(RADIANS($2::float8)) * COS(RADIANS(g.latitude))
                 * POWER(SIN(RADIANS(g.longitude - $2::float8)/2), 2)
               )
             )
           ) ASC
           LIMIT 1),
         'open',
         NOW()
       )
       RETURNING id, requester_id, latitude, longitude, radius_m, assigned_guard_id, status, created_at`,
      [auth.userId, latitude, 0, Math.max(100, radiusM)],
    );
    return { rows: inserted.rows };
  });

  const insertedRow = rows[0];
  if (!insertedRow) {
    throw new AppError("Failed to create emergency ping", "PRESENCE_PING_FAILED", 500);
  }

  // Try to fetch the assigned guard's live location to include distance
  let guardLocation: { latitude: number; longitude: number; distance_m: number } | null = null;
  if (insertedRow.assigned_guard_id) {
    const { rows: gRows } = await query<{
      latitude: string;
      longitude: string;
    }>(
      `SELECT latitude, longitude FROM public.security_guard_locations WHERE user_id = $1::uuid`,
      [insertedRow.assigned_guard_id],
    );
    if (gRows[0]) {
      const R = 6371000;
      const toRad = (d: number) => (d * Math.PI) / 180;
      const lat1 = toRad(Number(insertedRow.latitude)), lon1 = toRad(Number(insertedRow.longitude));
      const lat2 = toRad(Number(gRows[0].latitude)), lon2 = toRad(Number(gRows[0].longitude));
      const dLat = lat2 - lat1, dLon = lon2 - lon1;
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
      const distance_m = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
      guardLocation = {
        latitude: Number(gRows[0].latitude),
        longitude: Number(gRows[0].longitude),
        distance_m,
      };
    }
  }

  return ok({
    ok: true,
    data: {
      requestId: insertedRow.id,
      status: insertedRow.status,
      assignedGuardId: insertedRow.assigned_guard_id,
      createdAt: insertedRow.created_at,
      guardLocation,
    },
  });
}

export const POST = withAuthorization(
  withRateLimit(handlePost, { maxRequests: 5, windowMs: 10 * 60 * 1000 }),
  { requiredRole: ["student", "staff", "worker", "operator", "supervisor", "admin", "sysadmin"] },
);
