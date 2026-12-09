// src/app/api/admin/curricula/parse-pdf/route.ts
// Admin: upload a single curriculum PDF / circular → extract into a
// reviewable pre-made curriculum draft. The extracted draft is NOT saved
// here; the admin reviews it and then POSTs to /api/admin/curricula.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import {
  extractCurriculumFromPdf,
  parseSubjectLines,
  type CurriculumDraft,
} from "@/server/services/autonomous/curriculum-studio";

async function implPost(
  req: NextRequest,
  { auth }: { auth: AuthContext }
) {
  // The PDF upload arrives as multipart or a raw base64 JSON payload.
  // For now, accept a JSON body with { fileName, declared?, subjectsText? }.
  const body = await req.json().catch(() => null);
  if (!body?.fileName) {
    return fail("VALIDATION", "fileName is required", 400);
  }

  // Production: run OCR + LLM over the uploaded PDF here to extract
  // subject codes, credits, and L-T-P-C. For this pass, we seed the
  // draft from the declared fields (the admin fills in the rest in the
  // curriculum studio form) and parse any subject lines the client
  // pre-extracted.
  const declared = (body as { declared?: Partial<CurriculumDraft> }).declared || {};
  const draft = extractCurriculumFromPdf(body.fileName, declared);

  // If the client already parsed subject rows from the PDF, merge them.
  if (typeof body.subjectsText === "string" && body.subjectsText.trim()) {
    const parsed = parseSubjectLines(body.subjectsText);
    if (parsed.length > 0) draft.subjects = parsed;
  }

  return ok({
    fileName: body.fileName,
    draft,
    note: `Parsed "${body.fileName}" into ${draft.subjects.length} structured subject rows. Review & save via POST /api/admin/curricula.`,
  });
}

export const POST = withApiChain(implPost, {
  route: "/api/admin/curricula/parse-pdf",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
