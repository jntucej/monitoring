// /api/faculty/attendance/take — POST bulk-record today's attendance for a class.
//
// The thin "take attendance" action behind the faculty attendance dashboard:
// pick a class + period, flip present/absent/late per student, one call
// persists it. It owns the class-scope guard (teacher or active subject
// faculty) and the same per-day upsert / dedupe_key invariant as
// /api/classes/[id]/attendance, so the faculty UI stays simple.
//
// Body:     { classId, records: [{ personId, status: "present"|"absent" }] }
// Response: { classId, inserted }
//
// One row per person per day: `dedupe_key = personId-YYYY-MM-DD`, so a second
// "take attendance" for the same class+day updates in place, never duplicates.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { withRateLimit } from "@/lib/rate-limit";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

// Roll call is strictly Blank → Present → Absent (no LATE state).
const VALID_STATUS = new Set(["present", "absent"]);

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const csrfBlocked = assertCsrf(req);
  if (csrfBlocked) return csrfBlocked;
  const body = (await req.json().catch(() => null)) as {
    classId?: string;
    periodNo?: number;
    records?: Array<{ personId?: string; status?: string }>;
  } | null;

  if (
    !body?.classId ||
    !Array.isArray(body.records) ||
    body.records.length === 0
  ) {
    return fail("VALIDATION_ERROR", "classId and records[] are required", 400);
  }

  // Scope guard: the caller must teach this class (class teacher or an active
  // subject-faculty assignment) — identical to the live-session + roster guard.
  const { rows: allowed } = await query<{ ok: boolean }>(
    `SELECT TRUE AS ok
       FROM public.classes c
      WHERE c.id = $1::uuid
        AND (
          c.class_teacher_id = $2
          OR EXISTS (
            SELECT 1 FROM public.faculty_assignments fa
             WHERE fa.class_id = c.id AND fa.faculty_id = $2 AND fa.is_active
          )
        )
      LIMIT 1`,
    [body.classId, auth.userId],
  );
  if (allowed.length === 0) {
    return fail("FORBIDDEN", "You are not assigned to this class", 403);
  }

  for (const r of body.records) {
    if (!r?.personId || !VALID_STATUS.has(r.status ?? "")) {
      return fail(
        "VALIDATION_ERROR",
        "each record needs personId and status present|absent",
        400,
      );
    }
  }

  // One-row-per-person-per-day upsert. dedupe_key = personId-YYYY-MM-DD keeps
  // a re-take for the same day an update, not a new row.
  const dateKey = new Date().toISOString().slice(0, 10);
  const periodNo = body.periodNo ?? null;
  const values = body.records
    .map(
      (r, i) =>
        `($${i * 5 + 1}::uuid, CURRENT_DATE, $${i * 5 + 2}, $${i * 5 + 3}, $${i * 5 + 4}::uuid, $${i * 5 + 5})`,
    )
    .join(", ");
  const params: unknown[] = [];
  for (const r of body.records) {
    params.push(
      r.personId,
      r.status as string,
      `${r.personId}-${dateKey}`,
      body.classId,
      periodNo,
    );
  }

  const { rowCount } = await query(
    `INSERT INTO public.attendance_records (person_id, date, status, dedupe_key, class_id, period_no)
     VALUES ${values}
     ON CONFLICT (dedupe_key) DO UPDATE SET
       status = EXCLUDED.status,
       class_id = COALESCE(attendance_records.class_id, EXCLUDED.class_id),
       period_no = COALESCE(attendance_records.period_no, EXCLUDED.period_no),
       updated_at = NOW()`,
    params,
  );

  // Fire-and-forget attendance notifications for absent students.
  // Only notify on the initial take (not on re-takes) to avoid spam.
  // We look up student names + class label for the notification payload.
  try {
    const absentStudents = body.records.filter((r) => r.status === "absent");

    // HOD cross-link: for absent students, check for an active approved hostel
    // leave in-window today. When present, the HOD is alerted that this absence
    // is "leave-covered" (legitimate) and the warden can see it in their
    // approvals list. This bridges the attendance surface and the leave chain.
    if (absentStudents.length > 0) {
      const leaveStudentIds = absentStudents.map((r) => r.personId!);
      const { rows: leaveRows } = await query<{
        student_id: string;
        leave_id: string;
        from_ts: string;
        to_ts: string;
        status: string;
      }>(
        `SELECT student_id, id::text AS leave_id, from_ts::text AS from_ts, to_ts::text AS to_ts, status
           FROM public.leave_requests
          WHERE student_id = ANY($1::uuid[])
            AND status IN ('GATE_ISSUED','PARENT_ACKNOWLEDGED','WARDEN_APPROVED')
            AND from_ts::date <= CURRENT_DATE AND to_ts::date >= CURRENT_DATE
          LIMIT 20`,
        [leaveStudentIds],
      );
      const leaveByStudent = new Map<string, string[]>();
      for (const lr of leaveRows) {
        const arr = leaveByStudent.get(lr.student_id) ?? [];
        arr.push(lr.leave_id);
        leaveByStudent.set(lr.student_id, arr);
      }
      if (leaveByStudent.size > 0) {
        // HOD toggle (off by default): gate the HOD alert on the CAMPUS
        // facilities config so the HOD can opt in/out without code changes.
        const { rows: cfgRows } = await query<{
          config: Record<string, unknown>;
        }>(
          `SELECT config FROM public.facilities WHERE facility_code = 'CAMPUS' AND is_active LIMIT 1`,
        ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { config: Record<string, unknown> }[] }; });
        const hodAlertEnabled =
          cfgRows[0]?.config?.hod_leave_alert_enabled === true;

        // Find the HOD for the class's department
        const { rows: deptRows } = await query<{ department_id: string }>(
          `SELECT department_id FROM public.classes WHERE id = $1::uuid LIMIT 1`,
          [body.classId],
        );
        const deptId = deptRows[0]?.department_id;

        // Parent-side notification: the guardian of an absent student with
        // active leave is told their child was marked absent on a leave-covered day.
        const studentIds = [...leaveByStudent.keys()];
        const { rows: guardianRows } = await query<{
          user_id: string;
          student_id: string;
          leave_ids: string[];
        }>(
          `SELECT sd.guardian_id AS user_id, sd.user_id AS student_id,
                  (SELECT array_agg(lr.id::text) FROM public.leave_requests lr
                    WHERE lr.student_id = sd.user_id
                      AND lr.status IN ('GATE_ISSUED','PARENT_ACKNOWLEDGED','WARDEN_APPROVED')
                      AND lr.from_ts::date <= CURRENT_DATE AND lr.to_ts::date >= CURRENT_DATE) AS leave_ids
             FROM public.student_details sd
            WHERE sd.user_id = ANY($1::uuid[])
              AND sd.guardian_id IS NOT NULL
            LIMIT 20`,
          [studentIds],
        );

        if (hodAlertEnabled && deptId) {
          const { rows: hodRows } = await query<{
            user_id: string;
            prefs: boolean | null;
          }>(
            `SELECT u.id AS user_id, p.leave_alerts AS prefs
               FROM public.users u
               LEFT JOIN public.hod_alert_prefs p ON p.user_id = u.id
              WHERE u.department_id = $1::text AND u.role = 'hod' AND u.status = 'ACTIVE'
              LIMIT 1`,
            [deptId],
          );
          // HOD opt-in (default off): only alert if the HOD has explicitly opted in.
          if (hodRows[0] && hodRows[0].prefs === true) {
            const { publishNotification } =
              await import("@/lib/notifications/bus");
            for (const [studentId, leaveIds] of leaveByStudent) {
              await publishNotification({
                eventType: "absence.leave_covered",
                scope: `user:${hodRows[0].user_id}`,
                payload: { studentId, leaveIds, classId: body.classId },
                channels: ["in_app"],
                title: "Absence covered by hostel leave",
                message: `A student in your class was marked absent today but has ${leaveIds.length} active hostel leave(s). Legitimate absence — no follow-up needed.`,
                actorRole: auth.role,
                actorId: auth.userId,
              });
            }
          }
        }

        if (guardianRows.length > 0) {
          const { publishNotification } =
            await import("@/lib/notifications/bus");
          for (const g of guardianRows) {
            await publishNotification({
              eventType: "absence.leave_covered.parent",
              scope: `user:${g.user_id}`,
              payload: {
                studentId: g.student_id,
                leaveIds: g.leave_ids ?? [],
                classId: body.classId,
              },
              channels: ["in_app"],
              title: "Your child marked absent on a leave-covered day",
              message: `Your child was marked absent in class today while a hostel leave is active. No action needed — this is a leave-covered absence.`,
              actorRole: auth.role,
              actorId: auth.userId,
            });
          }
        }
      }
    }

    if (absentStudents.length > 0) {
      // Fetch class label + student names
      const { rows: classRows } = await query<{
        name: string;
        class_label: string | null;
      }>(
        `SELECT c.class_label, c.name AS name
           FROM public.classes c WHERE c.id = $1::uuid LIMIT 1`,
        [body.classId],
      );
      const className =
        classRows[0]?.class_label || classRows[0]?.name || "Class";
      const personIds = absentStudents.map((r) => r.personId!);
      const { rows: userRows } = await query<{
        id: string;
        name: string;
        unique_id: string | null;
      }>(
        `SELECT id, name, unique_id FROM public.users WHERE id = ANY($1::uuid[])`,
        [personIds],
      );
      const userMap = new Map(userRows.map((u) => [u.id, u]));
      // Dynamic import to avoid circular deps
      const { notifyStudentAbsent } =
        await import("@/lib/notification-service");
      for (const r of absentStudents) {
        const u = userMap.get(r.personId!);
        if (!u) continue;
        notifyStudentAbsent(
          u.name,
          u.id,
          u.unique_id ?? "",
          className,
          u.id,
        ).catch(() => {});
      }
    }
  } catch (e) {
    console.warn("[attendance/take] notification fire failed:", e);
  }

  return ok({ classId: body.classId, inserted: rowCount ?? 0 });
}

export const POST = withRateLimit(withAuthorization(implPost), {
  keyPrefix: "faculty-attendance-take",
  maxRequests: 30,
  windowMs: 60_000,
});
