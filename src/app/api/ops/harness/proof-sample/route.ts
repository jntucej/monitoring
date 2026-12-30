// src/app/api/ops/harness/proof-sample/route.ts
// GET /api/ops/harness/proof-sample — harness proof sample.
// Sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    return ok({
      proofSample: {},
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("ops/harness/proof-sample GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load proof sample.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["sysadmin"],
});
