import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import {
  acknowledgeResult,
  confirmStudent,
  getStudentLiveView,
} from "@/lib/attendance/session-store";

/**
 * Student-facing live attendance.
 *
 * GET  /api/student/attendance/live?studentId=s1
 *   → { open, recent, pendingCount, unreadResults }
 *     open    : live sessions the student can still confirm ("I'm here")
 *     recent  : closed sessions with the student's final in/out result
 *               (marked present, marked absent, etc.)
 *
 * POST /api/student/attendance/live
 *   { action: "confirm", sessionId, studentId } → confirm presence
 *   { action: "ack",     sessionId, studentId } → mark result as seen
 */
export async function GET(req: NextRequest) {
  const studentId = req.nextUrl.searchParams.get("studentId") ?? "s1";
  return ok(getStudentLiveView(studentId));
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const sessionId = String(body.sessionId ?? "");
  const studentId = String(body.studentId ?? "s1");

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
