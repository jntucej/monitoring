// /api/tpo/drives/[id]/documents/route.ts
import { mkdtemp, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";
import { RAG } from "@/lib/rag/config";
import { extractPdfText, normalizeText, findSourcePages } from "@/lib/tpo/ocr";
import { validateExtraction } from "@/lib/tpo/extraction-validation";

async function implPost(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const { auth, body } = ctx as { auth: AuthContext; body: any };
  const driveId = body?.drive_id;
  const fileName = body?.file_name;
  const fileUrl = body?.file_url;
  const fileData = body?.file_data; // base64 of PDF bytes (client upload path)
  const fileType = body?.file_type ?? null;
  const fileSize = body?.file_size_bytes ?? null;
  if (!driveId || !fileName) return fail("VALIDATION_ERROR", "drive_id, file_name required", 400);
  if (!fileUrl && !fileData) return fail("VALIDATION_ERROR", "file_url or file_data required", 400);

  // File validation: must be PDF and not absurdly large
  if (!/\.pdf$/i.test(fileName)) return fail("VALIDATION_ERROR", "only PDF files accepted", 400);
  if (fileSize && fileSize > 20 * 1024 * 1024) return fail("VALIDATION_ERROR", "file too large (max 20MB)", 400);

  const doc = await query<{ id: string }>(
    `INSERT INTO public.tpo_placement_documents (drive_id, file_name, file_url, file_type, file_size_bytes, uploaded_by)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [driveId, fileName, fileUrl ?? null, "application/pdf", fileSize, auth.userId]
  );
  const docId = doc.rows[0].id;

  // Write the PDF to a temp file for the host OCR pipeline (pdftotext/tesseract need a path).
  let tmpPath: string | null = null;
  let tmpDir: string | null = null;
  if (fileData) {
    tmpDir = await mkdtemp(join(tmpdir(), "tpo-doc-"));
    tmpPath = join(tmpDir, fileName);
    await writeFile(tmpPath, Buffer.from(fileData, "base64"));
  }
  const sourcePath = tmpPath ?? fileUrl!;

  // Pipeline: OCR/text extraction → AI structured extraction → schema validation
  try {
    // 1) OCR / text extraction (existing host infra)
    let text = "";
    let method: "pdf_text" | "ocr_scanned" = "pdf_text";
    let ocrConfidence = 1;
    try {
      const res = await extractPdfText(sourcePath);
      text = res.text;
      method = res.method;
      ocrConfidence = res.confidence;
    } catch (e) {
      // fall back to fetching as text (e.g. hosted HTML/text)
      const r = await fetch(sourcePath);
      text = (await r.text()).slice(0, 50000);
      method = "pdf_text";
      ocrConfidence = 0.9;
    } finally {
      if (tmpDir) await rm(tmpDir, { recursive: true, force: true });
    }

    // Text normalization stage (spec 4.1)
    const normalized = normalizeText(text);

    // 2) AI structured extraction (local RAG LLM)
    const extracted = await extractCircularAI(normalized);

    // 3) Validation: schema, missing/ambiguous/contradiction, date
    const v = validateExtraction(extracted, { method, ocrConfidence });

    // Source-page references: where each key field appears in the document
    const sourcePages: Record<string, { page: number; excerpt: string }[]> = {};
    for (const key of ["company_name", "job_title", "minimum_cgpa", "application_deadline", "application_url", "eligible_branches"]) {
      if (extracted[key]) {
        const refs = findSourcePages(normalized, String(extracted[key]));
        if (refs.length > 0) sourcePages[key] = refs;
      }
    }

    await query(
      `INSERT INTO public.tpo_circular_extractions
         (document_id, raw_text, extracted_json, field_confidence, missing_fields, ambiguous_fields, contradictions, status, ocr_confidence, needs_human_review, source_pages)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        docId,
        normalized.slice(0, 50000),
        JSON.stringify(extracted),
        JSON.stringify(v.confidence),
        v.missing,
        v.ambiguous,
        v.contradictions,
        v.reviewRequired ? "REVIEW_REQUIRED" : "EXTRACTED",
        ocrConfidence,
        v.reviewRequired,
        JSON.stringify(sourcePages),
      ]
    );

    // 4) If validation passed and not review-required, generate eligibility rules
    if (v.valid && !v.reviewRequired) {
      const drive = await query<{ id: string }>(`SELECT id FROM public.tpo_placement_drives WHERE id = $1`, [driveId]);
      if (drive.rows.length > 0) {
        const rules = {
          eligible_batches: extracted.eligible_batches ?? [],
          eligible_departments: [], // from drive if set, else leave for officer
          eligible_branches: extracted.eligible_branches ?? [],
          min_cgpa: extracted.minimum_cgpa ?? null,
          active_backlogs_allowed: extracted.active_backlogs_allowed ?? false,
          historical_backlogs_allowed: extracted.historical_backlogs_allowed ?? true,
          education_gap_allowed: extracted.education_gap_allowed ?? true,
        };
        await query(
          `INSERT INTO public.tpo_eligibility_rule_sets (drive_id, version, rules, created_by)
           SELECT $1, COALESCE(MAX(version),0)+1, $2, $3 FROM public.tpo_eligibility_rule_sets WHERE drive_id = $1
           ON CONFLICT (drive_id, version) DO UPDATE SET rules = EXCLUDED.rules`,
          [driveId, JSON.stringify(rules), auth.userId]
        );
      }
    }
  } catch (e) {
    await query(`INSERT INTO public.tpo_circular_extractions (document_id, status, needs_human_review) VALUES ($1,'PENDING',TRUE)`, [docId]);
  }

  await recordMutationAudit({ actorId: auth.userId, roleContext: auth.role, action: "tpo_document_upload", resource: "tpo_placement_documents", resourceId: docId, afterState: { drive_id: driveId, file_name: fileName } });
  return ok({ document_id: docId }, 201);
}

