"use server";

/**
 * POST /api/faculty/ai/attendance/prepare
 *
 * AI prepares attendance for a scheduled session. Creates a persistent faculty
 * mission and returns session info for the faculty to review (OCR intake,
 * roster matching, correction). Faculty confirmation happens via
 * /api/faculty/ai/confirm.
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
    return fail("FORBIDDEN", "Only faculty can prepare attendance.", 403);
  }

  let body: { classId?: string; subjectCode?: string; sessionDate?: string; evidenceFileIds?: string[]; initialRequest?: string };
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_JSON", "Invalid request body.", 400);
  }

  const result = await executeAgentTool(auth, "prepare_attendance", {
    classId: body.classId,
    subjectCode: body.subjectCode,
    sessionDate: body.sessionDate,
    evidenceFileIds: body.evidenceFileIds,
    initialRequest: body.initialRequest ?? "Prepare today's attendance.",
  });

  if (!result.ok) {
    return fail("TOOL_ERROR", String(result.data), 400);
  }

  const data = result.data as {
    mission: { missionId: string; changeSetId: string | null; changeSetVersion: number; changeHash: string | null; status: string; operationType: string; originalRequest: string };
    sessions: Array<{
      classScheduleId: string;
      classId: string;
      className: string | null;
      subjectCode: string | null;
      subjectLabel: string | null;
      sessionDate: string;
      periodNo: number | null;
      startTime: string;
      endTime: string;
      room: string | null;
      teacherId: string | null;
      rosterCount: number;
      deadline: string | null;
    }>;
  };

  return ok({
    success: true,
    mission: data.mission,
    sessions: data.sessions,
    message: "Attendance mission prepared. Review the sessions and provide evidence (photo, text, or voice) for each.",
  });
}, {
  route: "/api/faculty/ai/attendance/prepare",
  auth: "user",
  requiredRole: ["faculty"],
  rateLimit: { keyPrefix: "faculty_ai_attendance_prepare", maxRequests: 30 },
});
