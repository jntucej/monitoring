// src/app/api/admin/auto-assign/apply/route.ts
// Admin: apply an AUTO-assign binding — the rule-matcher that creates
// class_sections + course_offerings + allocation windows for a
// branch×regulation×scope cohort. Idempotent.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import {
  applyAutoAssignBinding,
  type CurriculumSubjectRow,
} from "@/server/services/autonomous/curriculum-studio";

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = (await req.json().catch(() => null)) as {
    branchCode?: string;
    regulationCode?: string;
    scopeMode?: "SINGLE_BRANCH" | "SHARED_FIRST_YEAR" | "OPEN_ELECTIVE_ALL";
    yearOfStudy?: number;
    semesterNo?: number;
    academicYear?: string;
    subjects?: CurriculumSubjectRow[];
    targetAdmissionYears?: number[];
  };

  if (!body?.branchCode || !body.regulationCode || !body.academicYear) {
    return fail("VALIDATION", "branchCode, regulationCode, academicYear are required", 400);
  }
  if (!body.subjects?.length) {
    return fail("VALIDATION", "at least one subject row is required", 400);
  }

  const result = await applyAutoAssignBinding({
    branchCode: body.branchCode.toUpperCase(),
    regulationCode: body.regulationCode.toUpperCase(),
    scopeMode: body.scopeMode ?? "SINGLE_BRANCH",
    yearOfStudy: body.yearOfStudy ?? 1,
    semesterNo: body.semesterNo ?? 1,
    academicYear: body.academicYear,
    subjects: body.subjects,
    targetAdmissionYears: body.targetAdmissionYears,
    actorId: auth.userId,
    actorRole: auth.role,
  });

  return ok(result, result.status === "SKIPPED_NO_SECTIONS" ? 200 : 201);
}

export const POST = withApiChain(implPost, {
  route: "/api/admin/auto-assign/apply",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
