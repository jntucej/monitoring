// src/app/api/admin/departments/[id]/route.ts
// GET /api/admin/departments/:id — full branch view for the Departments console.
//
// Accepts a departments.id UUID, the department code, the short name, or the
// numeric code. Returns the department record, live member roster, aggregate
// infographics (role / year / gender / hostel / status), classes, and the exact
// CSV import keys an operator must use for this branch.
//
// Read-only. Admin/sysadmin only. Server-side Postgres pool.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

interface DepartmentRow {
  id: string;
  name: string;
  code: string;
  numeric_code: string | null;
  short_name: string | null;
  created_at: string;
  updated_at: string | null;
}

interface MemberRow {
  id: string;
  unique_id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  created_at: string;
  roll: string | null;
  year: number | null;
  section: string | null;
  batch: string | null;
  gender: string | null;
  hostel_block: string | null;
  room_number: string | null;
  student_type: string | null;
  student_department: string | null;
  branch: string | null;
  employee_id: string | null;
  designation: string | null;
  is_hod: boolean | null;
  staff_category: string | null;
}

interface AggregateRow {
  total: number;
  active: number;
  students: number;
  faculty: number;
  staff: number;
  joined_30d: number;
}

interface BucketRow {
  key: string | null;
  count: number;
}

/** Extract the [id] path segment from /api/admin/departments/<id>. */
function idFromPath(req: NextRequest): string {
  const segs = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segs[segs.length - 1] ?? "");
}

function toCountMap(rows: BucketRow[]): Record<string, number> {
  return Object.fromEntries(rows.map((r) => [r.key ?? "UNKNOWN", Number(r.count ?? 0)]));
}

