import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { isUuid } from "@/lib/utils";
import { addNotification } from "@/lib/db";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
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
  verifyRoster,
  type AttendanceRosterEntry,
  type AttendanceStatus,
} from "@/lib/attendance/session-store";

/**
 * Persist a closed session's roster to `attendance_records`.
 *
 * The live session store is in-memory by design, but a finalised session is
 * an attendance fact: once faculty close it, the roster must reach the same
 * table the manual "take attendance" path writes. We keep the same
 * one-row-per-person-per-day invariant (`dedupe_key = personId-YYYY-MM-DD`)
 * so a live close and a manual take for the same day update in place.
 *
 * Demo roster ids (s1…s8) are not UUIDs; they are skipped rather than
 * failing the whole close. The session/class/period are stored in `meta`
 * for audit because `attendance_records` has no class_id column.
 */
async function persistClosedSession(session: {
  id: string;
  classId: string;
  periodNo: number;
  openedAt: string;
  roster: AttendanceRosterEntry[];
  facultyId: string | null;
}): Promise<number> {
  const dateKey = new Date(session.openedAt).toISOString().slice(0, 10);
  const rows = session.roster.filter((r) => isUuid(r.studentId));
  if (rows.length === 0) return 0;

  const params: unknown[] = [];
  const values = rows
    .map((r, i) => {
      const base = i * 5;
      const status =
        r.status === "present_online" ||
        r.status === "present_offline" ||
        r.status === "present_counted"
          ? "present"
          : "absent";
      params.push(
        r.studentId,
        dateKey,
        status,
        `${r.studentId}-${dateKey}`,
        JSON.stringify({
          source: "live_session",
          sessionId: session.id,
          classId: session.classId,
          periodNo: session.periodNo,
          liveStatus: r.status,
        }),
      );
      return `($${base + 1}::uuid, $${base + 2}::date, $${base + 3}, $${base + 4}, $${base + 5}::jsonb)`;
    })
    .join(", ");

  const { rowCount } = await query(
    `INSERT INTO public.attendance_records (person_id, date, status, dedupe_key, meta)
     VALUES ${values}
     ON CONFLICT (dedupe_key) DO UPDATE
       SET status = EXCLUDED.status,
           meta = EXCLUDED.meta,
           updated_at = NOW()`,
    params,
  );
  // Faculty mismatch check: ensure the closed session's facultyId matches the
  // class_periods.faculty_id for this class/period/day. class_periods is the
  // weekly timetable template (day_of_week 1=Mon..7=Sun, no date column).
  if (session.facultyId) {
    const openedAt = new Date(session.openedAt);
    const dayOfWeek = openedAt.getUTCDay(); // 0=Sun..6=Sat
    const dowIST = ((dayOfWeek + 6) % 7) + 1; // 1=Mon..7=Sun, class_periods convention
    try {
      const { rows } = await query<{ faculty_id: string }>(
        `SELECT faculty_id FROM public.class_periods
          WHERE class_id = $1::uuid
            AND period_no = $2
            AND day_of_week = $3
          ORDER BY period_no LIMIT 1`,
        [session.classId, session.periodNo, dowIST],
      );
      if (rows.length > 0 && rows[0].faculty_id !== session.facultyId) {
        console.warn(
          `[attendance/session] faculty mismatch: session ${session.id} facultyId=${session.facultyId} vs class_periods faculty_id=${rows[0].faculty_id}`,
        );
      }
    } catch (e) {
      console.warn("[attendance/session] faculty mismatch check failed:", e);
    }
  }
  return rowCount ?? 0;
}

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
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

