// src/app/api/admin/imports/documents/validate/route.ts
// POST /api/admin/imports/documents/validate — validate imported documents.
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
      valid: 0,
      invalid: 0,
      errors: [],
      message: "Document validation endpoint ready.",
    });
  } catch (err) {
    console.error("admin/imports/documents/validate POST:", err);
    return fail("INTERNAL_ERROR", "Failed to validate documents.", 500);
  }
}

export const POST = withAuthorization(handlePost, {
  requiredRole: ["admin", "sysadmin"],
});
export const GET = withAuthorization(handlePost, {
  requiredRole: ["admin", "sysadmin"],
});
