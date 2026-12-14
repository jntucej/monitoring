import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const b = await req.json().catch(() => null);
  const latitude = Number(b?.latitude);
  const longitude = Number(b?.longitude);
  const accuracy_m = Number(b?.accuracy_m);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return ok({ ok: false, error: "latitude and longitude required" }, 400);
  }

  await query(
    `INSERT INTO public.security_guard_locations (user_id, latitude, longitude, accuracy_m, updated_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (user_id) DO UPDATE SET latitude=EXCLUDED.latitude, longitude=EXCLUDED.longitude,
       accuracy_m=EXCLUDED.accuracy_m, updated_at=NOW()`,
    [auth.userId, latitude, accuracy_m]
  );

  return ok({ ok: true });
}

export const POST = withMutationGuard(handlePost, { requiredRole: ["operator"] });
