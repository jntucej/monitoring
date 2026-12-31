// src/app/api/principal/accreditation/export/route.ts
// GET /api/principal/accreditation/export — accreditation compliance snapshot
// derived from real tables (documents, decisions, audit_events) since no
// accreditation_records table exists. Principal only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const [documents, documentStatus, decisions, auditCounts] = await Promise.all([
      query<{
        id: string;
        filename: string;
        mime_type: string;
        status: string;
        created_at: string;
      }>(
        `SELECT id, filename, mime_type, status, created_at
           FROM public.documents
          ORDER BY created_at DESC
          LIMIT 100`,
      ),
      query<{ status: string; count: string }>(
        `SELECT status, COUNT(*)::text AS count
           FROM public.documents
          GROUP BY status`,
      ),
      query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM public.decisions`,
      ),
      query<{ action: string; count: string }>(
        `SELECT action, COUNT(*)::text AS count
           FROM public.audit_events
          GROUP BY action
          ORDER BY COUNT(*) DESC
          LIMIT 25`,
      ),
    ]);

    const statusCounts = documentStatus.rows.reduce<Record<string, number>>((acc, row) => {
      acc[row.status] = Number(row.count);
      return acc;
    }, {});

    const records = documents.rows.map((d) => ({
      id: d.id,
      kind: "document",
      title: d.filename,
      mimeType: d.mime_type,
      status: d.status,
      createdAt: d.created_at,
    }));

    return ok({
      records,
      count: records.length,
      exportedAt: new Date().toISOString(),
      summary: {
        documents: documents.rows.length,
        documentStatus: statusCounts,
        decisions: Number(decisions.rows[0]?.count ?? 0),
        auditEvents: auditCounts.rows.map((r) => ({ action: r.action, count: Number(r.count) })),
      },
    });
  } catch (err) {
    console.error("principal/accreditation/export GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load accreditation data.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});
