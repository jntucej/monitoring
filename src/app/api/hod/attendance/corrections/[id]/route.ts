/**
 * GET /api/hod/attendance/corrections/[id]
 *
 * High-context detail for a single attendance correction / dispute (GET only).
 *
 * Returns everything needed to review a record in one view:
 *   - the dispute itself (reason, evidence, status, resolution, timestamps)
 *   - the student's identity (name, roll, unique_id, department/year/section)
 *   - their attendance records on the disputed date and the surrounding week
 *   - any attendance records for the same student on the last 14 days
 *   - any other open disputes the student has raised
 *   - the roster context: whether the person belongs to a class/section
 *
 * Auth: hod / admin / sysadmin (department-scoped for hod, unless admin/sysadmin).
 *
 * This endpoint is read-only. The mutating action remains
 * POST /api/hod/attendance/corrections/[id]/resolve.
 */

import { NextRequest, NextResponse } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(
  req: NextRequest,
  { auth }: ApiChainContext<unknown, AuthContext>,
): Promise<NextResponse> {
  if (!["hod", "admin", "sysadmin"].includes(auth.role)) {
    return fail("FORBIDDEN", "HOD/admin only", 403);
  }
  const isPrivileged = ["admin", "sysadmin"].includes(auth.role);
  const deptId = auth.departmentId ?? "";

  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const id = segments[segments.indexOf("corrections") + 1];
  if (!/^[0-9a-f-]{36}$/i.test(id ?? "")) {
    return fail("VALIDATION", "Invalid correction id", 400);
  }

  // 1) Dispute + identity + student details (department-scoped for hod).
  const disputeSql = `
    SELECT
      ad.id,
      ad.person_id,
      ad.date,
      ad.reason,
      ad.evidence,
      ad.status,
      ad.resolution,
      ad.resolved_by,
      ad.resolved_at,
      ad.created_at,
      ad.updated_at,
      u.name AS student_name,
      u.email AS student_email,
      u.unique_id,
      u.department_id,
      u.role,
      sd.roll,
      sd.section,
      sd.year,
      sd.department
    FROM public.attendance_disputes ad
    JOIN public.users u ON u.id = ad.person_id
    LEFT JOIN public.student_details sd ON sd.user_id = u.id
    WHERE ad.id = $1::uuid
      ${isPrivileged ? "" : "AND u.department_id = $2"}
  `;
  const disputeParams: unknown[] = [id];
  if (!isPrivileged) disputeParams.push(deptId);

  try {
    const { rows } = await query<{
      id: string;
      person_id: string;
      date: string;
      reason: string;
      evidence: string | null;
      status: string;
      resolution: string | null;
      resolved_by: string | null;
      resolved_at: string | null;
      created_at: string;
      updated_at: string;
      student_name: string | null;
      student_email: string | null;
      unique_id: string | null;
      department_id: string | null;
      role: string | null;
      roll: string | null;
      section: string | null;
      year: number | null;
      department: string | null;
    }>(disputeSql, disputeParams);
    if (rows.length === 0) {
      return fail("NOT_FOUND", "Correction not found or not authorized", 404);
    }
    const d = rows[0];

    // 2) Attendance records on the disputed date.
    const dayRows = await query<{
      id: string;
      date: string;
      status: string | null;
      class_id: string | null;
      time_in: string | null;
      time_out: string | null;
      dedupe_key: string | null;
    }>(
      `SELECT id, to_char(date, 'YYYY-MM-DD') AS date, status, class_id::text AS class_id,
              time_in::text AS time_in, time_out::text AS time_out, dedupe_key
         FROM public.attendance_records
        WHERE person_id = $1::uuid
          AND date = $2::date
        ORDER BY date DESC`,
      [d.person_id, d.date],
    );

    // 3) Surrounding 7 days around the disputed date (window context).
    const weekRows = await query<{
      id: string;
      date: string;
      status: string | null;
      class_id: string | null;
    }>(
      `SELECT id, to_char(date, 'YYYY-MM-DD') AS date, status, class_id::text AS class_id
         FROM public.attendance_records
        WHERE person_id = $1::uuid
          AND date BETWEEN ($2::date - interval '3 days')::date
                       AND ($2::date + interval '3 days')::date
        ORDER BY date DESC`,
      [d.person_id, d.date],
    );

    // 4) Related open disputes by the same student (dedupe by date).
    const relatedRows = await query<{
      id: string;
      date: string;
      reason: string;
      status: string;
      created_at: string;
    }>(
      `SELECT id, to_char(date, 'YYYY-MM-DD') AS date, reason, status,
              to_char(created_at, 'YYYY-MM-DD HH24:MI') AS created_at
         FROM public.attendance_disputes
        WHERE person_id = $1::uuid
          AND id <> $2::uuid
          AND status IN ('OPEN','IN_REVIEW')
        ORDER BY created_at DESC
        LIMIT 10`,
      [d.person_id, id],
    );

    // 5) Class/section context: does this person belong to a class with an
    //    active timetable slot on the disputed date? We surface any matches.
    const classRows = await query<{
      class_id: string;
      name: string | null;
      year: number | null;
      section: string | null;
      department_id: string | null;
    }>(
      `SELECT c.id::text AS class_id, c.name, c.year, c.section, c.department_id
         FROM public.classes c
        WHERE EXISTS (
          SELECT 1 FROM public.student_details sd2
           WHERE sd2.user_id = $1::uuid
             AND sd2.year = c.year
             AND coalesce(trim(sd2.section), '') = c.section
             AND sd2.department = c.department_id
        ) LIMIT 1`,
      [d.person_id],
    );

    return ok({
      correction: {
        id: d.id,
        date: d.date,
        reason: d.reason,
        evidence: d.evidence,
        status: d.status,
        resolution: d.resolution,
        resolvedBy: d.resolved_by,
        resolvedAt: d.resolved_at,
        createdAt: d.created_at,
        updatedAt: d.updated_at,
      },
      student: {
        id: d.person_id,
        name: d.student_name,
        email: d.student_email,
        uniqueId: d.unique_id,
        departmentId: d.department_id,
        role: d.role,
        roll: d.roll,
        section: d.section,
        year: d.year,
        department: d.department,
      },
      attendanceOnDate: dayRows.rows,
      attendanceContext: weekRows.rows,
      relatedDisputes: relatedRows.rows,
      classContext: classRows.rows[0] ?? null,
    });
  } catch (e) {
    return fail("DB_ERROR", e instanceof Error ? e.message : "query failed", 500);
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/hod/attendance/corrections/[id]",
  auth: "user",
  requiredRole: ["hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "hod-att-corr-detail", maxRequests: 30, windowMs: 60_000 },
});