import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { findPass, approvePass, rejectPass } from "@/lib/db";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import {
  resolveHostelScope,
  resolveStudentHostelByRoll,
  scopeAllowsStudent,
  isHostelScopedRole,
} from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";

/**
 * Extract the [passId] dynamic segment from the request URL.
 * This avoids needing Next.js route context which doesn't propagate
 * through our middleware wrappers.
 */
function getPassId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  // URL pattern: /api/passes/:passId
  return segments[segments.length - 1];
}

async function handleGet(
  req: NextRequest,
  { auth }: { auth: AuthContext },
) {
  try {
    const authUserId = auth.userId;
    const authRole = auth.role;
    const passId = getPassId(req);

    const pass = await findPass(passId);
    if (!pass) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Gate pass not found" } },
        { status: 404 }
      );
    }

    // Authorization: enforce when caller is not an admin/principal.
    const isAdmin = ["admin", "sysadmin", "principal"].includes(authRole || "");
    if (!isAdmin) {
      if (isHostelScopedRole(authRole)) {
        const scope = await resolveHostelScope(auth);
        const student = await resolveStudentHostelByRoll(pass.roll);
        if (!scopeAllowsStudent(scope, student)) {
          return NextResponse.json(
            { success: false, error: { code: "FORBIDDEN_HOSTEL_SCOPE", message: "Pass belongs to a student outside your hostel block/gender scope." } },
            { status: 403 }
          );
        }
      } else {
        const service = getSupabaseServiceClient();
        const { data: callerUser } = await service
          .from("users")
          .select("unique_id")
          .eq("id", authUserId || "")
          .maybeSingle();

        const userUniqueId = callerUser?.unique_id;
        const isOwner =
          (authRole === "student" && Boolean(userUniqueId && pass.roll === userUniqueId)) ||
          ((authRole === "parent" || authRole === "guardian" || authRole === "visitor") &&
            pass.requestedById === authUserId);

        if (!isOwner) {
          return NextResponse.json(
            { success: false, error: { code: "FORBIDDEN", message: "You do not have permission to view this pass." } },
            { status: 403 }
          );
        }
      }
    }

    return NextResponse.json({ success: true, data: pass });
  } catch (error) {
    console.error("Error fetching pass:", error);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to fetch pass" } },
      { status: 500 }
    );
  }
}

async function handlePut(
  req: NextRequest,
  { auth }: { auth: AuthContext },
) {
  try {
    const approverId = auth.userId;
    const authRole = auth.role || "principal";
    if (!approverId) {
      return NextResponse.json(
        { success: false, error: { code: "UNAUTHORIZED", message: "Could not identify approver." } },
        { status: 401 }
      );
    }
    const passId = getPassId(req);

    const body = await req.json();
    const { action, comment = "" } = body;

    if (action !== "approve" && action !== "reject") {
      return NextResponse.json(
        { success: false, error: { code: "INVALID_ACTION", message: "Action must be 'approve' or 'reject'" } },
        { status: 400 }
      );
    }

    const pass = await findPass(passId);
    if (!pass) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Gate pass not found" } },
        { status: 404 }
      );
    }

    if (action === "reject" && !comment) {
      return NextResponse.json(
        { success: false, error: { code: "MISSING_COMMENT", message: "Comment is required for rejection" } },
        { status: 400 }
      );
    }

    // Block + gender scoping for non-super-admin approvers. A principal with
    // no assigned block/gender remains campus-wide; an assigned principal or
    // hostel-scoped role is constrained to their block/gender (fail-closed).
    if (!["admin", "sysadmin"].includes(authRole)) {
      const scope = await resolveHostelScope(auth);
      if (!scope.isPrivileged) {
        const student = await resolveStudentHostelByRoll(pass.roll);
        if (!scopeAllowsStudent(scope, student)) {
          return NextResponse.json(
            {
              success: false,
              error: {
                code: "FORBIDDEN_HOSTEL_SCOPE",
                message: "Pass belongs to a student outside your hostel block/gender scope.",
              },
            },
            { status: 403 }
          );
        }
      }
    }

    const result =
      action === "approve"
        ? await approvePass(passId, authRole || "principal", comment, approverId)
        : await rejectPass(passId, authRole || "principal", comment, approverId);

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    console.error("Error updating pass:", error);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to update pass" } },
      { status: 500 }
    );
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/passes/[passId]",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "parent", "guardian", "visitor", "student", "principal", "caretaker", "deputy_warden", "hostel_manager", "chief_warden"],
  rateLimit: { keyPrefix: "passes_get", maxRequests: 100 },
});

export const PUT = withMutationGuard(handlePut, {requiredRole: ["admin", "sysadmin", "principal"], rateLimit: { keyPrefix: "passes_update", maxRequests: 20 }});
