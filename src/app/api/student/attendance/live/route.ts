import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import {
  acknowledgeResult,
  confirmStudent,
  getStudentLiveView,
} from "@/lib/attendance/session-store";

/**
 * Student-facing live attendance.
 *
 * GET  /api/student/attendance/live
 *   → { open, recent, pendingCount, unreadResults }
 *     open    : live sessions the student can still confirm ("I'm here")
 *     recent  : closed sessions with the student's final in/out result
 *
 * POST /api/student/attendance/live
 *   { action: "confirm", sessionId } → confirm presence (for the caller)
 *   { action: "ack",     sessionId } → mark result as seen
 *
 * Security (STU-S1 fix): the caller's identity comes from the verified JWT
 * (`auth.userId`), NOT from a client-supplied `studentId`. A student can only
 * read/confirm their own live attendance — the previous implementation
 * accepted `?studentId=` / `{ studentId }` and let any caller impersonate
 * another student.
 */
async function implGet(req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  void req;
  // The student's own id from the verified session — never a client param.
  return ok(getStudentLiveView(auth.userId));
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const sessionId = String(body.sessionId ?? "");

  // Self-scope: the session store is keyed by the caller's own id.
  const studentId = auth.userId;

  if (action === "confirm") {
    const r = confirmStudent(sessionId, {
      studentId,
      name: body.name ? String(body.name) : undefined,
      roll: body.roll ? String(body.roll) : undefined,
    });
    if (!r) return fail("SESSION_CLOSED", "This session is no longer open", 400);
    return ok({ confirmed: true, ...r });
  }

  if (action === "ack") {
    const done = acknowledgeResult(sessionId, studentId);
    if (!done) return fail("SESSION_NOT_FOUND", "Session not found", 404);
    return ok({ acknowledged: true });
  }

  return fail("UNKNOWN_ACTION", "Unknown action", 400);
}

export const GET = withApiChain(implGet, {
  route: "/api/student/attendance/live",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student-attendance-live-get", maxRequests: 120, windowMs: 60_000 },
});

export const POST = withApiChain(implPost, {
  route: "/api/student/attendance/live",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student-attendance-live-post", maxRequests: 60, windowMs: 60_000 },
});
