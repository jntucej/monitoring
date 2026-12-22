// /api/student/period-feedback
//
// Student-facing period feedback.
//   GET  — today's scheduled periods (server-driven from the class_periods
//          clock, zero hardcoded values), the per-period 30-minute submission
//          window, and the student's past submissions.
//   POST — submit one period's feedback. Server-side guarantees:
//            1. One submission per (student, period) — enforced by the DB
//               UNIQUE(student_id, period_id) constraint, not client state.
//            2. Accepted only inside the 30-min window that opens at period
//               end (server computes the window, not the client).
//            3. A behaviour-concern / "no"/"different" class involving
//               misconduct is split into a separate, access-controlled
//               confidential_incidents record — not stored in the
//               student-visible row.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { toISTDateForCron } from "@/lib/class-session";

const WINDOW_MINUTES = 30;

interface PeriodRow {
  class_id: string;
  period_no: number;
  day_of_week: number;
  start_time: string;
  end_time: string;
  hall: string | null;
  subject_code: string | null;
  faculty_name: string | null;
  slot_status: string | null;
  period_key: string;
  windowOpen: boolean;
  windowClosesIn: number;
  alreadySubmitted: boolean;
}

interface Body {
  periodKey: string; // "classId-periodNo-YYYY-MM-DD"
  conducted: "yes" | "partially" | "no" | "different";
  teaching?: Record<string, number>;
  activities?: string[];
  learning?: string;
  additional?: string;
  incident?: "no" | "yes";
  incidentCategory?: string;
  incidentDescription?: string;
}

// ── GET ──────────────────────────────────────────────────────────────────────
async function implGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const now = new Date();
  const today = toISTDateForCron(now);

  // Student's class id, same join the confirmations route uses.
  const classRes = await query<{ class_id: string }>(
    `SELECT c.id AS class_id
       FROM public.student_details sd
       JOIN public.users u ON u.id = sd.user_id
       JOIN public.classes c
         ON c.department_id = sd.department
        AND c.year = sd.year::int
        AND c.section = sd.section
      WHERE u.id = $1::uuid`,
    [auth.userId],
  );
  const classIds = classRes.rows.map((r) => r.class_id).filter(Boolean);

  if (classIds.length === 0) {
    return ok({
      date: today,
      periods: [] as PeriodRow[],
      windowMinutes: WINDOW_MINUTES,
      mySubmissions: [] as unknown[],
    });
  }

  // Today's periods (day_of_week = today), subject + faculty resolved.
  const dow = new Date().getDay(); // 0=Sun
  const dowDb = dow === 0 ? 7 : dow;
  const periodsRes = await query<{
    class_id: string;
    period_no: number;
    start_time: string;
    end_time: string;
    hall: string | null;
    subject_code: string | null;
    faculty_name: string | null;
    slot_status: string | null;
    day_of_week: number;
  }>(
    `SELECT cp.class_id::text AS class_id,
            cp.period_no,
            to_char(cp.start_time, 'HH24:MI') AS start_time,
            to_char(cp.end_time,   'HH24:MI') AS end_time,
            cp.hall,
            cp.day_of_week,
            fa.subject_code,
            (SELECT u.name FROM public.users u WHERE u.id = cp.faculty_id LIMIT 1) AS faculty_name,
            cp.slot_status
       FROM public.class_periods cp
       LEFT JOIN public.faculty_assignments fa
         ON fa.class_id = cp.class_id AND fa.faculty_id = cp.faculty_id
      WHERE cp.class_id = ANY($1::uuid[])
        AND cp.day_of_week = $2
      ORDER BY cp.class_id, cp.period_no`,
    [classIds, dowDb],
  );

  const nowSec =
    now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  const periods: PeriodRow[] = periodsRes.rows.map((p) => {
    const [eh, em] = p.end_time.split(":").map(Number);
    const openSec = eh * 3600 + em * 60;
    const closeSec = openSec + WINDOW_MINUTES * 60;
    const open = nowSec >= openSec;
    const closed = nowSec >= closeSec;
    const periodKey = `${p.class_id}-${p.period_no}-${today}`;
    return {
      class_id: p.class_id,
      period_no: p.period_no,
      day_of_week: p.day_of_week,
      start_time: p.start_time,
      end_time: p.end_time,
      hall: p.hall,
      subject_code: p.subject_code,
      faculty_name: p.faculty_name,
      slot_status: p.slot_status,
      period_key: periodKey,
      windowOpen: open && !closed,
      windowClosesIn: closed ? 0 : Math.max(0, Math.round((closeSec - nowSec) / 1000)),
      alreadySubmitted: false,
    };
  });

  // Past submissions by this student ("My submissions" data source).
  const mySubmissions = await query<{
    id: string;
    period_key: string;
    session_date: string;
    conducted: string;
    learning: string | null;
    incident_category: string | null;
    incident_severity: string | null;
    submitted_at: string;
  }>(
    `SELECT v.id::text,
            concat(v.class_id::text, '-', v.period_no, '-', v.session_date::text) AS period_key,
            to_char(v.session_date, 'YYYY-MM-DD') AS session_date,
            v.conducted,
            v.learning,
            v.incident_category,
            v.incident_severity,
            to_char(v.submitted_at, 'YYYY-MM-DD HH24:MI') AS submitted_at
       FROM public.v_my_period_submissions v
       WHERE v.student_id = $1::uuid
       ORDER BY v.session_date DESC, v.period_no DESC
       LIMIT 100`,
    [auth.userId],
  );

  const submittedKeys = new Set(mySubmissions.rows.map((r) => r.period_key));
  for (const p of periods) {
    p.alreadySubmitted = submittedKeys.has(p.period_key);
  }

  return ok({
    date: today,
    periods,
    windowMinutes: WINDOW_MINUTES,
    mySubmissions: mySubmissions.rows,
  });
}

