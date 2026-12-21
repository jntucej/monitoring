// /api/faculty/attendance/confirm
//
// POST { sessionId, classId, periodNo, sessionDate, confirmed, reason? }
//
// The thin "pre-class confirmation" action behind the faculty pre-class page:
// faculty picks their upcoming slot and answers YES (class on) or NO
// (cancel / reschedule / swap). YES confirms the session and pushes a
// pre-class standing reminder to the class's students; NO records a
// cancellation with a reason so Class In-Charge + HOD are notified and no
// false zero-attendance gap is created.
//
// Delegates to the real confirmation state machine (recordConfirmation) and
// the student-notification path of /api/class-sessions/[sessionId]/confirm,
// so the UI stays a single POST while the backend stays authoritative.

import { NextRequest } from "next/server";
import { assertCsrf } from "@/lib/csrf";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { recordConfirmation } from "@/lib/class-confirmation";
import type { AuthContext } from "@/lib/authContext";
import { TIMETABLE_TENANT_ID } from "@/lib/timetable-roles";
import { istWeekdayNumber } from "@/lib/timetable-slots";
import { findPublishedFacultyForSlot } from "@/lib/timetable-feed";

interface ConfirmBody {
  sessionId?: string;
  classId?: string;
  periodNo?: number;
  sessionDate?: string;
  confirmed?: boolean;
  reason?: string;
}

async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const csrf = assertCsrf(req);
  if (csrf) return csrf;

  let body: ConfirmBody;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_BODY", "Request body must be valid JSON", 400);
  }

  const { sessionId, classId, periodNo, sessionDate, confirmed, reason } = body;
  if (
    !sessionId ||
    !classId ||
    periodNo === undefined ||
    !sessionDate ||
    confirmed === undefined
  ) {
    return fail(
      "MISSING_FIELDS",
      "sessionId, classId, periodNo, sessionDate and confirmed are required",
      400,
    );
  }

  // Faculty may only confirm their own scheduled slot. HODs / authorities
  // can confirm on behalf. Resolve the scheduled faculty from the PUBLISHED
  // timetable (allocation faculty_ids = lead + co-faculty) and fall back to
  // the legacy class_periods clock only when no published row exists.
  const isAuthority = [
    "hod",
    "vice_principal",
    "principal",
    "admin",
    "sysadmin",
  ].includes(auth.role);
  const actingFacultyId = auth.userId;
  if (!isAuthority) {
    const publishedFaculty = await findPublishedFacultyForSlot({
      tenantId: TIMETABLE_TENANT_ID,
      classId,
      dateIST: sessionDate,
      periodNo,
    });
    if (publishedFaculty) {
      if (
        publishedFaculty.length > 0 &&
        !publishedFaculty.includes(auth.userId)
      ) {
        return fail(
          "FORBIDDEN",
          "This session is scheduled for different faculty",
          403,
        );
      }
    } else {
      // class_periods.day_of_week is ISO 1=Mon..7=Sun (never getUTCDay 0..6).
      const dow = istWeekdayNumber(sessionDate);
      const { rows } = await query<{ faculty_id: string | null }>(
        `SELECT faculty_id::text FROM public.class_periods
          WHERE class_id = $1::uuid AND period_no = $2 AND day_of_week = $3
          LIMIT 1`,
        [classId, periodNo, dow],
      );
      if (rows.length === 0) {
        return fail(
          "NOT_FOUND",
          "No scheduled session for this class/period/day",
          404,
        );
      }
      if (rows[0].faculty_id && rows[0].faculty_id !== auth.userId) {
        return fail(
          "FORBIDDEN",
          "This session is scheduled for a different faculty",
          403,
        );
      }
    }
  }

  const action = confirmed ? "confirm" : "cancel";
  const result = await recordConfirmation({
    sessionId,
    facultyId: actingFacultyId,
    action,
    actorId: auth.userId,
    classId,
    periodNo,
    sessionDate,
  });

  // On a NEW state change, notify the class's students (same join the
  // /api/class-sessions/[sessionId]/confirm route uses). A cancellation
  // carries the reason so students know the slot is off / rescheduled.
  if (result.changed) {
    try {
      const { rows: cls } = await query<{
        section: string;
        year: number;
        department_id: string;
      }>(
        `SELECT c.section::text AS section, c.year::int AS year, c.department_id::text AS department_id
           FROM public.classes c WHERE c.id = $1::uuid LIMIT 1`,
        [classId],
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
        const { rows: clsName } = await query<{ name: string | null }>(
          `SELECT name FROM public.classes WHERE id = $1::uuid LIMIT 1`,
          [classId],
        );
        const label = clsName[0]?.name ?? `${meta.year}-${meta.section}`;
        const { sendNotification } = await import("@/lib/notification-service");
        for (const s of students) {
          if (confirmed) {
            await sendNotification(
              "class.confirmation.confirmed",
              s.user_id,
              "person",
              { classLabel: label, periodNo, sessionDate, time: "today" },
              ["push", "in_app"],
            );
          } else {
            await sendNotification(
              "class.confirmation.requested",
              s.user_id,
              "person",
              {
                classLabel: label,
                periodNo,
                sessionDate,
                time: "today",
                reason: reason ?? "",
              },
              ["push", "in_app"],
            );
          }
        }
      }
    } catch (e) {
      console.warn(
        "[faculty/attendance/confirm] student notification fire failed:",
        e,
      );
    }
  }

  return ok({
    sessionId,
    status: result.status,
    changed: result.changed,
    reason: confirmed ? null : (reason ?? null),
  });
}

export const POST = withRateLimit(
  withAuthorization(implPost, {
    requiredRole: [
      "faculty",
      "hod",
      "principal",
      "vice_principal",
      "admin",
      "sysadmin",
    ],
  }),
  {
    keyPrefix: "faculty-attendance-confirm",
    maxRequests: 60,
    windowMs: 60_000,
  },
);
