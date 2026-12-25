// src/app/api/live-location/share/route.ts
// GET /api/live-location/share?token=... — public, no-auth. Resolves pings for
// the scope embedded in the verified share token. The token was minted by a
// caller under their own visibility rules, so this can never leak data the
// sharer wasn't allowed to see.

import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import {
  verifyLiveLocationToken,
  type LiveLocationScope,
} from "@/lib/live-location-token";

export interface LivePing {
  user_id: string;
  name: string | null;
  roll: string | null;
  role: string;
  presence_state: string | null;
  location_code: string | null;
  location_name: string | null;
  last_seen_at: string;
}

export interface ShareResponse {
  scope: "campus" | "department" | "self";
  department_code: string | null;
  pings: LivePing[];
  counts: { on_campus: number; off_campus: number; total: number };
}

async function handleGet(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const scope = verifyLiveLocationToken(token);
  if (!scope) {
    return fail("INVALID_OR_EXPIRED", "Share link is invalid or has expired", 404);
  }

  // Build the same scoped query as the authenticated /pings endpoint.
  let whereClause: string;
  let params: unknown[];
  if (scope.kind === "campus") {
    whereClause = "";
    params = [];
  } else if (scope.kind === "department") {
    whereClause = "AND u.department_id = $1::text";
    params = [scope.code];
  } else {
    whereClause = "AND u.id = $1::uuid";
    params = [scope.userId];
  }

  const { rows: pings } = await query<{
    user_id: string;
    name: string | null;
    roll: string | null;
    role: string;
    presence_state: string | null;
    location_code: string | null;
    location_name: string | null;
    last_seen_at: string;
  }>(
    `
    WITH my_scope AS (
      SELECT u.id, u.name, u.unique_id AS roll, u.role
        FROM public.users u
       WHERE u.status = 'ACTIVE'
       ${whereClause}
    ),
    presence AS (
      SELECT sp.student_id, sp.state AS p_state, sp.updated_at AS p_at
        FROM public.student_presence sp
    ),
    last_scan AS (
      SELECT m.user_id, l.location_code, m.location_name, m.timestamp
        FROM public.movement_logs m
        LEFT JOIN public.locations l ON l.id = m.location_id
       WHERE m.timestamp > now() - interval '12 hours'
    ),
    last_scan_dedup AS (
      SELECT DISTINCT ON (user_id) * FROM last_scan ORDER BY user_id, timestamp DESC
    )
    SELECT
      s.id AS user_id,
      s.name,
      s.roll,
      s.role,
      COALESCE(p.p_state, 'on_campus') AS presence_state,
      COALESCE(ls.location_code, 'ON-CAMPUS') AS location_code,
      COALESCE(ls.location_name, 'Campus') AS location_name,
      COALESCE(ls.timestamp, p.p_at, now()) AS last_seen_at
    FROM my_scope s
    LEFT JOIN presence p ON p.student_id = s.id
    LEFT JOIN last_scan_dedup ls ON ls.user_id = s.id
    ORDER BY s.name
    `,
    params
  );

  const livePings = pings.filter(
    (p) => p.presence_state !== "off_campus" && p.presence_state !== "absent"
  );
  const counts = {
    on_campus: livePings.filter(
      (p) => p.presence_state === "on_campus" || p.presence_state === "in_hostel"
    ).length,
    off_campus: pings.length - livePings.length,
    total: pings.length,
  };

  return ok({
    scope: scope.kind,
    department_code: scope.kind === "department" ? scope.code : null,
    pings: livePings,
    counts,
  } satisfies ShareResponse);
}

export const GET = handleGet;
export const dynamic = "force-dynamic";
