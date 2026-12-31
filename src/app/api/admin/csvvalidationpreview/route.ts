// src/app/api/admin/csvvalidationpreview/route.ts
// GET /api/admin/csvvalidationpreview — latest CSV/import validation summary.
// Reads the real staging tables (import_batches / identity_import_batches).

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{
      id: string;
      batch_code: string | null;
      source_filename: string | null;
      total_rows: number;
      valid_rows: number;
      warning_rows: number;
      error_rows: number;
      status: string;
      error_detail: unknown;
      created_at: string;
    }>(
      `SELECT id::text AS id, batch_code, source_filename,
              COALESCE(total_rows, 0)::int AS total_rows,
              COALESCE(valid_rows, 0)::int AS valid_rows,
              COALESCE(warning_rows, 0)::int AS warning_rows,
              COALESCE(error_rows, 0)::int AS error_rows,
              status, error_detail, created_at
         FROM public.import_batches
        ORDER BY created_at DESC
        LIMIT 1`,
    );

    const latest = rows[0] ?? null;
    const identity = await query<{
      file_name: string | null;
      total_rows: number;
      created_count: number;
      rejected_count: number;
      status: string;
      created_at: string;
    }>(
      `SELECT file_name, COALESCE(total_rows, 0)::int AS total_rows,
              COALESCE(created_count, 0)::int AS created_count,
              COALESCE(rejected_count, 0)::int AS rejected_count,
              status, created_at
         FROM public.identity_import_batches
        ORDER BY created_at DESC
        LIMIT 1`,
    );

    return ok({
      totalRows: latest ? Number(latest.total_rows) : 0,
      valid: latest ? Number(latest.valid_rows) : 0,
      invalid: latest ? Number(latest.error_rows) : 0,
      warnings: latest ? Number(latest.warning_rows) : 0,
      errors: Array.isArray(latest?.error_detail) ? latest?.error_detail : [],
      batch: latest
        ? {
            id: latest.id,
            batchCode: latest.batch_code,
            sourceFilename: latest.source_filename,
            status: latest.status,
            createdAt: latest.created_at,
          }
        : null,
      identityLatest: identity.rows[0] ?? null,
    });
  } catch (err) {
    console.error("admin/csvvalidationpreview GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load CSV validation preview.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
