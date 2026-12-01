// src/app/api/admin/sessions/locations/route.ts
// GET /api/admin/sessions/locations — session footprint grouped by client IP.
//
// One row per IP with the number of live sessions / users, last seen, sample
// user names, and any cached geolocation. The Active Sessions console uses
// this for its "Where are they signing in from?" panel and can resolve an
// uncached IP through GET /api/admin/sessions/geo?ip=...

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

interface LocationRow {
  ip_address: string;
  sessions: number;
  users: number;
  last_seen: string | null;
  sample_users: string[] | null;
  user_agent: string | null;
  location: unknown;
  first_seen: string | null;
}

export const GET = withApiChain(
  async (_req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> => {
    try {
      const { rows } = await query<LocationRow>(
        `WITH live AS (
           SELECT s.id, s.user_id, s.last_seen_at, s.created_at, s.user_agent,
                  -- Same fallback the session roster uses: historical rows have
                  -- no ip_address, so borrow the user's most recent audit IP.
                  COALESCE(
                    NULLIF(s.ip_address, ''),
                    (
                      SELECT al.ip_address
                        FROM audit_logs al
                       WHERE al.user_id = s.user_id
                         AND al.ip_address IS NOT NULL
                       ORDER BY al.timestamp DESC
                       LIMIT 1
                    ),
                    'unknown'
                  ) AS ip_address,
                  to_jsonb(s) -> 'location' AS location
             FROM sessions s
            WHERE s.revoked_at IS NULL
              AND s.expires_at > NOW()
         )
         SELECT l.ip_address,
                COUNT(*)::int AS sessions,
                COUNT(DISTINCT l.user_id)::int AS users,
                MAX(l.last_seen_at) AS last_seen,
                MIN(l.created_at) AS first_seen,
                MAX(l.user_agent) AS user_agent,
                (array_agg(DISTINCT u.name))[1:3] AS sample_users,
                -- MAX(jsonb) does not exist in Postgres; take any non-null
                -- cached geolocation for the IP instead.
                (array_agg(l.location) FILTER (WHERE l.location IS NOT NULL))[1] AS location
           FROM live l
           JOIN users u ON u.id = l.user_id
          GROUP BY l.ip_address
          ORDER BY sessions DESC, last_seen DESC NULLS LAST
          LIMIT 200`,
      ).catch((err) => {
        console.error("admin/sessions/locations query error:", err);
        return { rows: [] as LocationRow[] };
      });

      const resolved = rows.filter(
        (r) =>
          r.location != null &&
          typeof r.location === "object" &&
          (r.location as { lat?: unknown }).lat != null,
      ).length;

      return ok({
        locations: rows,
        summary: {
          uniqueIps: rows.filter((r) => r.ip_address !== "unknown").length,
          unknownIps: rows.filter((r) => r.ip_address === "unknown").length,
          resolved,
          unresolved: rows.length - resolved,
          totalSessions: rows.reduce((sum, r) => sum + Number(r.sessions ?? 0), 0),
          totalUsers: rows.reduce((sum, r) => sum + Number(r.users ?? 0), 0),
          generatedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      console.error("admin/sessions/locations GET error:", err);
      return fail("INTERNAL_ERROR", "Failed to load session locations.", 500);
    }
  },
  {
    route: "/api/admin/sessions/locations",
    auth: "user",
    requiredRole: ["sysadmin", "admin"],
    rateLimit: { keyPrefix: "session_locations", maxRequests: 60 },
  },
);
