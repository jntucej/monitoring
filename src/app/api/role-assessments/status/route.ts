import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import {
  getAssessmentsForRole,
  getUserAssessmentProgress,
  completeAssessmentAttempt,
  type RoleAssessmentProgress,
} from "@/lib/role-assessments";

async function handleGet(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  try {
    const role = auth.role;
    const assessments = await getAssessmentsForRole(role);
    const progress = await getUserAssessmentProgress(auth.userId, role);

    const byId = new Map(progress.map((p: RoleAssessmentProgress) => [p.assessment_id, p]));

    const data = assessments.map((a) => ({
      ...a,
      progress: byId.get(a.assessment_id) || {
        status: "not_started",
        score: null,
        attempt_count: 0,
      },
    }));

    return NextResponse.json({ success: true, data, role });
  } catch (error) {
    console.error("[role-assessments:status] failed:", error);
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: "Could not load assessments." } },
      { status: 500 },
    );
  }
}

export const GET = withAuthorization(handleGet);