export const GET = withApiChain(
  async (req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> => {
    const reference = idFromPath(req).trim();
    if (!reference) {
      return fail("VALIDATION_ERROR", "Department id/code is required.", 400);
    }

    // Resolve by UUID, code, short name, or numeric code. Case-insensitive for
    // human-entered codes.
    const deptRes = await query<DepartmentRow>(
      `SELECT id, name, code, numeric_code, short_name, created_at, updated_at
         FROM public.departments
        WHERE id::text = $1
           OR upper(code) = upper($1)
           OR upper(coalesce(short_name, '')) = upper($1)
           OR coalesce(numeric_code, '') = $1
        LIMIT 1`,
      [reference],
    );
    const department = deptRes.rows[0];
    if (!department) {
      return fail("NOT_FOUND", `Department "${reference}" was not found.`, 404);
    }

    // Every value the importer / older rows may have used for this branch.
    const keys = Array.from(
      new Set(
        [department.id, department.code, department.short_name, department.numeric_code, department.name]
          .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
          .map((v) => v.trim()),
      ),
    );

    const membershipWhere = `(
      u.department_id = ANY($1::text[])
      OR sd.department = ANY($1::text[])
      OR (sd.department IS NULL AND sd.branch = ANY($1::text[]))
    )`;

    const [membersRes, aggregateRes, roleRes, yearRes, genderRes, hostelRes, statusRes, classesRes, branchesRes] =
      await Promise.all([
        query<MemberRow>(
          `SELECT u.id, u.unique_id, u.name, u.email, u.role, u.status, u.created_at,
                  sd.roll, sd.year, sd.section, sd.batch, sd.gender, sd.hostel_block,
                  sd.room_number, sd.student_type, sd.department AS student_department,
                  sd.branch,
                  ed.employee_id, ed.designation, ed.is_hod, ed.staff_category
             FROM public.users u
             LEFT JOIN public.student_details sd ON sd.user_id = u.id
             LEFT JOIN public.employee_details ed ON ed.user_id = u.id
            WHERE ${membershipWhere}
            ORDER BY (u.role = 'student') DESC, (u.role = 'faculty') DESC, u.name ASC
            LIMIT 1000`,
          [keys],
        ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as MemberRow[] }; }),

        query<AggregateRow>(
          `SELECT COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE u.status = 'ACTIVE')::int AS active,
                  COUNT(*) FILTER (WHERE u.role = 'student')::int AS students,
                  COUNT(*) FILTER (WHERE u.role = 'faculty')::int AS faculty,
                  COUNT(*) FILTER (WHERE u.role NOT IN ('student', 'faculty'))::int AS staff,
                  COUNT(*) FILTER (WHERE u.created_at >= NOW() - INTERVAL '30 days')::int AS joined_30d
             FROM public.users u
             LEFT JOIN public.student_details sd ON sd.user_id = u.id
            WHERE ${membershipWhere}`,
          [keys],
        ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as AggregateRow[] }; }),

        query<BucketRow>(
          `SELECT u.role AS key, COUNT(*)::int AS count
             FROM public.users u
             LEFT JOIN public.student_details sd ON sd.user_id = u.id
            WHERE ${membershipWhere}
            GROUP BY u.role ORDER BY count DESC`,
          [keys],
        ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as BucketRow[] }; }),

        query<BucketRow>(
          `SELECT COALESCE(sd.year::text, 'Unknown') AS key, COUNT(*)::int AS count
             FROM public.users u
             LEFT JOIN public.student_details sd ON sd.user_id = u.id
            WHERE ${membershipWhere} AND u.role = 'student'
            GROUP BY COALESCE(sd.year::text, 'Unknown') ORDER BY 1`,
          [keys],
        ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as BucketRow[] }; }),

        query<BucketRow>(
          `SELECT COALESCE(NULLIF(sd.gender, ''), 'Unknown') AS key, COUNT(*)::int AS count
             FROM public.users u
             LEFT JOIN public.student_details sd ON sd.user_id = u.id
            WHERE ${membershipWhere} AND u.role = 'student'
            GROUP BY COALESCE(NULLIF(sd.gender, ''), 'Unknown') ORDER BY count DESC`,
          [keys],
        ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as BucketRow[] }; }),

        query<BucketRow>(
          `SELECT CASE WHEN sd.hostel_block IS NULL OR btrim(sd.hostel_block) = ''
                       THEN 'Day scholar' ELSE 'Hosteller' END AS key,
                  COUNT(*)::int AS count
             FROM public.users u
             LEFT JOIN public.student_details sd ON sd.user_id = u.id
            WHERE ${membershipWhere} AND u.role = 'student'
            GROUP BY 1 ORDER BY count DESC`,
          [keys],
        ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as BucketRow[] }; }),

        query<BucketRow>(
          `SELECT u.status AS key, COUNT(*)::int AS count
             FROM public.users u
             LEFT JOIN public.student_details sd ON sd.user_id = u.id
            WHERE ${membershipWhere}
            GROUP BY u.status ORDER BY count DESC`,
          [keys],
        ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as BucketRow[] }; }),

        query<{ id: string; department_id: string; year: number | null; section: string | null; class_teacher_id: string | null }>(
          `SELECT id, department_id, year, section, class_teacher_id
             FROM public.classes
            WHERE department_id = ANY($1::text[])
            ORDER BY year ASC, section ASC`,
          [keys],
        ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; department_id: string; year: number | null; section: string | null; class_teacher_id: string | null }[] }; }),

        query<{ code: string; short_name: string; full_name: string; is_active: boolean }>(
          `SELECT code, short_name, full_name, is_active
             FROM public.academic_branches
            WHERE upper(code) = ANY($1::text[])
               OR upper(short_name) = ANY($1::text[])
            ORDER BY code ASC`,
          [keys.map((k) => k.toUpperCase())],
        ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; short_name: string; full_name: string; is_active: boolean }[] }; }),
      ]);

    const aggregate = aggregateRes.rows[0] ?? {
      total: 0,
      active: 0,
      students: 0,
      faculty: 0,
      staff: 0,
      joined_30d: 0,
    };

    const members = membersRes.rows;
    const total = Number(aggregate.total ?? 0);
    const hod = members.find((m) => m.is_hod);
    const departmentView = {
      ...department,
      user_count: Number(aggregate.total ?? 0),
      active_count: Number(aggregate.active ?? 0),
      student_count: Number(aggregate.students ?? 0),
      faculty_count: Number(aggregate.faculty ?? 0),
      staff_count: Number(aggregate.staff ?? 0),
      hod_name: hod?.name ?? null,
    };

    return ok({
      department: departmentView,
      stats: {
        total: Number(aggregate.total ?? 0),
        active: Number(aggregate.active ?? 0),
        inactive: Math.max(0, total - Number(aggregate.active ?? 0)),
        students: Number(aggregate.students ?? 0),
        faculty: Number(aggregate.faculty ?? 0),
        staff: Number(aggregate.staff ?? 0),
        joinedLast30Days: Number(aggregate.joined_30d ?? 0),
        byRole: toCountMap(roleRes.rows),
        byYear: toCountMap(yearRes.rows),
        byGender: toCountMap(genderRes.rows),
        byHostel: toCountMap(hostelRes.rows),
        byStatus: toCountMap(statusRes.rows),
      },
      members,
      truncated: total > members.length,
      classes: classesRes.rows,
      academicBranches: branchesRes.rows,
      // The console renders these as copyable chips so the operator uses the
      // SAME key in the CSV that the branch was created with.
      importConfig: {
        departmentId: department.id,
        departmentCode: department.code,
        shortName: department.short_name,
        numericCode: department.numeric_code,
        csvColumns: ["DEPARTMENT ID", "DEPARTMENT"],
        acceptedValues: keys,
        note:
          "Use DEPARTMENT ID = departments.id or DEPARTMENT = department code. Imported students are linked to users.department_id = code.",
      },
      generatedAt: new Date().toISOString(),
    });
  },
  {
    route: "/api/admin/departments/[id]",
    auth: "user",
    requiredRole: ["sysadmin", "admin"],
    rateLimit: { keyPrefix: "dept_detail", maxRequests: 60 },
  },
);
