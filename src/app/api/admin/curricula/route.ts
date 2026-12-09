// src/app/api/admin/curricula/route.ts
// Admin: create pre-made curriculum + allocation window.
// Replaces the hardcoded /api/admin/academic stub.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import {
  savePreMadeCurriculum,
  parseSubjectLines,
  type CurriculumDraft,
} from "@/server/services/autonomous/curriculum-studio";

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = (await req.json().catch(() => null)) as Partial<CurriculumDraft> & {
    subjectsText?: string;
  };
  if (!body || !body.academicYear || !body.regulation || !body.branchCode) {
    return fail("VALIDATION", "academicYear, regulation, branchCode are required", 400);
  }
  const draft: CurriculumDraft = {
    academicYear: body.academicYear,
    regulation: body.regulation,
    programCode: body.programCode || "B_TECH",
    branchCode: body.branchCode,
    yearOfStudy: body.yearOfStudy ?? 1,
    semesterNo: body.semesterNo ?? 1,
    section: body.section || "A",
    minCredits: body.minCredits ?? 16,
    maxCredits: body.maxCredits ?? 28,
    sourceType: body.sourceType || "TEMPLATE",
    subjects: body.subjects?.length
      ? body.subjects
      : parseSubjectLines(body.subjectsText || ""),
  };
  const result = await savePreMadeCurriculum(draft, auth.userId, auth.role);
  return ok(result, 201);
}

export const POST = withApiChain(implPost, {
  route: "/api/admin/curricula",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
