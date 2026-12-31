import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

import type { Role } from "@/lib/roles";
import { log } from "@/lib/log";

const ROLES: Role[] = ["supervisor", "principal", "admin", "sysadmin"];

/**
 * GET /api/supervisor/location-map
 *
 * Live workforce map data (Part 7): campus location boundary points, gate
 * positions, duty posts, guard GPS observations (only real
 * security_guard_locations rows — never invented), open assistance
 * requests, and post occupancy for uncovered-post markers.
 *
 * Distinguishable location sources:
 *   - "gps"                device GPS pings (security_guard_locations)
 *   - "post_checkin"       post-based check-in (checked_in_at rows)
 *   - "manual_verify"      manual supervisor verification
 *   - "fixed_device"       fixed gate/device observation
 * A post check-in is never represented as GPS.
 */
async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const [gatesRes, postsRes, guardsRes, assistanceRes, occupancyRes] =
    await Promise.all([
      // Gate positions (locations with coordinates).
      query<{
        id: string;
        name: string;
        location_code: string | null;
        lat: number;
        lng: number;
      }>(
        `SELECT id::text, name, location_code, latitude::float8 AS lat, longitude::float8 AS lng
           FROM public.locations
          WHERE latitude IS NOT NULL AND longitude IS NOT NULL
          ORDER BY name ASC`
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); }),

      // Duty posts with coordinates.
      query<{
        id: string;
        code: string;
        name: string;
        kind: string;
        lat: number | null;
        lng: number | null;
      }>(
        `SELECT sp.id::text, sp.code, sp.name, sp.kind,
                cl.lat::float8 AS lat, cl.lng::float8 AS lng
           FROM public.security_posts sp
           LEFT JOIN public.campus_locations cl ON cl.id = sp.location_id
          WHERE sp.active = TRUE
          ORDER BY sp.code ASC`
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); }),

      // Guard GPS observations (real rows only, with staleness window).
      query<{
        operator_id: string;
        name: string;
        role: string;
        lat: number;
        lng: number;
        accuracy_m: number | null;
        source: string;
        recorded_at: string;
      }>(
        `SELECT sgl.user_id::text AS operator_id, u.name, u.role,
                sgl.latitude::float8 AS lat, sgl.longitude::float8 AS lng,
                sgl.accuracy_m::float8, 'gps' AS source, sgl.updated_at::text AS recorded_at
           FROM public.security_guard_locations sgl
           JOIN public.users u ON u.id = sgl.user_id
          WHERE sgl.updated_at > NOW() - INTERVAL '10 minutes'
          ORDER BY sgl.updated_at DESC`
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); }),

      // Open assistance requests (student/guardian dispatch).
      query<{
        id: string;
        requester_name: string | null;
        lat: number;
        lng: number;
        status: string;
        created_at: string;
      }>(
        `SELECT r.id::text, u.name AS requester_name,
                r.latitude::float8 AS lat, r.longitude::float8 AS lng,
                r.status, r.created_at::text
           FROM public.security_presence_requests r
           LEFT JOIN public.users u ON u.id = r.requester_id
          WHERE r.status IN ('open','assigned','en_route')
            AND r.created_at > NOW() - INTERVAL '24 hours'
          ORDER BY r.created_at DESC LIMIT 50`
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); }),

      // Post occupancy (which posts are uncovered → marker attention).
      query<{ post_id: string; post_code: string; post_name: string }> (
        `SELECT p.id::text AS post_id, p.code AS post_code, p.name AS post_name
           FROM public.security_posts p
          WHERE p.active = TRUE
            AND NOT EXISTS (
              SELECT 1 FROM public.shift_post_assignments spa
               WHERE spa.post_id = p.id AND spa.status = 'checked_in' AND spa.checked_out_at IS NULL
            )
          ORDER BY p.code ASC`
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); }),
    ]);

  // Merge guard GPS + assistance into one marker list, marking each source.
  const guardMarkers = guardsRes.rows.map((g) => ({
    id: `guard-${g.operator_id}`,
    type: "worker" as const,
    label: g.name,
    role: g.role,
    lat: g.lat,
    lng: g.lng,
    accuracyM: g.accuracy_m,
    source: g.source,
    recordedAt: g.recorded_at,
    stale: false,
  }));

  const assistanceMarkers = assistanceRes.rows.map((a) => ({
    id: a.id,
    type: "assistance" as const,
    label: a.requester_name ?? "Assistance request",
    status: a.status,
    lat: a.lat,
    lng: a.lng,
    source: "request" as const,
    recordedAt: a.created_at,
    stale: false,
  }));

  const nowMs = Date.now();
  const STALE_MS = 10 * 60_000;
  const allMarkers = [
    ...guardMarkers,
    ...assistanceMarkers,
  ].map((m) => ({
    ...m,
    stale:
      "recordedAt" in m && m.recordedAt
        ? nowMs - new Date(m.recordedAt).getTime() > STALE_MS
        : false,
  }));

  return ok({
    gates: gatesRes.rows,
    posts: [
      ...postsRes.rows.map((p) => ({ ...p, state: "assigned" as const })),
      // Uncovered posts are highlighted for the supervisor.
      ...occupancyRes.rows.map((p) => ({
        post_id: p.post_id,
        post_code: p.post_code,
        post_name: p.post_name,
        state: "uncovered" as const,
      })),
    ],
    markers: allMarkers,
    counts: {
      gates: gatesRes.rows.length,
      activeGuards: guardMarkers.length,
      assistanceRequests: assistanceRes.rows.length,
      uncoveredPosts: occupancyRes.rows.length,
    },
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: ROLES });
