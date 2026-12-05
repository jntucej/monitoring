import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import {
  acknowledgeResult,
  addOfflineStudent,
  closeSession,
  confirmStudent,
  createSession,
  getSession,
  listSessions,
  markRemaining,
  markStudent,
  removeOfflineStudent,
  setPhoto,
  setPhysicalCount,
  type AttendanceStatus,
} from "@/lib/attendance/session-store";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (id) {
    const s = getSession(id);
    if (!s) return fail("SESSION_NOT_FOUND", "Session not found", 404);
    return ok(s);
  }
  const all = listSessions().sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  const open = all.filter((s) => s.status === "open");
  return ok({ sessions: open, all });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  if (action === "start") {
    const students = Array.isArray(body.students)
      ? (body.students as Array<Record<string, unknown>>)
          .map((s) => ({
            studentId: String(s.studentId ?? s.id ?? ""),
            name: s.name ? String(s.name) : undefined,
            roll: s.roll ? String(s.roll) : s.uniqueId ? String(s.uniqueId) : undefined,
          }))
          .filter((s) => s.studentId)
      : undefined;
    const s = createSession({
      classId: String(body.classId ?? ""),
      classLabel: String(body.classLabel ?? "Class"),
      subjectCode: String(body.subjectCode ?? ""),
      hall: String(body.hall ?? ""),
      periodNo: Number(body.periodNo ?? 1),
      facultyId: String(body.facultyId ?? "u-faculty"),
      students,
    });
    return ok(s);
  }

  const id = String(body.sessionId ?? "");
  const s = getSession(id);
  if (!s) return fail("SESSION_NOT_FOUND", "Session not found", 404);

  if (action === "confirm") {
    const r = confirmStudent(id, {
      studentId: String(body.studentId ?? ""),
      name: body.name ? String(body.name) : undefined,
      roll: body.roll ? String(body.roll) : undefined,
    });
    if (!r) return fail("SESSION_CLOSED", "No open session", 400);
    return ok(r);
  }
  if (action === "add-offline") {
    const r = addOfflineStudent(id, {
      studentId: String(body.studentId ?? ""),
      name: body.name ? String(body.name) : undefined,
      roll: body.roll ? String(body.roll) : undefined,
      reason: body.reason ? String(body.reason) : undefined,
      addedBy: body.addedBy ? String(body.addedBy) : undefined,
    });
    if (!r) return fail("SESSION_CLOSED", "No open session", 400);
    return ok(r);
  }
  if (action === "count") {
    const r = setPhysicalCount(id, Number(body.count ?? 0));
    if (!r) return fail("SESSION_CLOSED", "No open session", 400);
    return ok(r);
  }
  if (action === "remove-offline") {
    const r = removeOfflineStudent(id, String(body.studentId ?? ""));
    if (!r) return fail("SESSION_CLOSED", "Session is not open", 400);
    return ok(r);
  }
  if (action === "mark-remaining") {
    const raw = String(body.status ?? "present_counted");
    const status = raw === "absent" ? "absent" : "present_counted";
    const r = markRemaining(id, status);
    if (!r) return fail("SESSION_CLOSED", "Session is not open", 400);
    return ok(r);
  }
  if (action === "mark") {
    const r = markStudent(
      id,
      String(body.studentId ?? ""),
      String(body.status ?? "absent") as AttendanceStatus,
      body.note ? String(body.note) : undefined
    );
    if (!r) return fail("SESSION_NOT_FOUND", "Session not found", 404);
    return ok(r);
  }
  if (action === "photo") {
    // Photo is OPTIONAL. An empty string removes it.
    const r = setPhoto(id, String(body.photo ?? ""));
    if (!r) return fail("SESSION_NOT_FOUND", "Session not found", 404);
    return ok(r);
  }
  if (action === "ack") {
    const studentId = String(body.studentId ?? "");
    const done = acknowledgeResult(id, studentId);
    if (!done) return fail("SESSION_NOT_FOUND", "Session not found", 404);
    return ok({ acknowledged: true });
  }
  if (action === "close") {
    const closed = closeSession(id, body.notes ? String(body.notes) : undefined);
    if (!closed) return fail("SESSION_NOT_FOUND", "Session not found", 404);
    return ok(closed);
  }
  return fail("UNKNOWN_ACTION", "Unknown session action", 400);
}
