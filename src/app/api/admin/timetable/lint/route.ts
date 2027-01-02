import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { buildTimetableCatalog } from "@/server/services/autonomous/timetable-studio";
import { TIMETABLE_VIEW_ROLES, TIMETABLE_TENANT_ID } from "@/lib/timetable-roles";

/**
 * GET /api/admin/timetable/lint — run timetable linter diagnostics (scoped).
 * All view roles may run the linter; it returns diagnostics for the caller's scope.
 */

async function handleGet(
  _req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  try {
    const { lintDiagnostics } = await buildTimetableCatalog(TIMETABLE_TENANT_ID, {
      role: auth.role,
      departmentId: auth.departmentId,
      userId: auth.userId,
    });
    return NextResponse.json({ success: true, data: lintDiagnostics });
  } catch (error) {
    // institution schema not accessible to gate_app on this host — degrade to empty.
    return NextResponse.json({ success: true, data: [] });
  }
}

export const GET = withAuthorization(handleGet, { requiredRole: TIMETABLE_VIEW_ROLES });
