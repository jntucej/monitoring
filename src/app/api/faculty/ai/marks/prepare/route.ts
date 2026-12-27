"use server";

/**
 * POST /api/faculty/ai/marks/prepare
 *
 * AI prepares marks entry for a subject/class. Creates a persistent faculty
 * mission and returns subject info with student rosters for marks entry.
 * Faculty confirmation happens via /api/faculty/ai/confirm.
 *
 * AI prepares. Faculty confirms. CEJOS executes.
 */

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { executeAgentTool } from "@/lib/agent/toolGateway";

export const POST = withApiChain(async (req: NextRequest, ctx: ApiChainContext) => {
  const { auth } = ctx;

  if (auth.role !== "faculty") {
    return fail("FORBIDDEN", "Only faculty can prepare marks entry.", 403);
  }

  let body: {
    classId?: string;
    subjectCode?: string;
    examType?: "INTERNAL" | "EXTERNAL" | "CONTINUOUS";
    academicYear?: number;
    term?: string;
    initialRequest?: string;
  };
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_JSON", "Invalid request body.", 400);
  }

  const result = await executeAgentTool(auth, "prepare_marks", {
    classId: body.classId,
    subjectCode: body.subjectCode,
    examType: body.examType,
    academicYear: body.academicYear,
    term: body.term,
    initialRequest: body.initialRequest ?? "Prepare marks entry.",
  });

  if (!result.ok) {
    return fail("TOOL_ERROR", String(result.data), 400);
  }

  const data = result.data as {
    mission: {
      missionId: string;
      changeSetId: string | null;
      changeSetVersion: number;
      changeHash: string | null;
      status: string;
      operationType: string;
      originalRequest: string;
    };
    subjects: Array<{
      classId: string;
      className: string | null;
      subjectCode: string;
      subjectLabel: string | null;
      examType: string;
      academicYear: number;
      term: string | null;
      roster: Array<{
        studentId: string;
        studentName: string | null;
        rollNumber: string | null;
        existingMarks: {
          marksId: string | null;
          score: number | null;
          status: string | null;
        } | null;
      }>;
      deadline: string | null;
    }>;
  };

  return ok({
    success: true,
    mission: data.mission,
    subjects: data.subjects,
    message: "Marks mission prepared. Review the roster and enter marks for each student.",
  });
}, {
  route: "/api/faculty/ai/marks/prepare",
  auth: "user",
  requiredRole: ["faculty"],
  rateLimit: { keyPrefix: "faculty_ai_marks_prepare", maxRequests: 30 },
});
