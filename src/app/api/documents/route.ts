// src/app/api/documents/route.ts
// GET /api/documents — the caller's uploaded documents.
// Reads public.documents real columns (uploaded_by/filename/created_at);
// returns ok([{ name, uploadedAt, mimeType, sizeBytes }]) so profile
// DocumentsSection can render the list directly.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{
      id: string;
      filename: string;
      mime_type: string;
      size_bytes: string;
      created_at: string;
    }>(
      `SELECT id, filename, mime_type, size_bytes, created_at
         FROM public.documents
        WHERE uploaded_by = $1::text
        ORDER BY created_at DESC
        LIMIT 100`,
      [ctx.auth.userId],
    );

    return ok(
      rows.map((r) => ({
        id: r.id,
        name: r.filename,
        uploadedAt: r.created_at,
        mimeType: r.mime_type,
        sizeBytes: Number(r.size_bytes) || 0,
      })),
    );
  } catch (err) {
    console.error("documents GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load documents.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student", "faculty", "admin", "sysadmin", "principal", "hod", "parent", "guardian"],
});
