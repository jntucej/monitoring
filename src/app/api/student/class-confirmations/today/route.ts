// /api/student/class-confirmations/today
// GET — today's class confirmation states for the caller's enrolled class(es).
//
// Drives the "is this class confirmed?" strip on the student dashboard and
// the /student/today-class page. The faculty confirms (or requests a
// substitute / cancels) via /api/faculty/attendance/confirm; this endpoint
// reads today's PUBLISHED timetable slots for the student's sections (with
// holiday + SKIP_PERIODS/CANCEL_ALL exclusions applied) joined with
// class_confirmations, falling back to the legacy class_periods clock when no
// published timetable exists.
//
// States (never fabricated):
//   - CONFIRMED        faculty confirmed they'll teach
//   - CANCELLED        slot is off / rescheduled
//   - SUBSTITUTE_REQ   faculty asked for a substitute
//   - PENDING          no confirmation yet (faculty window = ~1h before start)

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { sessionIdFor, toISTDateForCron } from "@/lib/class-session";
import { TIMETABLE_TENANT_ID } from "@/lib/timetable-roles";
import { log } from "@/lib/log";
import {
  dayNameForWeekdayNumber,
  istWeekdayNumber,
} from "@/lib/timetable-slots";
import {
  evaluateSlotExclusions,
  loadFeedExclusions,
  loadPublishedSlots,
  loadUserNames,
  resolveStudentFeedSections,
} from "@/lib/timetable-feed";

export type ConfirmationState =
  "CONFIRMED" | "CANCELLED" | "SUBSTITUTE_REQ" | "PENDING";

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

interface ConfirmationDbRow {
  session_id: string;
  faculty_id: string;
  status: string;
  confirmed_at: string | null;
  substitute_faculty_id: string | null;
}

function stateFromConfirmation(row: ConfirmationDbRow | undefined): {
  state: ConfirmationState;
  confirmedAt: string | null;
  substituteFacultyId: string | null;
} {
  if (!row)
    return { state: "PENDING", confirmedAt: null, substituteFacultyId: null };
  if (row.status === "CONFIRMED") {
    return {
      state: "CONFIRMED",
      confirmedAt: row.confirmed_at,
      substituteFacultyId: row.substitute_faculty_id,
    };
  }
  if (row.status === "CANCELLED") {
    return {
      state: "CANCELLED",
      confirmedAt: row.confirmed_at,
      substituteFacultyId: row.substitute_faculty_id,
    };
  }
  if (row.status === "SUBSTITUTE_REQUESTED" || row.substitute_faculty_id) {
    return {
      state: "SUBSTITUTE_REQ",
      confirmedAt: row.confirmed_at,
      substituteFacultyId: row.substitute_faculty_id,
    };
  }
  return {
    state: "PENDING",
    confirmedAt: row.confirmed_at,
    substituteFacultyId: row.substitute_faculty_id,
  };
}