async function implPost(req: NextRequest, _ctx: { auth: AuthContext }) {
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
  if (action === "verify") {
    // Faculty review step: re-mark every student the roster currently holds as
    // present_online/offline/counted to `present_verified`, and mark the
    // unconfirmed remainder as absent. The session then becomes eligible to
    // close (all students have a confirmed status — no silent unconfirmeds).
    const r = verifyRoster(id);
    if (!r) return fail("SESSION_CLOSED", "Session is not open", 400);
    return ok(r);
  }
  if (action === "close") {
    // Roster guard: refuse to close while students are still unconfirmed.
    // The faculty must first run `verify` (or mark-remaining / mark each
    // student) so the final register is an explicit decision, not a silent
    // auto-absent sweep.
    const pre = getSession(id);
    if (pre && pre.roster.some((r) => r.status === "unconfirmed")) {
      return fail(
        "ROSTER_NOT_VERIFIED",
        "Some students are still unconfirmed. Verify the roster first.",
        409,
      );
    }
    let closed;
    try {
      const res = closeSession(id, body.notes ? String(body.notes) : undefined);
      closed = res.session;
    } catch {
      return fail("SESSION_NOT_FOUND", "Session not found", 404);
    }

    // When this close is a cancellation (faculty answered NO, or closed with a
    // cancel flag), record CANCELLED in class_confirmations so the pre-class
    // gate (confirmed-upcoming.ts) stops treating this slot as an upcoming
    // class — no false zero-attendance gap is created — and notify students.
    const isCancel = body.cancel === true;
    if (isCancel) {
      try {
        const { sessionIdFor } = await import("@/lib/class-session");
        const toIST = new Date(closed.openedAt).toISOString().slice(0, 10);
        const sessionId = sessionIdFor(closed.classId, closed.subjectCode, toIST, closed.periodNo);
        const { recordConfirmation } = await import("@/lib/class-confirmation");
        await recordConfirmation({
          sessionId,
          facultyId: closed.facultyId,
          action: "cancel",
          actorId: closed.facultyId,
          classId: closed.classId,
          periodNo: closed.periodNo,
          sessionDate: toIST,
        });
        // Notify the class's students (same join as /api/class-sessions/[id]/confirm).
        const { rows: cls } = await query<{ section: string; year: number; department_id: string }>(
          `SELECT c.section::text AS section, c.year::int AS year, c.department_id::text AS department_id
             FROM public.classes c WHERE c.id = $1::uuid LIMIT 1`,
          [closed.classId],
        );
        const meta = cls[0];
        if (meta) {
          const { rows: students } = await query<{ user_id: string }>(
            `SELECT sd.user_id::text FROM public.student_details sd
              WHERE sd.section::text = $1 AND sd.year = $2 AND sd.branch = $3
                AND EXISTS (SELECT 1 FROM public.users u
                            WHERE u.id::text = sd.user_id::text
                              AND u.role = 'student' AND u.status = 'ACTIVE')
              LIMIT 500`,
            [meta.section, meta.year, meta.department_id],
          );
          for (const st of students) {
            addNotification(
              "user",
              st.user_id,
              "class.confirmation.cancelled",
              `Class cancelled — ${closed.classLabel} · Period ${closed.periodNo}`,
              `Your scheduled class on ${toIST} was cancelled. Check the timetable for a rescheduled slot.`,
            ).catch(() => {});
          }
        }
      } catch (e) {
        console.warn("[attendance/session/close] confirmation cancel fire failed:", e);
      }
    }

    let persisted = 0;
    let persistenceWarning: string | null = null;
    try {
      persisted = await persistClosedSession(closed);
    } catch (e) {
      persistenceWarning =
        e instanceof Error ? e.message : "Could not persist attendance records";
    }

    // Fire-and-forget notifications for students who ended up absent
    // after finalizing the live session (unconfirmed → absent).
    try {
      const absentStudents = closed.roster.filter(
        (r) => r.status === "absent" || r.status === "unconfirmed"
      );
      if (absentStudents.length > 0) {
        const { rows: userRows } = await query<{ id: string; name: string; unique_id: string | null }>(
          `SELECT id, name, unique_id FROM public.users WHERE id = ANY($1::uuid[])`,
          [absentStudents.map((r) => r.studentId).filter((id): id is string => isUuid(id))],
        );
        const userMap = new Map(userRows.map((u) => [u.id, u]));
        const { notifyStudentAbsent } = await import("@/lib/notification-service");
        for (const r of absentStudents) {
          const u = userMap.get(r.studentId);
          if (!u || !isUuid(r.studentId)) continue;
          notifyStudentAbsent(u.name, u.id, u.unique_id ?? "", `${closed.classLabel} · ${closed.subjectCode}`, u.id).catch(() => {});
        }
      }
    } catch (e) {
      console.warn("[attendance/session] close notification fire failed:", e);
    }

    return ok({ ...closed, persisted, persistenceWarning });
  }
  return fail("UNKNOWN_ACTION", "Unknown session action", 400);
}

export const GET = withApiChain(implGet, {
  route: "/api/faculty/attendance/session",
  auth: "user",
  requiredRole: ["faculty", "hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "faculty-live-session-get", maxRequests: 120, windowMs: 60_000 },
});

export const POST = withApiChain(implPost, {
  route: "/api/faculty/attendance/session",
  auth: "user",
  requiredRole: ["faculty", "hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "faculty-live-session-post", maxRequests: 120, windowMs: 60_000 },
});
