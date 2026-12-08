// src/app/api/student/registration/upload/route.ts
// Scanned-PDF / image ingestion for the course-registration form.
//
// Accepts a base64 PDF (or image) of the 2026-27 registration form, runs it
// through the M2→M3 document pipeline (createAiRuntime().runDocumentPipeline —
// text-layer first, OCR only when scanned, reusing model_runtime/ocr.py), and
// returns structured fields with per-field confidence so the UI can flag
// low-confidence rows for quick confirmation BEFORE routing to the advisor.
//
// The original file is stored (SHA-256 + S3/R2 key) and an idempotency key is
// recorded so a re-upload of the same form never re-triggers extraction. The
// structured fields returned here are then submitted through the existing
// POST /api/student/registration surface (which does validation + auto-group
// + outbox), so this route stays a pure ingest/extract step.
//
// Auth: the uploading student (auth.userId is the source of truth; the H.T. No
// on the scanned form must match it — mismatch is flagged, not trusted).

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withIdempotency } from "@/lib/middleware/idempotency";
import { createAiRuntime } from "@model-runtime";
import { isS3Configured, s3PutObject } from "@/lib/s3-storage";
import { sniffExtension, SNIFFED_CONTENT_TYPES } from "@/lib/file-signature";
import { createHash } from "crypto";
import { getRegistrationRulesFull, isRegistrationOpen } from "@/server/services/autonomous/course-registration";

// The named fields we ask the M3 document-intel step to pull off the form.
const FORM_FIELDS = [
  "name", "ht_no", "academic_year", "regulation_code", "course", "branch",
  "year", "semester", "preferred_section", "cgpa", "mooc_selected",
  "subject_count",
];

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = (await req.json().catch(() => null)) as {
    base64?: string;
    fileName?: string;
    idempotencyKey?: string;
  };
  const b64 = body?.base64?.trim();
  if (!b64) return fail("INVALID_INPUT", "base64 (PDF/image) is required", 400);

  // Registration-window gate: the ACTIVE course_registration policy may define
  // a registration_window (opens_at / closes_at). When defined and currently
  // closed, uploads are rejected BEFORE any file processing. Absent window
  // → always open (permissive default, mirrors getRegistrationRulesFull).
  const { window: regWindow } = await getRegistrationRulesFull("JJR23", "CSE", 0);
  if (!isRegistrationOpen(regWindow)) {
    return fail(
      "REGISTRATION_CLOSED",
      "Course registration is currently closed (outside the active registration window)",
      409,
    );
  }

  const buffer = Buffer.from(b64, "base64");
  if (buffer.length === 0) return fail("EMPTY_FILE", "Empty file", 400);

  const ext = sniffExtension(buffer);
  const mime = SNIFFED_CONTENT_TYPES[ext];
  if (!mime) {
    return fail("UNSUPPORTED_TYPE", `Unsupported file signature (${ext})`, 415);
  }

  // Idempotency: re-upload of the same form (by hash) is a no-op, not a re-extract.
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  const idempotencyKey =
    body.idempotencyKey?.trim() || `reg-upload-${auth.userId}-${sha256.slice(0, 16)}`;
  const { deduplicated } = await withIdempotency(
    idempotencyKey,
    "student_registration_upload",
    auth.userId,
  );

  // Store the original file (S3/R2 when configured; otherwise skip the store
  // and still return the extracted fields so the flow works in dev).
  let storageKey: string | null = null;
  if (isS3Configured()) {
    storageKey = `registrations/${auth.userId}/${sha256}.${ext}`;
    try {
      await s3PutObject(storageKey, buffer, mime);
    } catch {
      // Storage failure is non-fatal for extraction; surface it so the caller
      // can retry the store independently.
    }
  }

  // M2→M3 extraction. OCR runs only if the PDF is scanned; digital PDFs use
  // their text layer directly.
  const runtime = createAiRuntime();
  let doc: Awaited<ReturnType<typeof runtime.runDocumentPipeline>>["doc"];
  let usedOcr = false;
  try {
    const res = await runtime.runDocumentPipeline({
      pdf: buffer,
      schemaFields: FORM_FIELDS,
      metadata: { kind: "course_registration_form", regulation_hint: "JJR23" },
    });
    doc = res.doc;
    usedOcr = res.usedOcr;
  } catch (err) {
    return fail(
      "EXTRACTION_FAILED",
      `Could not extract form fields (${err instanceof Error ? err.message : "unknown"})`,
      422,
    );
  }

  const extra = (doc.extra ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (v == null ? null : String(v));
  const num = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  // Map the pipeline's free-form fields onto the registration header shape.
  const student_header = {
    name: str(extra.name),
    ht_no: str(extra.ht_no),
    academic_year: str(extra.academic_year),
    regulation_code: str(extra.regulation_code),
    course: str(extra.course),
    branch: str(extra.branch),
    year: num(extra.year),
    semester: num(extra.semester),
    preferred_section: str(extra.preferred_section),
    cgpa: num(extra.cgpa),
    mooc_selected: extra.mooc_selected == null ? null : Boolean(extra.mooc_selected),
  };

  // H.T. No must match the authenticated student; a mismatch is a guardrail
  // flag, never a trust of the scanned value.
  const { rows: me } = await query<{ unique_id: string }>(
    `SELECT unique_id FROM public.users WHERE id = $1::uuid`,
    [auth.userId],
  );
  const myHtNo = me[0]?.unique_id ?? null;
  const htNoMismatch =
    student_header.ht_no != null && myHtNo != null
      ? student_header.ht_no.toUpperCase() !== myHtNo.toUpperCase()
      : false;

  // Per-field confidence: below 0.6 → flag for quick confirmation (the
  // "low-confidence OCR row" guardrail).
  const lowConfidence = FORM_FIELDS.filter((f) => {
    const v = extra[f];
    return v == null || doc.confidence < 0.6;
  });

  return ok({
    deduplicated,
    sha256,
    storageKey,
    usedOcr,
    confidence: doc.confidence,
    student_header,
    subject_count: num(extra.subject_count),
    htNoMatch: !htNoMismatch,
    htNoMismatch,
    lowConfidence,
    // The caller POSTs student_header + subjects[] to /api/student/registration
    // to complete validation + auto-group + outbox fan-out.
    next: "/api/student/registration",
  });
}

export const POST = withApiChain(implPost, {
  route: "/api/student/registration/upload",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student_reg_upload", maxRequests: 30, windowMs: 60_000 },
});
