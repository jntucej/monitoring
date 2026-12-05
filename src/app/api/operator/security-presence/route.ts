import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  const { rows } = await query(
    `SELECT r.id, r.requester_id, u.name AS requester_name, r.latitude AS req_lat, r.longitude AS req_lng,
            r.radius_m, r.status, r.created_at,
            s.latitude AS guard_lat, s.longitude AS guard_lng
       FROM public.security_presence_requests r
       LEFT JOIN public.users u ON u.id = r.requester_id
       LEFT JOIN public.security_guard_locations s ON s.user_id = $1::uuid
      WHERE (r.assigned_guard_id = $1::uuid OR r.assigned_guard_id IS NULL)
        AND r.created_at > NOW() - INTERVAL '24 hours'
      ORDER BY r.created_at DESC`,
    [auth.userId]
  );

  const enriched = rows.map((r: any) => {
    let distance_m: number | null = null;
    let bearing: string | null = null;
    if (r.guard_lat != null && r.req_lat != null) {
      const toRad = (d: number) => (d * Math.PI) / 180;
      const R = 6371000;
      const lat1 = toRad(Number(r.guard_lat)), lon1 = toRad(Number(r.guard_lng));
      const lat2 = toRad(Number(r.req_lat)), lon2 = toRad(Number(r.req_lng));
      const dLat = lat2 - lat1, dLon = lon2 - lon1;
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
      distance_m = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
      // bearing
      const y = Math.sin(dLon) * Math.cos(lat2);
      const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
      const brng = (Math.atan2(y, x) * 180) / Math.PI;
      const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
      bearing = dirs[Math.round((((brng + 360) % 360) / 45)) % 8];
    }
    return { ...r, distance_m, bearing };
  });

  return ok({ requests: enriched });
}

export const GET = withAuthorization(handleGet, { requiredRole: ["operator", "supervisor", "admin", "sysadmin"] });
