// /api/student/class-confirmations/today
// GET — today's class confirmation states for the caller's enrolled class(es).
//
// Drives the "is this class confirmed?" strip on the student dashboard and
// the /student/today-class page. The faculty confirms (or requests a
// substitute / cancels) via /api/class-sessions/<id>/confirm; this endpoint
// reads the class_confirmations rows for today's periods of the caller's
// classes, joined with the scheduled faculty, so the student can see:
//
//   - CONFIRMED        faculty confirmed they'll teach
//   - CANCELLED        slot is off / rescheduled
//   - SUBSTITUTE_REQ   faculty asked for a substitute
//   - PENDING          no confirmation yet (faculty window = ~1h before start)
//
// No fabricated states: a period with no confirmation row is PENDING, not
// silently "confirmed".

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { toISTDateForCron } from "@/lib/class-session";

export type ConfirmationState =
  | "CONFIRMED"
  | "CANCELLED"
  | "SUBSTITUTE_REQ"
  | "PENDING";

export interface ConfirmationRow {
  classId: string;
  periodNo: number;
  sessionDate: string;
  start: string;
  end: string;
  hall: string | null;
  subjectCode: string | null;
  facultyId: string | null;
  facultyName: string | null;
  state: ConfirmationState;
  confirmedAt: string | null;
  substituteFacultyName: string | null;
  /** Deterministic session id (sha256) — matches the confirm endpoint. */
  sessionId: string | null;
}

async function implGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;

  // The student's enrolled classes.
  const classes = await query<{ class_id: string }>(
    `SELECT DISTINCT c.id::text AS class_id
       FROM public.student_details sd
       JOIN public.users u ON u.id = sd.user_id
       LEFT JOIN public.classes c
         ON c.department_id = sd.department
        AND c.year = sd.year::int
        AND c.section = sd.section
      WHERE u.id = $1::uuid`,
    [auth.userId],
  );
  const classIds = classes.rows.map((r) => r.class_id).filter(Boolean);

  const today = toISTDateForCron(new Date());
  if (classIds.length === 0) {
    return ok({ date: today, periods: [] as ConfirmationRow[] });
  }

  // Use the same session-id derivation as the confirm endpoint so the
  // session_id lines up with class_confirmations.session_id.
  const { sessionIdFor } = await import("@/lib/class-session");

  const out: ConfirmationRow[] = [];
  for (const classId of classIds) {
    // Scheduled periods for today (day_of_week = 1..7 IST).
    const dow =
      ((new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7) + 1;
    const periods = await query<{
      period_no: number;
      start_time: string;
      end_time: string;
      hall: string | null;
      faculty_id: string | null;
      subject_code: string | null;
    }>(
      `SELECT cp.period_no,
              to_char(cp.start_time, 'HH24:MI') AS start_time,
              to_char(cp.end_time, 'HH24:MI') AS end_time,
              cp.hall,
              cp.faculty_id::text AS faculty_id,
              (SELECT fa.subject_code
                 FROM public.faculty_assignments fa
                WHERE fa.class_id = cp.class_id
                  AND fa.faculty_id = cp.faculty_id
                LIMIT 1) AS subject_code
         FROM public.class_periods cp
        WHERE cp.class_id = $1::uuid AND cp.day_of_week = $2
        ORDER BY cp.period_no`,
      [classId, dow],
    );

    for (const p of periods.rows) {
      const facId = p.faculty_id;
      const sessionId = facId
        ? sessionIdFor(classId, p.subject_code, today, p.period_no)
        : null;

      let state: ConfirmationState = "PENDING";
      let confirmedAt: string | null = null;
      let subName: string | null = null;

      if (sessionId && facId) {
        const conf = await query<{
          status: string;
          confirmed_at: string | null;
          substitute_faculty_id: string | null;
        }>(
          `SELECT status, confirmed_at::text AS confirmed_at,
                  substitute_faculty_id::text AS substitute_faculty_id
             FROM public.class_confirmations
            WHERE session_id = $1 AND faculty_id = $2::uuid
            LIMIT 1`,
          [sessionId, facId],
        );
        const c = conf.rows[0];
        if (c) {
          if (c.status === "CONFIRMED") {
            state = "CONFIRMED";
            confirmedAt = c.confirmed_at;
          } else if (c.status === "CANCELLED") {
            state = "CANCELLED";
            confirmedAt = c.confirmed_at;
          } else if (c.status === "SUBSTITUTE_REQUESTED" || c.substitute_faculty_id) {
            state = "SUBSTITUTE_REQ";
            if (c.substitute_faculty_id) {
              const sub = await query<{ name: string }>(
                `SELECT name FROM public.users WHERE id = $1::uuid LIMIT 1`,
                [c.substitute_faculty_id],
              );
              subName = sub.rows[0]?.name ?? null;
            }
          }
        }
      }

      const facName = facId
        ? (
            await query<{ name: string }>(
              `SELECT name FROM public.users WHERE id = $1::uuid LIMIT 1`,
              [facId],
            )
          ).rows[0]?.name ?? null
        : null;

      out.push({
        classId,
        periodNo: p.period_no,
        sessionDate: today,
        start: p.start_time,
        end: p.end_time,
        hall: p.hall,
        subjectCode: p.subject_code,
        facultyId: facId,
        facultyName: facName,
        state,
        confirmedAt,
        substituteFacultyName: subName,
        sessionId,
      });
    }
  }

  out.sort((a, b) => (a.start < b.start ? -1 : 1));
  return ok({ date: today, periods: out });
}

export const GET = withApiChain(implGet, {
  route: "/api/student/class-confirmations/today",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student-class-confirmations", maxRequests: 30, windowMs: 60_000 },
});
