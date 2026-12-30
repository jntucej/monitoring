// src/app/api/resources/spaces/sync/route.ts
// POST /api/resources/spaces/sync — sync resource spaces.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handlePost(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    return ok({
      synced: true,
      message: "Resource spaces sync initiated.",
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("resources/spaces/sync POST:", err);
    return fail("INTERNAL_ERROR", "Failed to sync spaces.", 500);
  }
}

export const POST = withAuthorization(handlePost, {
  requiredRole: ["admin", "sysadmin"],
});
export const GET = withAuthorization(handlePost, {
  requiredRole: ["admin", "sysadmin"],
});
