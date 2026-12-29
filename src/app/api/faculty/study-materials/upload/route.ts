/**
 * POST /api/faculty/study-materials/upload
 *
 * Multipart publish for /faculty/materials:
 *   class_id, subject_code (required), title, kind, description?, file
 *
 * Saves the file through the resource-library storage abstraction
 * (S3 or the /app/data/resources volume), inserts a study_materials row
 * whose `url` points at /api/faculty/study-materials/file?id=<row>, and
 * keeps the same class-assignment scope check as the JSON POST route:
 * the caller must teach the class they are publishing for.
 */
import { NextRequest } from "next/server";
import { randomUUID } from "crypto";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { saveResource } from "@/lib/resource-library/storage";
import { isUuid } from "@/lib/utils";
import type { AuthContext } from "@/lib/authContext";

const KINDS = new Set(["PDF", "VIDEO", "LINK", "FOLDER", "OTHER"]);

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const form = await req.formData().catch(() => null);
  if (!form) return fail("VALIDATION_ERROR", "Expected multipart/form-data", 400);

  const classId = String(form.get("class_id") ?? "").trim();
  const subjectCode = String(form.get("subject_code") ?? "").trim().toUpperCase();
  const title = String(form.get("title") ?? "").trim();
  const kind = String(form.get("kind") ?? "PDF").toUpperCase();
  const description = String(form.get("description") ?? "").trim() || null;
  const file = form.get("file");

  if (!classId || !isUuid(classId)) {
    return fail("VALIDATION_ERROR", "class_id must be a valid UUID", 400);
  }
  if (!subjectCode) return fail("VALIDATION_ERROR", "subject_code is required", 400);
  if (!title) return fail("VALIDATION_ERROR", "title is required", 400);
  if (!KINDS.has(kind)) {
    return fail("VALIDATION_ERROR", "kind must be PDF|VIDEO|LINK|FOLDER|OTHER", 400);
  }
  if (!(file instanceof globalThis.File) || file.size === 0) {
    return fail("VALIDATION_ERROR", "file is required", 400);
  }

  // Scope: caller must teach the class (class teacher or active assignment).
  const { rows: allowed } = await query<{ ok: boolean }>(
    `SELECT TRUE AS ok
       FROM public.classes c
      WHERE c.id = $1::uuid
        AND (
          c.class_teacher_id = $2
          OR EXISTS (
            SELECT 1 FROM public.faculty_assignments fa
             WHERE fa.class_id = c.id
               AND fa.faculty_id = $2
               AND fa.is_active
          )
        )
      LIMIT 1`,
    [classId, auth.userId],
  );
  if (allowed.length === 0) {
    return fail("FORBIDDEN", "You are not assigned to this class", 403);
  }

  let saved;
  try {
    saved = await saveResource({
      buffer: Buffer.from(await file.arrayBuffer()),
      mimeType: file.type || undefined,
      filename: file.name,
      uploaderId: auth.userId,
    });
  } catch (e) {
    const err = e as { code?: string; status?: number; message?: string };
    if (err.code === "FILE_TOO_LARGE") {
      return fail("FILE_TOO_LARGE", "File exceeds the 100 MB limit", 413);
    }
    if (err.code === "EMPTY_FILE") {
      return fail("EMPTY_FILE", "File is empty", 400);
    }
    return fail("UNSUPPORTED_FILE_TYPE", "Unsupported file type", 415);
  }

  const id = randomUUID();
  const url = `/api/faculty/study-materials/file?id=${id}`;

  const { rows } = await query<{
    id: string;
    class_id: string;
    faculty_id: string;
    subject_code: string | null;
    title: string;
    description: string | null;
    url: string;
    kind: string;
    created_at: string;
  }>(
    `INSERT INTO public.study_materials
       (id, class_id, faculty_id, subject_code, title, description, url, kind, storage)
     VALUES ($1, $2::uuid, $3, $4, $5, $6, $7, $8, $9::jsonb)
     RETURNING id, class_id::text AS class_id, faculty_id, subject_code,
               title, description, url, kind, created_at`,
    [
      id,
      classId,
      auth.userId,
      subjectCode,
      title,
      description,
      url,
      kind,
      JSON.stringify({
        path: saved.storagePath,
        kind: saved.storageKind,
        contentType: saved.contentType,
        extension: saved.extension,
        sizeBytes: saved.sizeBytes,
        sha256: saved.sha256,
        originalName: file.name,
      }),
    ],
  );

  return ok(rows[0], 201);
}

export const POST = withApiChain(implPost, {
  route: "/api/faculty/study-materials/upload",
  auth: "user",
  requiredRole: ["faculty", "hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "faculty-materials-upload", maxRequests: 10, windowMs: 60_000 },
});
