import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const b = await req.json().catch(() => null);
  const latitude = Number(b?.latitude);
  const longitude = Number(b?.longitude);
  const radius_m = Number(b?.radius_m ?? 500);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return ok({ ok: false, error: "latitude and longitude required" }, 400);
  }

  // Find nearest active guard within radius (Haversine approx)
  const { rows } = await query<{ id: string; name: string; distance_m: number }>(
    `SELECT u.id, u.name,
       (6371000 * acos(cos(radians($1))*cos(radians(s.latitude))*cos(radians(s.longitude)-radians($2))
        + sin(radians($1))*sin(radians(s.latitude)))) AS distance_m
     FROM public.security_guard_locations s
     JOIN public.users u ON u.id = s.user_id
     WHERE s.updated_at > NOW() - INTERVAL '5 minutes'
       AND (6371000 * acos(cos(radians($1))*cos(radians(s.latitude))*cos(radians(s.longitude)-radians($2))
        + sin(radians($1))*sin(radians(s.latitude)))) <= $3
     ORDER BY distance_m ASC
     LIMIT 1`,
    [latitude, longitude, radius_m]
  );

  const guard = rows[0] ?? null;

  const { rows: inserted } = await query<{ id: string }>(
    `INSERT INTO public.security_presence_requests (requester_id, latitude, longitude, radius_m, assigned_guard_id, status)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [auth.userId, latitude, longitude, radius_m, guard?.id ?? null, guard ? "assigned" : "open"]
  );

  return ok({ ok: true, request_id: inserted[0].id, assigned_guard: guard });
}

export const POST = withMutationGuard(handlePost, { requiredRole: ["student"] });
