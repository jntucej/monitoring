import { NextRequest, NextResponse } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { completeAssessmentAttempt } from "@/lib/role-assessments";
import type { AuthContext } from "@/lib/authContext";

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { success: false, error: { code: "BAD_REQUEST", message: "JSON body required." } },
      { status: 400 },
    );
  }

  const assessmentId = String((body as Record<string, unknown>).assessment_id ?? "");
  const score = Number((body as Record<string, unknown>).score ?? NaN);

  if (!assessmentId) {
    return NextResponse.json(
      { success: false, error: { code: "BAD_REQUEST", message: "assessment_id is required." } },
      { status: 400 },
    );
  }
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    return NextResponse.json(
      { success: false, error: { code: "BAD_REQUEST", message: "score must be a number 0-100." } },
      { status: 400 },
    );
  }

  try {
    const result = await completeAssessmentAttempt(auth.userId, assessmentId, score, auth.userId);
    if (!result) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Assessment or progress not found." } },
        { status: 404 },
      );
    }
    return NextResponse.json({
      success: true,
      data: {
        assessment_id: assessmentId,
        status: result.progress.status,
        score: result.progress.score,
        passed: result.progress.status === "passed",
        completed_at: result.progress.completed_at,
      },
    });
  } catch (error) {
    console.error("[role-assessments:complete] failed:", error);
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: "Could not complete assessment." } },
      { status: 500 },
    );
  }
}

export const POST = withMutationGuard(handlePost);
