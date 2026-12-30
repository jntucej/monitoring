// src/app/api/documents/route.ts
// GET /api/documents — documents listing.
// Authenticated users only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT id, title, category, file_url, created_at
       FROM public.documents
       WHERE user_id = $1 OR is_public = true
       ORDER BY created_at DESC
       LIMIT 100`,
      [ctx.auth.userId]
    ).catch(() => ({ rows: [] }));

    return ok({
      documents: rows,
      count: rows.length,
    });
  } catch (err) {
    console.error("documents GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load documents.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student", "faculty", "admin", "sysadmin", "principal", "hod"],
});
