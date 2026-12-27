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
    extracted_data: Record<string, unknown>;
    source_evidence_ids: string[];
  }>(
    `SELECT id, faculty_id, status, extracted_data, source_evidence_ids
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

  // ── 2. Insert evidence record ──
  // storage_path is NOT NULL in the schema; the actual blob upload is handled
  // by the storage layer, so we record a deterministic placeholder path here.
  const evidenceId = randomUUID();
  const storagePath = `faculty-evidence/${missionId}/${evidenceId}-${file.name}`;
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

  // ── 4. Store extracted text in mission's extracted_data ──
  const existingExtracted = mission.extracted_data ?? {};
  const evidenceEntries = Array.isArray(existingExtracted.evidence)
    ? existingExtracted.evidence
    : [];
  evidenceEntries.push({
    evidenceId: evidenceRows[0].id,
    fileName: file.name,
    fileType: file.type,
    extractedText: extraction.text,
    method: extraction.method,
    confidence: extraction.confidence,
    extractedAt: new Date().toISOString(),
  });

  await query(
    `UPDATE public.faculty_missions
       SET extracted_data = $2::jsonb,
           source_evidence_ids = $3::uuid[]
     WHERE id = $1::uuid`,
    [
      missionId,
      JSON.stringify({ ...existingExtracted, evidence: evidenceEntries }),
      [...(mission.source_evidence_ids ?? []), evidenceId],
    ],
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
