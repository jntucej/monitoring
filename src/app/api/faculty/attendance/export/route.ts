// GET /api/faculty/attendance/export/csv — self-scoped CSV export for faculty.
//
// Exports, for the calling faculty member only (never other faculty):
//   1. Their classes (class_teacher_id = caller, or active faculty_assignments).
//   2. Recent attendance markings those classes' students received — i.e. the
//      rows the faculty actually marked (attendance_records joined to the
//      class's students via student_details year/section/department).
//
// Query params:
//   class_id  — optional; restrict to one of the caller's classes (403 if not
//               a class they teach/assign).
//   days      — optional (default 30); attendance window.
//
// Output: a CSV download (Content-Disposition: attachment). One section of
// "class roster" rows then "attendance markings" rows, with a clear
// section-marker column so the file is usable in one sheet.
//
// Authorization is enforced server-side: a faculty user who teaches nothing
// gets an empty-but-valid export, never another faculty's data.
import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { csvRow } from "@/lib/csv";
import type { AuthContext } from "@/lib/authContext";

const FACULTY_ROLES = new Set([
  "faculty", "hod", "deputy_warden", "oie", "exam_superintendent",
  "vice_principal", "principal", "admin", "sysadmin", "supervisor", "dean",
]);

interface ClassRow {
  id: string;
  name: string | null;
  year: number | null;
  section: string | null;
  department_id: string | null;
  room_number: string | null;
  regulation: string | null;
}

function buildCsv(
  classes: ClassRow[],
  marks: Array<{
    class_id: string;
    class_label: string;
    date: string;
    time_in: string | null;
    time_out: string | null;
    student_name: string | null;
    student_roll: string | null;
    status: string;
  }>,
): string {
  const lines: string[] = [];
  // Header block 1: class roster
  lines.push(csvRow(["SECTION", "FIELD", "VALUE"]));
  lines.push(csvRow(["CLASS", "Classes taught"]));
  lines.push(
    csvRow(["id", "label", "year", "section", "department_id", "room", "regulation"]),
  );
  for (const c of classes) {
    lines.push(
      csvRow([
        c.id,
        `${c.name ?? c.year ?? ""} ${c.year ?? ""} ${c.section ?? ""}`.trim(),
        String(c.year ?? ""),
        c.section ?? "",
        c.department_id ?? "",
        c.room_number ?? "",
        c.regulation ?? "",
      ]),
    );
  }
  // Header block 2: attendance markings
  lines.push(csvRow(["ATTENDANCE_MARK", "Class", "Date", "Time In", "Time Out", "Student", "Roll", "Status"]));
  for (const m of marks) {
    lines.push(
      csvRow([
        "",
        m.class_label,
        m.date,
        m.time_in ?? "",
        m.time_out ?? "",
        m.student_name ?? "",
        m.student_roll ?? "",
        m.status,
      ]),
    );
  }
  lines.push("");
  return lines.join("\n");
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!FACULTY_ROLES.has(auth.role)) {
    return fail("FORBIDDEN", "Faculty/authority role required.", 403);
  }

  const days = Math.min(
    365,
    Math.max(1, parseInt(req.nextUrl.searchParams.get("days") ?? "30", 10) || 30),
  );
  const requestedClassId = req.nextUrl.searchParams.get("class_id");
  const requestedPeriod = req.nextUrl.searchParams.get("period");
  const periodNo = requestedPeriod ? parseInt(requestedPeriod, 10) : null;

  // 1) The caller's classes (class teacher OR active subject faculty).
  let classQuery = `
    SELECT c.id, c.name, c.year, c.section, c.department_id, c.room_number, c.regulation
      FROM public.classes c
     WHERE c.is_active
       AND (
         c.class_teacher_id = $1
         OR EXISTS (
           SELECT 1 FROM public.faculty_assignments fa
            WHERE fa.class_id = c.id AND fa.faculty_id = $1 AND fa.is_active
         )
       )`;
  const classParams: unknown[] = [auth.userId];
  if (requestedClassId) {
    classQuery += " AND c.id = $2::uuid";
    classParams.push(requestedClassId);
  }
  classQuery += " ORDER BY c.year DESC NULLS LAST, c.section";

  const { rows: classRows } = await query<ClassRow>(classQuery, classParams);
  if (requestedClassId && classRows.length === 0) {
    // Not one of the caller's classes → hard 403 (do not leak the label).
    return fail("FORBIDDEN", "That class is not assigned to you.", 403);
  }

  const classes = classRows;

  // 2) Recent attendance markings for those classes' students.
  //    Scope: attendance_records where the student belongs to one of the
  //    caller's classes (via student_details year/section/department match)
  //    within `days`.
  let marks: Array<{
    class_id: string;
    class_label: string;
    date: string;
    time_in: string | null;
    time_out: string | null;
    student_name: string | null;
    student_roll: string | null;
    status: string;
  }> = [];

  if (classes.length > 0) {
    const { rows: markRows } = await query<{
      class_id: string;
      class_label: string;
      date: string;
      time_in: string | null;
      time_out: string | null;
      student_name: string | null;
      student_roll: string | null;
      status: string;
    }>(
      `SELECT c.id AS class_id,
              (c.name || ' ' || COALESCE(c.year::text,'') || ' ' || COALESCE(c.section,'')) AS class_label,
              to_char(ar.date, 'YYYY-MM-DD') AS date,
              ar.time_in::text, ar.time_out::text,
              u.name AS student_name, u.unique_id AS student_roll,
              ar.status
         FROM public.classes c
         JOIN public.student_details sd
           ON sd.department = c.department_id
          AND sd.year = c.year
          AND coalesce(NULLIF(trim(sd.section), ''), 'A') = c.section
         JOIN public.users u
           ON u.id = sd.user_id AND u.role = 'student' AND u.deleted_at IS NULL
         JOIN public.attendance_records ar
           ON ar.person_id = u.id
          AND ar.date >= CURRENT_DATE - ($1 || ' days')::interval
${periodNo !== null ? `          AND ar.period_no = $3::int` : ""}
        WHERE c.id = ANY($2::uuid[])
        ORDER BY ar.date DESC, c.section, u.unique_id`,
      periodNo !== null
        ? [String(days), classes.map((c) => c.id), periodNo]
        : [String(days), classes.map((c) => c.id)],
    ).catch(() => ({
      rows: [] as unknown as Array<{
        class_id: string;
        class_label: string;
        date: string;
        time_in: string | null;
        time_out: string | null;
        student_name: string | null;
        student_roll: string | null;
        status: string;
      }>,
    }));
    marks = markRows;
  }

  const csv = buildCsv(classes, marks);
  const stamp = new Date().toISOString().slice(0, 10);
  const periodSuffix = periodNo !== null ? `-p${periodNo}` : "";
  const filename = `faculty-attendance-export-${stamp}${periodSuffix}.csv`;

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["faculty", "hod", "deputy_warden", "oie", "exam_superintendent", "vice_principal", "principal", "admin", "sysadmin", "supervisor", "dean"],
});
