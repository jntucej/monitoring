// src/app/api/admin/sessions/geo/route.ts
// GET /api/admin/sessions/geo?ip=203.0.113.10
//
// Lazy reverse-geolocation for the Active Sessions "Location details" drawer.
// The session list never blocks on an external provider; only a deliberate
// operator click hits this route. Resolution + caching live in
// src/lib/session-geo.ts and are shared with the background heartbeat.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { resolveIpLocation } from "@/lib/session-geo";

export const GET = withApiChain(
  async (req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> => {
    const ip = (new URL(req.url).searchParams.get("ip") ?? "").trim();

    if (!ip) {
      return fail("VALIDATION_ERROR", "ip query parameter is required.", 400);
    }
    // Accept IPv4 / IPv6-shaped strings only. The IP is encodeURIComponent-ed
    // into both provider URLs, so this is a shape guard, not a URL guard.
    if (!/^[0-9a-fA-F:.]{3,45}$/.test(ip)) {
      return fail("VALIDATION_ERROR", "ip must be an IPv4 or IPv6 address.", 400);
    }

    return ok(await resolveIpLocation(ip));
  },
  {
    route: "/api/admin/sessions/geo",
    auth: "user",
    requiredRole: ["sysadmin", "admin"],
    rateLimit: { keyPrefix: "session_geo", maxRequests: 40 },
  },
);
