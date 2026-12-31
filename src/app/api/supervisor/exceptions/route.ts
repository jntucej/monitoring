import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/roles";
import { log } from "@/lib/log";

const ROLES: Role[] = ["supervisor", "principal", "admin", "sysadmin"];

/**
 * GET /api/supervisor/exceptions
 *
 * Part 11 — automated access rejections, corrected scans, and repeated
 * suspicious scans from `movement_logs` (is_correction flag + repeated
 * same-direction-within-minute patterns). NOT shift attendance.
 */
async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const date = sp.get("date") ?? new Date().toISOString().slice(0, 10);

  const { rows } = await query<{
    id: string;
    direction: string;
    location_name: string | null;
    person_name: string | null;
    person_code: string | null;
    person_role: string | null;
    timestamp: string;
    is_correction: boolean;
  }>(
    `SELECT ml.id::text, ml.direction, l.name AS location_name,
            u.name AS person_name, u.unique_id AS person_code, u.role AS person_role,
            ml.timestamp::text, ml.is_correction
       FROM public.movement_logs ml
       LEFT JOIN public.locations l ON l.id = ml.location_id
       LEFT JOIN public.users u ON u.id = ml.user_id
      WHERE ml.is_correction = TRUE
        AND ml.timestamp::date = $1::date
      ORDER BY ml.timestamp DESC
      LIMIT 500`,
    [date]
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); });

  // Repeated-scan suspects: same user, same gate, same direction within 60s.
  const { rows: repeats } = await query<{
    user_id: string;
    person_name: string | null;
    person_code: string | null;
    location_name: string | null;
    direction: string;
    window_start: string;
    scan_count: number;
  }>(
    `WITH bursts AS (
       SELECT ml.user_id, ml.location_id, ml.direction,
              MIN(ml.timestamp) AS window_start,
              COUNT(*) AS scan_count
         FROM public.movement_logs ml
        WHERE ml.timestamp::date = $1::date
        GROUP BY ml.user_id, ml.location_id, ml.direction,
                 FLOOR(EXTRACT(EPOCH FROM ml.timestamp) / 60)
        HAVING COUNT(*) > 1
     )
     SELECT b.user_id::text, u.name AS person_name, u.unique_id AS person_code,
            l.name AS location_name, b.direction, b.window_start::text,
            b.scan_count::int
       FROM bursts b
       LEFT JOIN public.users u ON u.id = b.user_id
       LEFT JOIN public.locations l ON l.id = b.location_id
      ORDER BY b.scan_count DESC, b.window_start DESC
      LIMIT 100`,
    [date]
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); });

  return ok({
    date,
    corrections: rows,
    repeatedScans: repeats,
    summary: {
      corrections: rows.length,
      repeatPatterns: repeats.length,
    },
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: ROLES });
