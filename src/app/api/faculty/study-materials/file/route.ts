/**
 * GET /api/faculty/study-materials/file?id=<study_materials row>
 *
 * Streams an uploaded study material back to the requester. Authorization
 * mirrors the materials list:
 *   - admin / sysadmin / hod  → any material
 *   - faculty                 → only classes they teach
 *   - student / dean / principal → only their own class
 * Rows without a `storage` blob are link-only (external URL) and are not
 * served by this endpoint.
 */
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { getResourceBytes } from "@/lib/resource-library/storage";
import type { AuthContext } from "@/lib/authContext";

interface StorageMeta {
  path: string;
  kind: "volume" | "s3";
  contentType?: string;
  extension?: string;
  originalName?: string;
}

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const { rows: mrows } = await query<{
    id: string;
    class_id: string;
    title: string;
    storage: StorageMeta | null;
  }>(
    `SELECT id, class_id::text AS class_id, title, storage
       FROM public.study_materials
      WHERE id = $1::uuid
      LIMIT 1`,
    [id],
  );
  const row = mrows[0];
  if (!row) return fail("NOT_FOUND", "Material not found", 404);
  if (!row.storage?.path) {
    return fail("NOT_A_FILE", "This material is a link, not an uploaded file", 404);
  }

  const role = auth.role;
  if (["admin", "sysadmin", "hod", "dean", "principal"].includes(role)) {
    // full access
  } else if (role === "faculty") {
    const { rows: allowed } = await query<{ ok: boolean }>(
      `SELECT TRUE AS ok
         FROM public.classes c
        WHERE c.id = $1::uuid
          AND (
            c.class_teacher_id = $2
            OR EXISTS (
              SELECT 1 FROM public.faculty_assignments fa
               WHERE fa.class_id = c.id AND fa.faculty_id = $2 AND fa.is_active
            )
          )
        LIMIT 1`,
      [row.class_id, auth.userId],
    );
    if (allowed.length === 0) return fail("FORBIDDEN", "Not your class", 403);
  } else {
    // student (and other roles): must belong to this class.
    const { rows: allowed } = await query<{ ok: boolean }>(
      `SELECT TRUE AS ok
         FROM public.student_details sd
        WHERE sd.user_id = $2
          AND sd.class_id = $1::uuid
          AND COALESCE(sd.lifecycle_status, 'CURRENT') NOT IN ('DELETED', 'GRADUATED', 'ALUMNI')
        LIMIT 1`,
      [row.class_id, auth.userId],
    );
    if (allowed.length === 0) return fail("FORBIDDEN", "Not your class", 403);
  }

  const bytes = await getResourceBytes(row.storage.path, row.storage.kind);
  if (!bytes) return fail("NOT_FOUND", "File not available", 404);

  const safeTitle = row.title.replace(/[^\w.-]+/g, "_").slice(0, 100) || "material";
  const ext = row.storage.extension ? `.${row.storage.extension}` : "";
  const filename = row.storage.originalName?.replace(/[\\/:*?"<>|]/g, "_") || `${safeTitle}${ext}`;

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": row.storage.contentType ?? "application/octet-stream",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(filename)}"`,
      "Content-Length": String(bytes.length),
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/faculty/study-materials/file",
  auth: "user",
  requiredRole: ["student", "faculty", "hod", "dean", "principal", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "faculty-materials-file", maxRequests: 60, windowMs: 60_000 },
});
