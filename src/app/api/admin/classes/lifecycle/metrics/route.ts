// src/app/api/admin/classes/lifecycle/metrics/route.ts
// Real, query-backed metrics for the /admin/classes/lifecycle page.
//
// Every figure comes from a live table; anything this module has no live
// source for is returned as null (the page renders "—", never 0):
//   classes            public.classes (total / active / draft)
//   courses            public.academic_courses (active)
//   registrations      public.student_course_registrations (APPROVED = live)
//   attendance30d      public.attendance_daily (latest recorded day)
//   ciePending         public.marks (INTERNAL/CONTINUOUS still in DRAFT)
//   graduated          public.student_details.completed = TRUE
//
// The old page fetched a non-existent /api/subjects and filled
// term/rollover/completion with hardcoded zeros — that fabrication is gone.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { TIER } from "@/server/policy/roles";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };

async function implGet(_req: NextRequest, _ctx: Ctx) {
  const [
    classesRes,
    coursesRes,
    regRes,
    attRes,
    cieRes,
    gradRes,
  ] = await Promise.all([
    // classes: total + active
    query<{ total: string; active: string }>(
      `SELECT COUNT(*)::text AS total,
              COUNT(*)::text FILTER (WHERE is_active) AS active
         FROM public.classes`,
    ).then((r) => r.rows[0] ?? null).catch(() => null),
    // active academic courses
    query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM public.academic_courses WHERE is_active`,
    ).then((r) => r.rows[0] ?? null).catch(() => null),
    // live (approved) course registrations
    query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM public.student_course_registrations WHERE status = 'APPROVED'`,
    ).then((r) => r.rows[0] ?? null).catch(() => null),
    // attendance rate on the most recent recorded day (class-level)
    query<{ present: string; enrolled: string }>(
      `SELECT COALESCE(SUM(present), 0)::text AS present,
              COALESCE(SUM(enrolled), 0)::text AS enrolled
         FROM public.attendance_daily
        WHERE date = (SELECT MAX(date) FROM public.attendance_daily)`,
    ).then((r) => r.rows[0] ?? null).catch(() => null),
    // CIE / internal marks still in DRAFT (pending entry)
    query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM public.marks
        WHERE exam_type IN ('INTERNAL', 'CONTINUOUS') AND status = 'DRAFT'`,
    ).then((r) => r.rows[0] ?? null).catch(() => null),
    // students flagged graduated
    query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM public.student_details WHERE completed = TRUE`,
    ).then((r) => r.rows[0] ?? null).catch(() => null),
  ]);

  const attRate =
    attRes && Number(attRes.enrolled) > 0
      ? Math.round((Number(attRes.present) / Number(attRes.enrolled)) * 100)
      : null;

  return ok({
    // Stage 1 — create
    classes: classesRes
      ? {
          total: Number(classesRes.total),
          active: Number(classesRes.active),
          drafts: Number(classesRes.total) - Number(classesRes.active),
        }
      : null,
    // Stage 2 — subjects/courses
    courses: coursesRes ? Number(coursesRes.n) : null,
    // Stage 3 — term
    registered: regRes ? Number(regRes.n) : null,
    attendancePct: attRate, // null when no attendance records yet
    ciePending: cieRes ? Number(cieRes.n) : null,
    // Stage 5 — completion
    graduated: gradRes ? Number(gradRes.n) : null,
    // No live source in this system for these: stay null, page shows "—".
    electives: null,
    lowEnrollment: null,
    promoted: null,
    detained: null,
    reAdmitted: null,
  });
}

export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
