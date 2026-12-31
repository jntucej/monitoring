// src/app/api/hod/class/[id]/set-cr/route.ts
// HOD sets/clears the class representative (CR) for a student in one of their
// classes. POST { student_id, is_cr? }.
//
// Department isolation (fixed): the route previously updated student_details
// by user_id alone with NO department check and IGNORED the [id] class param,
// so any HOD could set the CR of a student in ANY department. It now:
//   1. Resolves the HOD's full chaired-department set (home + user_departments).
//   2. Verifies the target student is enrolled in the [id] class.
//   3. Verifies that class belongs to one of the HOD's departments.
//   4. Fails closed with 403 for an out-of-scope student or class.
// Admin/sysadmin are institution-wide and bypass the department check.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

function getId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  // …/hod/class/[id]/set-cr  →  the id is the segment before "set-cr"
  const idx = segments.lastIndexOf("set-cr");
  return idx > 0 ? decodeURIComponent(segments[idx - 1]) : "";
}

/** Resolve the full set of department codes this caller chairs (home + junction). */
async function chairedDepartments(userId: string): Promise<string[]> {
  const codes = new Set<string>();
  const home = await query<{ department_id: string | null }>(
    `SELECT department_id FROM public.users WHERE id = $1::uuid LIMIT 1`,
    [userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as { department_id: string | null }[] }); });
  const homeCode = home.rows[0]?.department_id;
  if (homeCode) codes.add(homeCode);

  const junction = await query<{ department_id: string }>(
    `SELECT department_id FROM public.user_departments WHERE user_id = $1::uuid`,
    [userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as { department_id: string }[] }); });
  for (const r of junction.rows) if (r.department_id) codes.add(r.department_id);

  return Array.from(codes);
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const classId = getId(req);
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!classId || !UUID_RE.test(classId)) {
    return fail("INVALID_INPUT", "Valid class id is required", 400);
  }

  const b = await req.json().catch(() => null);
  const studentId = String(b?.student_id ?? "").trim();
  const isCr = b?.is_cr !== false;
  if (!studentId || !UUID_RE.test(studentId)) {
    return fail("INVALID_INPUT", "student_id is required", 400);
  }

  const institutionWide = auth.role === "admin" || auth.role === "sysadmin";

  // 1. Resolve the target class + its department.
  const { rows: classRows } = await query<{ id: string; department_id: string | null }>(
    `SELECT id::text, department_id::text AS department_id
       FROM public.classes WHERE id = $1::uuid LIMIT 1`,
    [classId],
  );
  const klass = classRows[0];
  if (!klass) return fail("NOT_FOUND", "Class not found", 404);

  // 2. Department-scope check (HOD/dean only). The class must belong to one of
  //    the caller's chaired departments.
  if (!institutionWide) {
    const chaired = await chairedDepartments(auth.userId);
    if (chaired.length === 0) {
      return fail("FORBIDDEN", "Your account has no department scope", 403);
    }
    if (!klass.department_id || !chaired.includes(klass.department_id)) {
      return fail("FORBIDDEN", "That class is outside your department", 403);
    }
  }

  // 3. Verify the student is enrolled in THIS class (prevents setting a CR for
  //    a student who is not in the class, even within the same department).
  const { rows: enrolled } = await query<{ user_id: string }>(
    `SELECT sd.user_id::text AS user_id
       FROM public.student_details sd
       JOIN public.classes c ON c.id = $2::uuid
        AND c.department_id::text = sd.department
       WHERE sd.user_id = $1::uuid
       LIMIT 1`,
    [studentId, classId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as { user_id: string }[] }); });

  // Fall back to an explicit class_id link if the department-triple join misses
  // (some rosters are linked directly via student_details.class_id).
  let isInClass = enrolled.length > 0;
  if (!isInClass) {
    const { rows: direct } = await query<{ user_id: string }>(
      `SELECT user_id::text AS user_id FROM public.student_details
        WHERE user_id = $1::uuid AND class_id = $2::uuid LIMIT 1`,
      [studentId, classId],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as { user_id: string }[] }); });
    isInClass = direct.length > 0;
  }
  if (!isInClass) {
    return fail("FORBIDDEN", "That student is not enrolled in this class", 403);
  }

  // 4. Apply the CR change.
  const { rows } = await query<{ user_id: string; class_representative: boolean }>(
    `UPDATE public.student_details
        SET class_representative = $2
      WHERE user_id = $1::uuid
      RETURNING user_id::text, class_representative`,
    [studentId, isCr],
  );
  if (!rows[0]) return fail("NOT_FOUND", "Student details not found", 404);
  return ok({ ...rows[0], classId });
}

export const POST = withAuthorization(handlePost, {
  requiredRole: ["hod", "dean", "admin", "sysadmin"],
});