async function implGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const today = toISTDateForCron(new Date());
  const dow = istWeekdayNumber(today);

  // ── Primary source: published Zero-Hardcoded timetable ────────────────────
  const sectionIds = await resolveStudentFeedSections(
    TIMETABLE_TENANT_ID,
    auth.userId,
  );
  const publishedSlots = sectionIds.length
    ? await loadPublishedSlots({
        tenantId: TIMETABLE_TENANT_ID,
        sectionIds,
        dayNames: [dayNameForWeekdayNumber(dow)],
      })
    : null;

  if (publishedSlots) {
    const exclusions = await loadFeedExclusions([today]);
    const activeSlots = publishedSlots.filter((slot) => {
      if (slot.weekdayIso !== dow) return false;
      const exclusion = evaluateSlotExclusions(slot, today, exclusions);
      return (
        !exclusion.isHoliday && !exclusion.isSkipped && !exclusion.isCancelled
      );
    });

    const rows: Array<{
      classId: string;
      periodNo: number;
      start: string;
      end: string;
      hall: string | null;
      subjectCode: string | null;
      facultyId: string | null;
      sessionId: string | null;
    }> = activeSlots.map((slot) => {
      const classId = slot.classId ?? slot.sectionId;
      const facultyId = slot.facultyId;
      const subjectCode = slot.subjectCode || null;
      const sessionId = facultyId
        ? sessionIdFor(classId, subjectCode, today, slot.periodNo)
        : null;
      return {
        classId,
        periodNo: slot.periodNo,
        start: slot.start,
        end: slot.end,
        hall: slot.room,
        subjectCode,
        facultyId,
        sessionId,
      };
    });

    const sessionIds = Array.from(
      new Set(
        rows.map((r) => r.sessionId).filter((id): id is string => Boolean(id)),
      ),
    );
    const facultyIds = Array.from(
      new Set(
        rows.map((r) => r.facultyId).filter((id): id is string => Boolean(id)),
      ),
    );
    const confirmations =
      sessionIds.length && facultyIds.length
        ? await query<ConfirmationDbRow>(
            `SELECT session_id, faculty_id::text AS faculty_id, status,
                    confirmed_at::text AS confirmed_at,
                    substitute_faculty_id::text AS substitute_faculty_id
               FROM public.class_confirmations
              WHERE session_id = ANY($1::text[])
                AND faculty_id = ANY($2::uuid[])`,
            [sessionIds, facultyIds],
          ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as ConfirmationDbRow[] }; })
        : { rows: [] as ConfirmationDbRow[] };
    const confirmationByKey = new Map<string, ConfirmationDbRow>();
    for (const c of confirmations.rows) {
      confirmationByKey.set(`${c.session_id}:${c.faculty_id}`, c);
    }

    const substituteIds = Array.from(
      new Set(
        confirmations.rows
          .map((c) => c.substitute_faculty_id)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const names = await loadUserNames([...facultyIds, ...substituteIds]);

    const periods: ConfirmationRow[] = rows.map((row) => {
      const conf =
        row.sessionId && row.facultyId
          ? confirmationByKey.get(`${row.sessionId}:${row.facultyId}`)
          : undefined;
      const resolved = stateFromConfirmation(conf);
      return {
        classId: row.classId,
        periodNo: row.periodNo,
        sessionDate: today,
        start: row.start,
        end: row.end,
        hall: row.hall,
        subjectCode: row.subjectCode,
        facultyId: row.facultyId,
        facultyName: row.facultyId ? (names.get(row.facultyId) ?? null) : null,
        state: resolved.state,
        confirmedAt: resolved.confirmedAt,
        substituteFacultyName: resolved.substituteFacultyId
          ? (names.get(resolved.substituteFacultyId) ?? null)
          : null,
        sessionId: row.sessionId,
      };
    });

    periods.sort((a, b) => {
      if (a.start !== b.start) return a.start < b.start ? -1 : 1;
      return a.periodNo - b.periodNo;
    });
    return ok({ date: today, periods });
  }

  // ── Fallback: legacy class_periods clock ──────────────────────────────────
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

  if (classIds.length === 0) {
    return ok({ date: today, periods: [] as ConfirmationRow[] });
  }

  const out: ConfirmationRow[] = [];
  for (const classId of classIds) {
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

      let resolved: ConfirmationDbRow | undefined;
      if (sessionId && facId) {
        const conf = await query<ConfirmationDbRow>(
          `SELECT session_id, faculty_id::text AS faculty_id, status,
                  confirmed_at::text AS confirmed_at,
                  substitute_faculty_id::text AS substitute_faculty_id
             FROM public.class_confirmations
            WHERE session_id = $1 AND faculty_id = $2::uuid
            LIMIT 1`,
          [sessionId, facId],
        );
        resolved = conf.rows[0];
      }
      const stateInfo = stateFromConfirmation(resolved);

      let subName: string | null = null;
      if (stateInfo.substituteFacultyId) {
        const sub = await query<{ name: string }>(
          `SELECT name FROM public.users WHERE id = $1::uuid LIMIT 1`,
          [stateInfo.substituteFacultyId],
        );
        subName = sub.rows[0]?.name ?? null;
      }
      const facName = facId
        ? ((
            await query<{ name: string }>(
              `SELECT name FROM public.users WHERE id = $1::uuid LIMIT 1`,
              [facId],
            )
          ).rows[0]?.name ?? null)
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
        state: stateInfo.state,
        confirmedAt: stateInfo.confirmedAt,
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
  rateLimit: {
    keyPrefix: "student-class-confirmations",
    maxRequests: 30,
    windowMs: 60_000,
  },
});
