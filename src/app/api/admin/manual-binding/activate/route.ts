// src/app/api/admin/manual-binding/activate/route.ts
// Admin: activate a staged MANUAL binding — create sections + offerings +
// allocation windows for the explicit assigned_sections, flip to ACTIVE.
// Supports ?dryRun=1 for a preview without committing.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import {
  activateManualBinding,
  type CurriculumSubjectRow,
} from "@/server/services/autonomous/curriculum-studio";

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";
  const body = (await req.json().catch(() => null)) as {
    branchCode?: string;
    regulationCode?: string;
    scopeMode?: "SINGLE_BRANCH" | "SHARED_FIRST_YEAR" | "OPEN_ELECTIVE_ALL";
    assignedSections?: string[];
    subjects?: CurriculumSubjectRow[];
  };

  if (!body?.branchCode || !body.regulationCode || !body.assignedSections?.length) {
    return fail("VALIDATION", "branchCode, regulationCode, and assignedSections are required", 400);
  }

  const result = await activateManualBinding(
    {
      branchCode: body.branchCode,
      regulationCode: body.regulationCode,
      scopeMode: body.scopeMode ?? "SINGLE_BRANCH",
      assignedSections: body.assignedSections,
      dryRun,
      actorId: auth.userId,
      actorRole: auth.role,
    },
    (body.subjects ?? [
      { code: `${body.branchCode}501PC`, name: "Core Subject", type: "THEORY", credits: 3.0, preselected: true },
    ]) as CurriculumSubjectRow[]
  );

  return ok(result, result.status === "PREVIEW" ? 200 : 201);
}

export const POST = withApiChain(implPost, {
  route: "/api/admin/manual-binding/activate",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
