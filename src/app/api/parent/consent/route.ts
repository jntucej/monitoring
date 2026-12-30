// src/app/api/parent/consent/route.ts
// GET /api/parent/consent — parent consent records.
// Parent role only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT id, student_id, consent_type, status, granted_at, expires_at
       FROM public.parent_consent
       WHERE parent_id = $1
       ORDER BY granted_at DESC`,
      [ctx.auth.userId]
    ).catch(() => ({ rows: [] }));

    return ok({
      consents: rows,
      count: rows.length,
    });
  } catch (err) {
    console.error("parent/consent GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load consents.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["parent"],
});
export const POST = withAuthorization(handleGet, {
  requiredRole: ["parent"],
});
