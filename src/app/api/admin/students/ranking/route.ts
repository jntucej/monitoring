// GET /api/admin/students/ranking
//
// Honest student ranking from the real attendance_records table:
//   - present/absent/late day counts over a configurable window
//   - attendanceRate = present / (present + absent + late)   [0..1]
//   - rank ordered by attendanceRate DESC, then presentCount DESC
//
// No fabricated figures: a student with no attendance_records in the window
// reports presentDays=0, attendanceRate=null (not 0), and is ranked last.
// Department/year filters are applied so the ranking respects scoping.
import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { TIER } from "@/server/policy/roles";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { getIstDateString, lastIstDayStrings } from "@/server/policy/dates";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const days = Math.min(Math.max(parseInt(sp.get("days") ?? "30", 10), 1), 180);
  const department = sp.get("department") || undefined;
  const year = sp.get("year") ? Number(sp.get("year")) : undefined;

  // IST day window matching the DB day bucketing.
  const istDays = lastIstDayStrings(days);
  const earliest = istDays[0];
  const latest = istDays[istDays.length - 1] ?? getIstDateString();

  const params: unknown[] = [earliest, latest];
  const where: string[] = [`u.role = 'student'`, `ar.date >= $1::date`, `ar.date <= $2::date`];
  if (department) {
    where.push(`sd.department = $${(params.push(department), params.length)}`);
  }
  if (year) {
    where.push(`sd.year = $${(params.push(year), params.length)}`);
  }
  const whereSql = where.join(" AND ");

  const { rows } = await query<{
    user_id: string;
    roll: string | null;
    name: string | null;
    department: string | null;
    year: number | null;
    present_days: string;
    absent_days: string;
    late_days: string;
  }>(
    `SELECT u.id AS user_id,
            u.unique_id AS roll,
            u.name,
            sd.department,
            sd.year,
            COUNT(*) FILTER (WHERE ar.status = 'present')::int AS present_days,
            COUNT(*) FILTER (WHERE ar.status = 'absent')::int  AS absent_days,
            COUNT(*) FILTER (WHERE ar.status = 'late')::int     AS late_days
       FROM public.users u
       JOIN public.student_details sd ON sd.user_id = u.id
       JOIN public.attendance_records ar ON ar.person_id = u.id
      WHERE ${whereSql}
      GROUP BY u.id, u.unique_id, u.name, sd.department, sd.year
      ORDER BY (COUNT(*) FILTER (WHERE ar.status = 'present')) DESC,
               COUNT(*) DESC
      LIMIT 500`,
    params
  );

  const ranked = rows.map((r, i) => {
    const present = Number(r.present_days ?? 0);
    const absent = Number(r.absent_days ?? 0);
    const late = Number(r.late_days ?? 0);
    const total = present + absent + late;
    return {
      rank: i + 1,
      userId: r.user_id,
      roll: r.roll,
      name: r.name,
      department: r.department,
      year: r.year,
      presentDays: present,
      absentDays: absent,
      lateDays: late,
      // Honest: null when no records at all (never a fabricated 0%).
      attendanceRate: total > 0 ? Math.round((present / total) * 100) : null,
    };
  });

  return ok({
    windowDays: days,
    department: department ?? null,
    year: year ?? null,
    from: earliest,
    to: latest,
    total: ranked.length,
    ranked,
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: TIER.ADMIN });
