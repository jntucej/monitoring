// GET /api/student/mentor
//
// The student's own mentor / faculty-advisor relationship. Faculty already
// see their mentees and can act on them (/api/faculty/mentees + /act); this
// is the missing inverse: the mentee sees who their mentor is, whether the
// assignment is active, and a light, non-sensitive snapshot (attendance
// runway, open complaints, number of advising notes on file).
//
// Privacy: only the authenticated student's own row is returned. Counseling
// note *content* is never serialised — only a count, so a student knows
// their advisor has notes on file without exposing another student's data
// or private institutional notes.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

interface MentorRow {
  assignment_id: string;
  status: string;
  academic_year: number | null;
  mentor_id: string;
  mentor_name: string | null;
  mentor_email: string | null;
  mentor_department: string | null;
}

async function implGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  const studentId = auth.userId;

  const mentorRes = await query<MentorRow>(
    `SELECT ma.id::text AS assignment_id,
            ma.status,
            ma.academic_year,
            u.id::text AS mentor_id,
            u.name AS mentor_name,
            u.email AS mentor_email,
            u.department_id AS mentor_department
       FROM public.mentee_assignments ma
       JOIN public.users u ON u.id = ma.mentor_id
      WHERE ma.mentee_id = $1
        AND ma.status = 'ACTIVE'
      ORDER BY ma.academic_year DESC NULLS LAST, ma.created_at DESC
      LIMIT 1`,
    [studentId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as MentorRow[] }; });

  const row = mentorRes.rows[0];

  const attRes = await query<{ present: string; total: string }>(
    `SELECT COUNT(*) FILTER (WHERE LOWER(status) = 'present')::text AS present,
            COUNT(*)::text AS total
       FROM public.attendance_records
      WHERE person_id = $1
        AND date > now() - INTERVAL '60 days'`,
    [studentId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ present: "0", total: "0" }] }); });

  const present = Number(attRes.rows[0]?.present ?? 0);
  const total = Number(attRes.rows[0]?.total ?? 0);
  const attendancePct = total > 0 ? Math.round((present / total) * 100) : null;

  const complaintRes = await query<{ n: string }>(
    `SELECT COUNT(*)::text AS n
       FROM public.complaints
      WHERE (on_behalf_of_id = $1 OR raised_by = $1)
        AND status = 'submitted'`,
    [studentId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ n: "0" }] }); });

  const noteRes = await query<{ n: string }>(
    `SELECT COUNT(*)::text AS n
       FROM public.mentee_counseling_notes
      WHERE student_id = $1`,
    [studentId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ n: "0" }] }); });

  return ok({
    mentor: row
      ? {
          assignmentId: row.assignment_id,
          status: row.status,
          academicYear: row.academic_year,
          id: row.mentor_id,
          name: row.mentor_name ?? "Faculty advisor",
          email: row.mentor_email,
          department: row.mentor_department,
        }
      : null,
    stats: {
      attendancePct,
      openComplaints: Number(complaintRes.rows[0]?.n ?? 0),
      advisingNotes: Number(noteRes.rows[0]?.n ?? 0),
    },
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/student/mentor",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student-mentor", maxRequests: 30, windowMs: 60_000 },
});
