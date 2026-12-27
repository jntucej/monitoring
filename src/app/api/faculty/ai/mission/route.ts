// src/app/api/faculty/ai/mission/route.ts
// POST /api/faculty/ai/mission — create a new faculty AI mission.
// GET  /api/faculty/ai/mission — list faculty missions.
//
// These are called by the floating agent when faculty request operations
// through natural language. The agent prepares; the mission tracks the
// full lifecycle from REQUESTED → ... → COMPLETED/FAILED.

import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok, fail } from "@/server/http/response";
import { createFacultyMission, listFacultyMissions } from "@/lib/faculty/mission";
import { resolveFacultyAssignmentContext } from "@/lib/faculty/context-resolver";
import type { FacultyMissionStatus } from "@/lib/faculty/types";
import type { AuthContext } from "@/lib/authContext";
import type { FacultyOperationType } from "@/lib/faculty/types";

const VALID_OPERATIONS: FacultyOperationType[] = [
  "attendance_daily",
  "attendance_confirm",
  "attendance_dispute",
  "attendance_amend",
  "marks_submit",
  "marks_propose",
  "class_request",
  "event_permission",
  "mentee_summary",
  "schedule_swap",
  "class_cancel",
  "class_review",
  "class_chat_draft",
  "profile_import",
];

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
) {
  let body: {
    operation_type?: string;
    original_request: string;
    assignment_context_override?: Record<string, unknown>;
  } | null;

  try {
    body = await req.json();
  } catch {
    return fail("INVALID_BODY", "Request body must be valid JSON", 400);
  }

  if (!body?.original_request || typeof body.original_request !== "string") {
    return fail("VALIDATION_ERROR", "original_request is required", 400);
  }

  const operationType = body.operation_type;
  if (!operationType || !VALID_OPERATIONS.includes(operationType as FacultyOperationType)) {
    return fail(
      "VALIDATION_ERROR",
      `operation_type must be one of: ${VALID_OPERATIONS.join(", ")}`,
      400,
    );
  }

  // Resolve the authoritative assignment context (never trust client-provided scope)
  let assignmentContext;
  try {
    assignmentContext = await resolveFacultyAssignmentContext(auth);
  } catch (err) {
    return fail("FORBIDDEN", `Unable to resolve faculty context: ${err}`, 403);
  }

  // If the caller provided an override, merge but never escalate permissions
  if (body.assignment_context_override) {
    assignmentContext = {
      ...assignmentContext,
      ...body.assignment_context_override,
      // Re-assert authoritative identity
      facultyId: assignmentContext.facultyId,
      permissions: assignmentContext.permissions,
    };
  }

  const mission = await createFacultyMission({
    auth,
    operationType: operationType as FacultyOperationType,
    originalRequest: body.original_request,
    assignmentContext,
  });

  return ok({
    missionId: mission.id,
    status: mission.status,
    operationType: mission.operationType,
    assignmentContext,
  });
}

async function handleGet(
  _req: NextRequest,
  { auth }: { auth: AuthContext },
) {
  const { searchParams } = new URL(_req.url);
  const statusParam = searchParams.get("status") || undefined;
  const status = statusParam as FacultyMissionStatus | undefined;
  const limit = parseInt(searchParams.get("limit") || "50", 10);
  const offset = parseInt(searchParams.get("offset") || "0", 10);

  const missions = await listFacultyMissions({ auth, status, limit, offset });

  return ok({ missions, count: missions.length });
}

export const POST = withApiChain(handlePost, {
  route: "/api/faculty/ai/mission",
  auth: "user",
  requiredRole: ["faculty"],
  rateLimit: { keyPrefix: "faculty_ai_mission", maxRequests: 30 },
});

export const GET = withApiChain(handleGet, {
  route: "/api/faculty/ai/mission",
  auth: "user",
  requiredRole: ["faculty"],
  rateLimit: { keyPrefix: "faculty_ai_mission_list", maxRequests: 30 },
});