// ── POST ─────────────────────────────────────────────────────────────────────
async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return fail("BAD_REQUEST", "Invalid JSON body", 400);
  }

  if (!body.periodKey || !body.conducted) {
    return fail("BAD_REQUEST", "periodKey and conducted are required", 400);
  }

  const [classId, periodNoStr, sessionDate] = body.periodKey.split("-");
  const periodNo = Number(periodNoStr);
  if (!classId || !Number.isInteger(periodNo) || !sessionDate) {
    return fail("BAD_REQUEST", "Malformed periodKey (expected classId-periodNo-YYYY-MM-DD)", 400);
  }

  const today = toISTDateForCron(new Date());
  if (sessionDate !== today) {
    return fail("WINDOW_CLOSED", "This period's date is not today; submission not available", 409);
  }

  // Verify the period belongs to this student's class today.
  const dowDb =
    (() => {
      const d = new Date().getDay();
      return d === 0 ? 7 : d;
    })();
  const cls = await query<{ class_id: string; end_time: string }>(
    `SELECT c.id AS class_id, to_char(p.end_time,'HH24:MI') AS end_time
       FROM public.student_details sd
       JOIN public.users u ON u.id = sd.user_id
       JOIN public.classes c
         ON c.department_id = sd.department
        AND c.year = sd.year::int
        AND c.section = sd.section
       JOIN public.class_periods p
         ON p.class_id = c.id AND p.period_no = $1 AND p.day_of_week = $2
      WHERE sd.user_id = $3::uuid AND c.id::text = $4`,
    [periodNo, dowDb, auth.userId, classId],
  );
  if (cls.rows.length === 0) {
    return fail("NOT_FOUND", "Period does not belong to your class today", 404);
  }

  // Window check: now must be between end_time and end_time + 30 min.
  const [eh, em] = cls.rows[0].end_time.split(":").map(Number);
  const now = new Date();
  const nowSec =
    now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const openSec = eh * 3600 + em * 60;
  const closeSec = openSec + WINDOW_MINUTES * 60;
  if (nowSec < openSec) {
    return fail("WINDOW_NOT_OPEN", "Submission opens when the period ends", 409);
  }
  if (nowSec > closeSec) {
    return fail("WINDOW_CLOSED", "Submission window (30 min after period end) has closed", 409);
  }

  // Does this raise a confidential incident?
  const needsIncident =
    body.incident === "yes" ||
    (body.conducted !== "yes" && body.incidentCategory != null);
  const severity =
    body.incident === "yes" ||
    ["Humiliation", "Threatening behaviour", "Abusive language"].includes(
      body.incidentCategory ?? "",
    )
      ? "HIGH"
      : "NORMAL";

  // 2) Enforce "one active submission at a time": the student may have at
  //    most ONE row with status SUBMITTED (not yet reviewed). A second
  //    submission while one is pending is a CONFLICT, not a silent second
  //    write. Reviewed/archived rows do NOT block a new submission.
  const pending = await query<{ id: string }>(
    `SELECT id FROM public.period_feedback
      WHERE student_id = $1::uuid AND status = 'SUBMITTED'
      LIMIT 1`,
    [auth.userId],
  );
  if (pending.rows.length > 0) {
    return fail(
      "ALREADY_SUBMITTED",
      "You already have a pending feedback submission — one active submission at a time",
      409,
    );
  }
  //    period_id is a stable synthetic uuid derived from
  //    (class_id, period_no, session_date) so the UNIQUE(student_id,
  //    period_id) constraint gives one submission per student per period.
  //    Two-phase: look up the stable period_id in a small registry table;
  //    create it on first use so every student submitting for the same
  //    period on the same day shares the same period_id.
  await query(
    `CREATE TABLE IF NOT EXISTS public.period_id_registry (
       period_id UUID PRIMARY KEY,
       class_id UUID NOT NULL,
       period_no INTEGER NOT NULL,
       session_date DATE NOT NULL,
       UNIQUE (class_id, period_no, session_date)
     )`,
  );
  const reg = await query<{ period_id: string }>(
    `INSERT INTO public.period_id_registry (period_id, class_id, period_no, session_date)
     SELECT gen_random_uuid(), $1::uuid, $2, $3::date
     ON CONFLICT (class_id, period_no, session_date) DO NOTHING
     RETURNING period_id`,
    [classId, periodNo, sessionDate],
  );
  const periodUuid: string =
    reg.rows[0]?.period_id ??
    (
      await query<{ period_id: string }>(
        `SELECT period_id FROM public.period_id_registry
          WHERE class_id = $1::uuid AND period_no = $2 AND session_date = $3::date`,
        [classId, periodNo, sessionDate],
      )
    ).rows[0].period_id;

  const ins = await query<{ id: string }>(
    `INSERT INTO public.period_feedback
       (student_id, period_id, class_id, period_no, session_date, conducted,
        teaching_ratings, activities, learning, additional, is_confidential)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5::date, $6,
             $7, $8, $9, $10, $11)
     ON CONFLICT (student_id, period_id) DO NOTHING
     RETURNING id`,
    [
      auth.userId,
      periodUuid,
      classId,
      periodNo,
      sessionDate,
      body.conducted,
      JSON.stringify(body.teaching ?? {}),
      JSON.stringify(body.activities ?? []),
      body.learning ?? null,
      body.additional ?? null,
      needsIncident,
    ],
  );

  if (ins.rowCount === 0) {
    // Dedup fired: this student already submitted for this period.
    const existing = await query<{ id: string }>(
      `SELECT id FROM public.period_feedback
        WHERE student_id = $1::uuid AND class_id = $2::uuid
          AND period_no = $3 AND session_date = $4::date
        LIMIT 1`,
      [auth.userId, classId, periodNo, sessionDate],
    );
    return ok({
      alreadySubmitted: true,
      feedbackId: existing.rows[0]?.id,
      message: "You already submitted feedback for this period",
    });
  }

  // 2) Split a behaviour/misconduct concern into a confidential record.
  let incidentId: string | undefined;
  if (needsIncident) {
    const ci = await query<{ id: string }>(
      `INSERT INTO public.confidential_incidents
         (period_feedback_id, student_id, class_id, category, description, severity, status)
       VALUES ($1, $2::uuid, $3::uuid, $4, $5, $6, 'OPEN')
       RETURNING id`,
      [
        ins.rows[0].id,
        auth.userId,
        classId,
        body.incidentCategory ?? "Other misconduct",
        body.incidentDescription ?? null,
        severity,
      ],
    );
    incidentId = ci.rows[0]?.id;

    // Route the confidential record to the governance owner.
    await query(
      `INSERT INTO public.routed_governance_tickets
         (action_key, action_label, required_owner, routed_by, status, reason)
       VALUES ('CEJ_CONFIDENTIAL_INCIDENT', 'Confidential class incident',
               'principal', $1::uuid, 'ROUTED', $2)`,
      [
        auth.userId,
        `Confidential incident for period ${body.periodKey} (severity ${severity})`,
      ],
    );
  }

  return ok({
    alreadySubmitted: false,
    feedbackId: ins.rows[0].id,
    incidentId,
    message: incidentId
      ? "Feedback recorded; a confidential incident was filed and routed to the principal"
      : "Feedback recorded",
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/student/period-feedback",
  auth: "user",
  requiredRole: ["student"],
});

export const POST = withApiChain(implPost, {
  route: "/api/student/period-feedback",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: {
    keyPrefix: "student-period-feedback",
    maxRequests: 20,
    windowMs: 60_000,
  },
});
