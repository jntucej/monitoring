import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

function relativeAge(iso: string, now: number): string {
  const ms = now - new Date(iso).getTime();
  const m = Math.floor(ms / 60_000);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  // M:1 wiring — an HOD may chair multiple departments. Resolve the effective
  // set (home code + junction rows), then scope KPIs to ?department=<code>
  // when given, otherwise merge across all chaired departments.
  const junction = await query<{ department_id: string }>(
    `SELECT DISTINCT department_id FROM user_departments WHERE user_id = $1::uuid`,
    [auth.userId]
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { department_id: string }[] }; });
  const homeCode = auth.departmentId ? [auth.departmentId] : [];
  const allDepts = Array.from(new Set([...homeCode, ...junction.rows.map((r) => r.department_id)]));

  const requestedDept = req.nextUrl.searchParams.get("department");
  const deptCodes =
    requestedDept && allDepts.includes(requestedDept) ? [requestedDept] : allDepts;
  const deptIn = deptCodes.length > 0 ? deptCodes : [auth.departmentId ?? ""];

  // Single-code fallback for queries that can't take ANY($1::text[]) (ranking CTE).
  const deptId = requestedDept ?? allDepts[0] ?? auth.departmentId;
  if (!deptId) {
    return ok({
      empty: true,
      requestedDepartment: null,
      departments: [],
      counts: { pending: 0, escalated: 0, overdue: 0, todayDecisions: 0 },
      priorityItems: [],
      faculty: { total: 0, presentToday: 0, lateToday: 0, absentToday: 0, needsAttention: 0 },
      students: { total: 0, onCampus: 0, offCampus: 0 },
      pulse: { myRate: 0, collegeAvg: 0, myRank: 0, totalDepts: 0 },
      schedule: [],
      insights: { thisWeek: 0, lastWeek: 0, avgResponseSec: 0 },
      liveClasses: [],
      overallAttendanceRate: 0,
    });
  }

  const [countsRes, priorityRes, facultyRes, studentsRes, pulseRes, scheduleRes, liveClassesRes, insightsRes] =
    await Promise.all([
      // Approval counts for this department
      query<{
        pending: string;
        escalated: string;
        overdue: string;
        today_decisions: string;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE p.current_stage = 'hod' AND p.status = 'PENDING') AS pending,
           COUNT(*) FILTER (WHERE p.current_stage = 'hod' AND p.status = 'ESCALATED') AS escalated,
           COUNT(*) FILTER (
             WHERE p.current_stage = 'hod'
               AND p.status IN ('PENDING','ESCALATED')
               AND sla_deadline IS NOT NULL
               AND sla_deadline < NOW()
           ) AS overdue,
           COUNT(*) FILTER (
             WHERE p.current_stage = 'hod'
               AND p.status IN ('APPROVED','REJECTED')
               AND p.updated_at::date = CURRENT_DATE
           ) AS today_decisions
         FROM permissions p
         JOIN users u ON u.id = p.requester_user_id
         WHERE u.department_id = ANY($1::text[])`,
        [deptIn]
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({
        rows: [{ pending: "0", escalated: "0", overdue: "0", today_decisions: "0" }],
      }); }),

      // Top-priority approvals
      query<{
        id: string;
        ticket_number: string;
        workflow_type: string;
        reason: string | null;
        sla_deadline: string | null;
        created_at: string;
        student_name: string | null;
        impacted_count: string;
      }>(
        `SELECT p.id, p.ticket_number, p.workflow_type, p.reason, p.sla_deadline,
                p.created_at, u.name AS student_name,
                (SELECT COUNT(*) FROM users
                 WHERE department_id = ANY($2::text[]) AND role = 'student' AND status = 'ACTIVE') AS impacted_count
           FROM permissions p
           JOIN users u ON u.id = p.requester_user_id
          WHERE u.department_id = ANY($1::text[])
            AND p.current_stage = 'hod'
            AND p.status IN ('PENDING','ESCALATED')
          ORDER BY p.sla_deadline ASC NULLS LAST, p.created_at ASC
          LIMIT 20`,
        [deptIn, deptIn]
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; }),

      // Faculty needing attention
      query<{
        total: string;
        present_today: string;
        late_today: string;
        absent_today: string;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE u.status = 'ACTIVE') AS total,
           COUNT(*) FILTER (WHERE EXISTS (
             SELECT 1 FROM movement_logs ml
             WHERE ml.user_id = u.id
               AND ml.direction = 'IN'
               AND ml.timestamp::date = CURRENT_DATE
           )) AS present_today,
           COUNT(*) FILTER (WHERE EXISTS (
             SELECT 1 FROM movement_logs ml
             WHERE ml.user_id = u.id
               AND ml.direction = 'IN'
               AND ml.timestamp::date = CURRENT_DATE
               AND ml.timestamp::time > TIME '09:15'
           )) AS late_today,
           COUNT(*) FILTER (WHERE NOT EXISTS (
             SELECT 1 FROM movement_logs ml
             WHERE ml.user_id = u.id
               AND ml.direction = 'IN'
               AND ml.timestamp::date = CURRENT_DATE
           )) AS absent_today
         FROM users u
         WHERE u.department_id = ANY($1::text[])
           AND u.role IN ('faculty','hod')
           AND u.status = 'ACTIVE'`,
        [deptIn]
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({
        rows: [{ total: "0", present_today: "0", late_today: "0", absent_today: "0" }],
      }); }),

      // Student counts for the department
      query<{ total: string; on_campus: string; off_campus: string }>(
        `SELECT
           COUNT(*) FILTER (WHERE u.status = 'ACTIVE') AS total,
           COUNT(*) FILTER (WHERE co.current_status = 'IN') AS on_campus,
           COUNT(*) FILTER (WHERE co.current_status = 'OUT') AS off_campus
         FROM users u
         LEFT JOIN campus_occupancy co ON co.user_id = u.id
         WHERE u.department_id = ANY($1::text[])
           AND u.role = 'student'`,
        [deptIn]
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ total: "0", on_campus: "0", off_campus: "0" }] }); }),

      // Department ranking vs peers (today's attendance)
      query<{
        my_dept: string;
        my_rate: string;
        college_avg: string;
        my_rank: string;
        total_depts: string;
      }>(
        `WITH stats AS (
           SELECT u.department_id,
             ROUND(100.0 * COUNT(*) FILTER (WHERE EXISTS (
               SELECT 1 FROM movement_logs ml
               WHERE ml.user_id = u.id
                 AND ml.direction = 'IN'
                 AND ml.timestamp::date = CURRENT_DATE
             )) / NULLIF(COUNT(*), 0), 1) AS rate
           FROM users u
           WHERE u.role IN ('student','faculty','hod')
             AND u.status = 'ACTIVE'
             AND u.department_id IS NOT NULL
           GROUP BY u.department_id
         ),
         ranked AS (
           SELECT department_id, rate,
                  RANK() OVER (ORDER BY rate DESC NULLS LAST) AS rnk,
                  ROUND(AVG(rate) OVER (), 1) AS avg_rate,
                  COUNT(*) OVER () AS total
           FROM stats
         )
         SELECT department_id AS my_dept, rate AS my_rate,
                avg_rate AS college_avg, rnk AS my_rank, total AS total_depts
           FROM ranked
          WHERE department_id = ANY($1::text[])
          ORDER BY rate DESC
          LIMIT 1`,
        [deptIn]
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({
        rows: [{ my_dept: deptId, my_rate: "0", college_avg: "0", my_rank: "0", total_depts: "0" }],
      }); }),

      // Today's class schedule
      query<{
        id: string;
        subject: string;
        section: string;
        room: string | null;
        starts_at: string;
        ends_at: string;
        marked: boolean;
      }>(
        `SELECT c.id, COALESCE(c.name, c.section) AS subject, c.section,
                c.room_number AS room,
                '09:00' AS starts_at,
                '10:00' AS ends_at,
                EXISTS (
                  SELECT 1 FROM attendance_records ar
                  WHERE ar.person_id = $1
                    AND ar.date = CURRENT_DATE
                    AND ar.meta->>'class_id' = c.id::text
                ) AS marked
           FROM classes c
           WHERE c.class_teacher_id = $1
             AND c.is_active = TRUE
           ORDER BY c.section`,
        [auth.userId]
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; }),

      // Live classes: today's sessions with status
      query<{
        id: string;
        classLabel: string;
        period: number;
        facultyName: string;
        facultyId: string | null;
        startTime: string;
        endTime: string;
        status: string;
      }>(
        `SELECT c.id::text AS id,
                COALESCE(c.name, c.section) AS classLabel,
                1 AS period,
                COALESCE(u.name, 'Unassigned') AS facultyName,
                u.id::text AS facultyId,
                '09:00' AS startTime,
                '10:00' AS endTime,
                CASE
                  WHEN EXISTS (
                      SELECT 1 FROM attendance_records ar
                       WHERE ar.person_id = u.id
                         AND ar.date = CURRENT_DATE
                         AND ar.meta->>'class_id' = c.id::text
                       LIMIT 1
                   ) THEN 'live'
                  ELSE 'upcoming'
                END AS status
           FROM classes c
           LEFT JOIN users u ON u.id = c.class_teacher_id
           WHERE c.class_teacher_id = $1
             AND c.is_active = TRUE
           ORDER BY c.section
           LIMIT 10`,
        [auth.userId]
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; }),

      // Personal pace vs. previous 7d (insights) — mirrors the VP dashboard
      // but scoped to this HOD's department and the 'hod' approval stage.
      query<{ this_week: string; last_week: string; avg_response_sec: string }>(
        `WITH buckets AS (
           SELECT
             COUNT(*) FILTER (WHERE p.updated_at >= NOW() - INTERVAL '7 days') AS this_week,
             COUNT(*) FILTER (
               WHERE p.updated_at >= NOW() - INTERVAL '14 days'
                 AND p.updated_at <  NOW() - INTERVAL '7 days'
             ) AS last_week
           FROM permissions p
           JOIN users u ON u.id = p.requester_user_id
           WHERE p.current_stage = 'hod'
             AND p.status IN ('APPROVED','REJECTED')
             AND u.department_id = ANY($1::text[])
         )
         SELECT this_week, last_week,
           COALESCE((SELECT AVG(EXTRACT(EPOCH FROM (p.updated_at - p.created_at)))
                    FROM permissions p
                    JOIN users u ON u.id = p.requester_user_id
                    WHERE p.current_stage = 'hod'
                      AND p.status IN ('APPROVED','REJECTED')
                      AND u.department_id = ANY($1::text[])
                      AND p.updated_at >= NOW() - INTERVAL '7 days'), 0)::numeric AS avg_response_sec
         FROM buckets`,
        [deptIn]
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ this_week: "0", last_week: "0", avg_response_sec: "0" }] }); }),
    ]);

  const c = countsRes.rows[0];
  const f = facultyRes.rows[0];
  const s = studentsRes.rows[0];
  const p = pulseRes.rows[0];
  const ins = insightsRes.rows[0] ?? { this_week: "0", last_week: "0", avg_response_sec: "0" };
  const now = Date.now();

  const deptNames = await query<{ code: string; name: string | null }>(
    `SELECT code, name FROM departments WHERE code = ANY($1::text[])`,
    [deptIn]
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; name: string | null }[] }; });
  const nameMap = new Map(deptNames.rows.map((r) => [r.code, r.name ?? r.code]));

  return ok({
    requestedDepartment: requestedDept ?? null,
    departments: deptIn.map((code) => ({ code, name: nameMap.get(code) ?? code })),
    counts: {
      pending: Number(c.pending),
      escalated: Number(c.escalated),
      overdue: Number(c.overdue),
      todayDecisions: Number(c.today_decisions),
    },
    priorityItems: priorityRes.rows.map((r) => ({
      id: r.id,
      ticket: r.ticket_number,
      subject: r.student_name
        ? `${r.student_name} · ${r.reason ?? r.workflow_type}`
        : `${r.ticket_number} · ${r.workflow_type}`,
      slaDeadline: r.sla_deadline,
      age: relativeAge(r.created_at, now),
      href: `/hod/approvals/pending?ticket=${encodeURIComponent(r.ticket_number)}`,
      impactedStudents: Number(r.impacted_count),
    })),
    faculty: {
      total: Number(f.total),
      presentToday: Number(f.present_today),
      lateToday: Number(f.late_today),
      absentToday: Number(f.absent_today),
      needsAttention: Number(f.absent_today) + Number(f.late_today),
    },
    students: {
      total: Number(s.total),
      onCampus: Number(s.on_campus),
      offCampus: Number(s.off_campus),
    },
    pulse: {
      myRate: Number(p.my_rate),
      collegeAvg: Number(p.college_avg),
      myRank: Number(p.my_rank),
      totalDepts: Number(p.total_depts),
    },
    schedule: scheduleRes.rows.map((r) => ({
      id: r.id,
      subject: r.subject,
      section: r.section,
      room: r.room,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      marked: r.marked,
    })),
    insights: {
      thisWeek: Number(ins.this_week),
      lastWeek: Number(ins.last_week),
      avgResponseSec: Number(ins.avg_response_sec),
    },
    liveClasses: liveClassesRes.rows.map((r) => ({
      id: r.id,
      classLabel: r.classLabel,
      period: r.period,
      facultyName: r.facultyName,
      facultyId: r.facultyId ?? undefined,
      startTime: r.startTime,
      endTime: r.endTime,
      status: r.status,
      attendanceRate: undefined as number | undefined,
    })),
    overallAttendanceRate: Number(pulseRes.rows[0]?.my_rate ?? 0) || 0,
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["hod", "principal", "admin", "sysadmin"],
});