async function extractCircularAI(text: string): Promise<any> {
  const prompt = `You are a placement document extractor. Extract from the circular below a JSON object with EXACTLY these keys:
company_name, job_title, job_description, package {minimum, maximum, currency, period}, eligible_branches [array],
eligible_batches [array of years], minimum_cgpa (number|null), percentage_requirement (number|null),
active_backlogs_allowed (boolean|null), historical_backlogs_allowed (boolean|null), education_gap_allowed (boolean|null),
application_deadline (ISO date YYYY-MM-DD|null), application_url (string|null), required_documents [array],
additional_conditions (string|null).

Rules:
- If a value is not present or ambiguous, output null (never guess).
- If "no backlogs" appears, set active_backlogs_allowed and historical_backlogs_allowed to null and describe the ambiguity in additional_conditions.
- application_deadline must be YYYY-MM-DD.
Return ONLY JSON.

TEXT:
${text.slice(0, 12000)}`;
  try {
    const r = await fetch(`${RAG.llm.url}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(RAG.llm.key ? { Authorization: `Bearer ${RAG.llm.key}` } : {}) },
      body: JSON.stringify({ model: RAG.llm.model, messages: [{ role: "user", content: prompt }], temperature: 0.1 }),
    });
    const j = await r.json();
    const content = j?.choices?.[0]?.message?.content ?? "";
    const m = content.match(/\{[\s\S]*\}/);
    return m ? JSON.parse(m[0]) : {};
  } catch {
    return {};
  }
}

export const POST = withApiChain(implPost, {
  route: "/api/tpo/drives/[id]/documents",
  auth: "user",
  requiredRole: ["tpo", "tpo", "admin", "sysadmin"] as any,
  rateLimit: { keyPrefix: "tpo-doc-upload", maxRequests: 20, windowMs: 60_000 },
});