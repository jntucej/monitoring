import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import {
  publishTimetable,
  TimetableConflictError,
  TimetableNotFoundError,
} from "@/server/services/autonomous/timetable-studio";
import {
  TIMETABLE_MANAGE_ROLES,
  TIMETABLE_TENANT_ID,
  canManageTimetable,
} from "@/lib/timetable-roles";

/**
 * POST /api/admin/timetable/publish — atomically publish a template.
 *
 * Gated by the kernel linter: any blocking clash / break-boundary / span error
 * returns HTTP 409 with the full diagnostics so the studio can surface the
 * exact conflict. On success all DRAFT entries + the template are promoted in
 * one ACID outbox transaction and the catalog cache is invalidated.
 */
async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  if (!canManageTimetable(auth.role)) {
    return NextResponse.json(
      {
        success: false,
        error: { code: "FORBIDDEN", message: "Insufficient role to publish" },
      },
      { status: 403 },
    );
  }
  const body = await req.json().catch(() => ({}));
  const { templateId } = body;

  if (!templateId) {
    return NextResponse.json(
      { success: false, error: { message: "templateId required" } },
      { status: 400 },
    );
  }

  try {
    const result = await publishTimetable(templateId, TIMETABLE_TENANT_ID, {
      userId: auth.userId,
      role: auth.role,
    });
    return NextResponse.json({
      success: true,
      message: "Timetable published",
      data: result,
    });
  } catch (error) {
    if (error instanceof TimetableConflictError) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "TIMETABLE_CONFLICT",
            message: error.message,
            diagnostics: error.diagnostics,
          },
        },
        { status: 409 },
      );
    }
    if (error instanceof TimetableNotFoundError) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: error.message },
        },
        { status: 404 },
      );
    }
    return NextResponse.json(
      { success: false, error: { message: "Failed to publish timetable" } },
      { status: 500 },
    );
  }
}

export const POST = withMutationGuard(handlePost, {
  requiredRole: TIMETABLE_MANAGE_ROLES,
});
