import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { CLASS_ROSTER_SQL, type ClassRosterStudent } from "@/lib/class-roster";
import { listUncategorized } from "@/lib/integrity/uncategorized";
import type { AuthContext } from "@/lib/authContext";
import type { ClassRow, ClassOverview } from "@/contracts/classes";

// Contract: src/contracts/classes.ts  (faculty scope)
//
// GET /api/faculty/my-class/[id]
// Caller is a faculty user (or admin/sysadmin). They may only see a class they
// are personally assigned to: either as its class_teacher, or via an active
// faculty_assignments row. Otherwise 403 FORBIDDEN.
//
// Returns the contract's ClassOverview:
//   { classRow, students: roster, todayPresent, todayAbsent, totalStudents }
//
// All SQL is parameterized.

interface ClassDbRow {
  id: string;
  department_id: string;
  year: number;
  section: string;
  name: string | null;
  class_teacher_id: string | null;
  room_number: string | null;
  capacity: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// Map a DB row to the contract's ClassRow (camelCase).
function toClassRow(row: ClassDbRow): ClassRow {
  return {
    id: row.id,
    departmentId: row.department_id,
    year: row.year,
    section: row.section,
    name: row.name,
    classTeacherId: row.class_teacher_id,
    roomNumber: row.room_number,
    capacity: row.capacity,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// Extract the class id from the path segment [...]/my-class/<id>.
function getClassIdFromPath(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const idx = segments.lastIndexOf("my-class");
  const raw = idx > 0 ? segments[idx + 1] : segments[segments.length - 1];
  return raw ? decodeURIComponent(raw) : "";
}

// Today's date in YYYY-MM-DD (local), matching how attendance_records.date
// is written elsewhere in the app.
function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function handleGet(req: NextRequest, { auth }: { auth: { userId: string } }) {
  const userId = auth.userId;
  const classId = getClassIdFromPath(req);
  if (!classId) {
    return fail("INVALID_CLASS_ID", "Class id is required", 400);
  }

  try {
    // 1) Load the class.
    const classRes = await query<ClassDbRow>(
      `SELECT * FROM public.classes WHERE id = $1::uuid LIMIT 1`,
      [classId]
    );
    const classRowRaw = classRes.rows[0];
    if (!classRowRaw) {
      return fail("NOT_FOUND", "Class not found", 404);
    }

    // 2) Scope check: caller must be the class_teacher OR have an active
    // faculty_assignments row for this class. Admin/sysadmin always allowed.
    const role = req.headers.get("x-user-role") || "";
    let authorized = role === "admin" || role === "sysadmin";
    if (!authorized) {
      const scopeRes = await query<{ ok: boolean }>(
        `SELECT
           CASE
             WHEN c.class_teacher_id = $1 THEN TRUE
             WHEN EXISTS (
                   SELECT 1 FROM public.faculty_assignments fa
                    WHERE fa.class_id = $2
                      AND fa.faculty_id = $1
                      AND fa.is_active
                 ) THEN TRUE
             ELSE FALSE
           END AS ok
           FROM public.classes c
          WHERE c.id = $2::uuid`,
        [userId, classId]
      );
      authorized = Boolean(scopeRes.rows[0]?.ok);
    }
    if (!authorized) {
      return fail("FORBIDDEN", "Not assigned to this class", 403);
    }

    // 3) Roster: canonical enrollment derivation (src/lib/class-roster.ts).
    //    Identical to /api/faculty/attendance/roster so both endpoints
    //    resolve the same eligible student set (audit D-002 fix).
    const rosterRes = await query<ClassRosterStudent>(
      CLASS_ROSTER_SQL,
      [classRowRaw.id]
    );
    const students = rosterRes.rows.map((r) => ({
      id: r.user_id,
      name: r.name ?? "",
      roll: r.roll ?? "",
      year: r.year,
      section: r.student_section,
    }));
    const totalStudents = students.length;

    // 4) Today's attendance for this class's students. Class-scoped so a
    // student's mark in another class/period on the same day does not bleed
    // into this class's counts. One student = one count (dedupe by person).
    let todayPresent = 0;
    let todayAbsent = 0;
    if (totalStudents > 0) {
      const ids = rosterRes.rows.map((r) => r.user_id);
      const today = todayYmd();
      try {
        const attRes = await query<{ person_id: string; status: string | null }>(
          `SELECT DISTINCT ON (person_id) person_id, status
             FROM public.attendance_records
            WHERE person_id = ANY($1::uuid[])
              AND class_id = $3::uuid
              AND date = $2::date
            ORDER BY person_id, period_no NULLS LAST, updated_at DESC`,
          [ids, today, classRowRaw.id]
        );
        for (const r of attRes.rows) {
          const s = r.status;
          if (s == null) continue;
          const up = s.toUpperCase();
          if (["PRESENT", "IN"].includes(up) || s === "present") todayPresent++;
          else if (["ABSENT", "OUT"].includes(up) || s === "absent") todayAbsent++;
        }
      } catch {
        // attendance_records may not exist in every environment — degrade to 0/0.
        todayPresent = 0;
        todayAbsent = 0;
      }
    }

    // ── This-week attendance (last 7 days), class-scoped, one row per person ──
    let weekPresent = 0;
    let weekAbsent = 0;
    if (totalStudents > 0) {
      try {
        const weekRes = await query<{ status: string | null }>(
          `SELECT status
             FROM (
               SELECT DISTINCT ON (person_id) person_id, status
                  FROM public.attendance_records
                 WHERE person_id = ANY($1::uuid[])
                   AND class_id = $3::uuid
                   AND date >= ($2::date - interval '6 days')
                   AND date <= $2::date
                 ORDER BY person_id, date DESC
             ) w`,
          [rosterRes.rows.map((r) => r.user_id), todayYmd(), classRowRaw.id]
        );
        for (const r of weekRes.rows) {
          const s = r.status;
          if (s == null) continue;
          const up = s.toUpperCase();
          if (["PRESENT", "IN"].includes(up) || s === "present") weekPresent++;
          else if (["ABSENT", "OUT"].includes(up) || s === "absent") weekAbsent++;
        }
      } catch {
        weekPresent = 0;
        weekAbsent = 0;
      }
    }

    // ── Disputes raised this week (attendance_disputes) ──
    let disputesThisWeek: Array<{ studentId: string; studentName: string; date: string; reason: string; status: string }> = [];
    if (totalStudents > 0) {
      try {
        const dispRes = await query<{
          student_id: string; student_name: string; date: string; reason: string; status: string;
        }>(
          `SELECT ad.person_id::text AS student_id,
                  u.name AS student_name,
                  to_char(ad.date, 'YYYY-MM-DD') AS date,
                  ad.reason,
                  ad.status
             FROM public.attendance_disputes ad
             JOIN public.users u ON u.id = ad.person_id
            WHERE ad.person_id = ANY($1::uuid[])
              AND ad.date >= ($2::date - interval '6 days')
              AND ad.status NOT IN ('RESOLVED','DISMISSED')
            ORDER BY ad.date DESC
            LIMIT 5`,
          [rosterRes.rows.map((r) => r.user_id), todayYmd()]
        );
        disputesThisWeek = dispRes.rows.map((r) => ({
          studentId: r.student_id,
          studentName: r.student_name ?? "Unknown",
          date: r.date,
          reason: r.reason,
          status: r.status,
        }));
      } catch {
        disputesThisWeek = [];
      }
    }

    // ── Last recorded status per student (before today) ── deterministic
    // recommendation source for the take-attendance page: the faculty sees each
    // student's most recent status prefilled, so they only change who differs.
    const lastStatus: Record<string, "present" | "late" | "absent" | undefined> = {};
    if (totalStudents > 0) {
      try {
        const lsRes = await query<{ person_id: string; status: string | null }>(
          `SELECT DISTINCT ON (ar.person_id) ar.person_id::text AS person_id, ar.status
             FROM public.attendance_records ar
            WHERE ar.person_id = ANY($1::uuid[])
              AND ar.date < $2::date
            ORDER BY ar.person_id, ar.date DESC`,
          [rosterRes.rows.map((r) => r.user_id), todayYmd()]
        );
        for (const r of lsRes.rows) {
          const s = r.status?.toLowerCase();
          if (s === "present" || s === "late") lastStatus[r.person_id] = s;
          else if (s === "absent") lastStatus[r.person_id] = "absent";
        }
      } catch {
        // attendance_records may not exist in every env — no prefill.
      }
    }

    // UNCATEGORIZED side-bucket (additive, D-002-compliant): unwired students
    // in this class's department, shown BESIDE the closed roster — never
    // merged into it, never dropped.
    let uncategorized: Array<{ userId: string; name: string | null; missing_fields: string[] }> = [];
    let uncategorizedTotal = 0;
    try {
      const deptId = (classRowRaw as unknown as { department_id?: string | null }).department_id;
      let deptScope: string[] = [];
      if (deptId) {
        const dR = await query<{ code: string | null }>(
          `SELECT code FROM public.departments WHERE code = $1`,
          [deptId]
        );
        deptScope = [deptId, dR.rows[0]?.code ?? ""].filter((x) => x.length > 0);
      }
      const bucket = await listUncategorized({
        auth: auth as unknown as AuthContext,
        limit: 100,
        page: 1,
        ownerScopeIn: deptScope.length ? deptScope : undefined,
      });
      uncategorized = bucket.people.map((p) => ({
        userId: p.userId,
        name: p.name,
        missing_fields: p.missingFields,
      }));
      uncategorizedTotal = bucket.total;
    } catch {
      // Advisory side-bucket — never fail the overview for it.
    }

    const overview: ClassOverview & {
      uncategorized: Array<{ userId: string; name: string | null; missing_fields: string[] }>;
      uncategorized_total: number;
    } = {
      classRow: toClassRow(classRowRaw),
      students,
      todayPresent,
      todayAbsent,
      totalStudents,
      weekPresent,
      weekAbsent,
      disputesThisWeek,
      lastStatus,
      uncategorized,
      uncategorized_total: uncategorizedTotal,
    };
    return ok(overview);
  } catch {
    return fail("INTERNAL_ERROR", "Internal server error", 500);
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/faculty/my-class/[id]",
  auth: "user",
  requiredRole: ["faculty"],
  rateLimit: { keyPrefix: "my_class", maxRequests: 30, windowMs: 60_000 },
});
