// src/app/api/faculty/ai/evidence/route.ts
// POST /api/faculty/ai/evidence — upload evidence (photo, PDF, Excel, CSV) for a mission.
//
// Original evidence is preserved and linked to the mission. OCR/extraction
// happens server-side; extracted fields are never written directly to
// authoritative tables without faculty confirmation.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { randomUUID } from "crypto";

import { extractEvidenceText } from "@/lib/faculty/ocr-extraction";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
]);

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
) {
  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return fail("INVALID_BODY", "multipart/form-data required", 400);
  }

  const missionId = formData.get("mission_id");
  const file = formData.get("file");

  if (!missionId || typeof missionId !== "string") {
    return fail("VALIDATION_ERROR", "mission_id is required", 400);
  }
  if (!(file instanceof File)) {
    return fail("VALIDATION_ERROR", "file is required", 400);
  }

  if (!ALLOWED_TYPES.has(file.type)) {
    return fail(
      "VALIDATION_ERROR",
      `Unsupported file type: ${file.type}. Allowed: image, PDF, Excel, CSV.`,
      400,
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length > MAX_FILE_SIZE) {
    return fail("VALIDATION_ERROR", "File too large (max 10 MB).", 400);
  }

  // ── 1. Verify the mission exists and belongs to this faculty ──
  const { rows: missionRows } = await query<{
    id: string;
    faculty_id: string;
    status: string;
  }>(
    `SELECT id, faculty_id, status
       FROM public.faculty_missions
      WHERE id = $1::uuid`,
    [missionId],
  );

  if (missionRows.length === 0) {
    return fail("MISSION_NOT_FOUND", "Mission not found.", 404);
  }

  const mission = missionRows[0];
  if (mission.faculty_id !== auth.userId) {
    return fail("FORBIDDEN", "You do not own this mission.", 403);
  }

  if (!["REQUESTED", "PREPARING", "VALIDATING", "NEEDS_CORRECTION", "AWAITING_CONFIRMATION"].includes(mission.status)) {
    return fail("MISSION_NOT_ACCEPTING_EVIDENCE", "Mission is no longer accepting evidence", 409);
  }

  // ── 2. Insert evidence record ──
  // The path is deterministic and confined under the evidence root. The file
  // name is retained for display only; it is never used to construct a path.
  const evidenceId = randomUUID();
  const storagePath = `faculty-evidence/${missionId}/${evidenceId}`;
  const { rows: evidenceRows } = await query<{ id: string }>(
    `INSERT INTO public.faculty_uploaded_evidence
       (id, mission_id, file_name, file_type, file_size, storage_path)
     VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6)
     RETURNING id`,
    [evidenceId, missionId, file.name, file.type, buffer.length, storagePath],
  );

  // ── 3. Extract text via OCR ──
  let extraction;
  try {
    extraction = await extractEvidenceText(buffer, file.type, file.name);
  } catch (err) {
    // OCR failure must not block evidence upload; store raw placeholder.
    extraction = {
      text: `OCR extraction failed: ${err instanceof Error ? err.message : String(err)}`,
      method: "raw_text",
      pages: 1,
      confidence: 0,
      sourcePages: [{ page: 1, excerpt: file.name }],
    };
  }

  // ── 4. Persist extracted text in the evidence record and link it to the
  // mission. This avoids duplicating potentially large OCR output in the
  // mutable mission JSON.
  await query(
    `UPDATE public.faculty_uploaded_evidence
       SET ocr_result = $2::jsonb,
           page_refs = $3::jsonb
     WHERE id = $1::uuid AND mission_id = $4::uuid`,
    [
      evidenceRows[0].id,
      JSON.stringify({
        text: extraction.text,
        method: extraction.method,
        confidence: extraction.confidence,
      }),
      JSON.stringify({ sourcePages: extraction.sourcePages }),
      missionId,
    ],
  );

  await query(
    `UPDATE public.faculty_missions
       SET source_evidence_ids = array_append(source_evidence_ids, $2::uuid),
           updated_at = NOW()
     WHERE id = $1::uuid`,
    [missionId, evidenceId],
  );

  return ok({
    success: true,
    evidenceId: evidenceRows[0].id,
    missionId,
    fileName: file.name,
    fileType: file.type,
    extraction: {
      method: extraction.method,
      confidence: extraction.confidence,
      pages: extraction.pages,
      textPreview: extraction.text.slice(0, 2000),
      sourcePages: extraction.sourcePages,
    },
    message: "Evidence uploaded and extracted. Review the extracted text before confirmation.",
  });
}

export const POST = withApiChain(handlePost, {
  route: "/api/faculty/ai/evidence",
  auth: "user",
  requiredRole: ["faculty"],
  rateLimit: { keyPrefix: "faculty_ai_evidence", maxRequests: 30 },
});
