// src/app/api/student/imports/validate/route.ts
// POST /api/student/imports/validate — validate student imports.
// Student/admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { log } from "@/lib/log";

async function handlePost(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    return ok({
      valid: 0,
      invalid: 0,
      errors: [],
      message: "Student import validation endpoint ready.",
    });
  } catch (err) {
    console.error("student/imports/validate POST:", err);
    return fail("INTERNAL_ERROR", "Failed to validate imports.", 500);
  }
}

export const POST = withAuthorization(handlePost, {
  requiredRole: ["student", "admin", "sysadmin"],
});
export const GET = withAuthorization(handlePost, {
  requiredRole: ["student", "admin", "sysadmin"],
});
