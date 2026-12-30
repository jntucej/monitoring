// src/app/api/dev/app-map/route.ts
// GET /api/dev/app-map — dev app map (component/page inventory).
// Dev/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    return ok({
      appMap: {},
      bust: _req.nextUrl.searchParams.get("bust") ?? null,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("dev/app-map GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load app map.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["sysadmin"],
});
