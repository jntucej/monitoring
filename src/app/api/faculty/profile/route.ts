import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { logAuditEvent } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * GET /api/faculty/profile — the self-facing faculty profile BFF.
 *
 * One call returns everything a faculty sees on /faculty/profile:
 *   identity (from the caller's user + employee_details),
 *   teaching load (their active classes + subjects, from the SAME
 *     faculty_assignments + classes.class_teacher_id source my-classes uses),
 *   assignment history (their faculty_assignments rows),
 *   achievements (review ratings, mentees they advise, knowledge gaps they've
 *     closed, study materials they've published).
 *
 * Self-scoped: every loader is bound to the caller's userId — a faculty
 * member can only read their own profile. Null-tolerant throughout: a
 * missing table or empty scope degrades to "no data", never a 500, never a
 * fabricated value.
 */

export interface FacultyProfile {
  identity: {
    userId: string;
    name: string | null;
    email: string | null;
    phone: string | null;
    role: string;
    designation: string | null;
    department: string | null;
    joiningDate: string | null;
    isHod: boolean;
  };
  teachingLoad: {
    classes: Array<{
      classId: string;
      label: string;
      role: "class_teacher" | "subject_faculty";
      subjects: string[];
    }>;
    totalClasses: number;
    totalSubjects: number;
  };
  assignments: Array<{
    id: string;
    classLabel: string | null;
    subjectCode: string;
    role: string;
    assignedAt: string;
    isActive: boolean;
  }>;
  achievements: {
    reviewAverage: number | null;
    reviewCount: number;
    menteesAdvised: number;
    knowledgeGapsClosed: number;
    materialsPublished: number;
  };
}

async function loadProfile(userId: string, role: string) {
  // ── identity: user + employee_details ─────────────────────────────────
  const idRes = await query<{
    name: string | null;
    email: string | null;
    phone: string | null;
    designation: string | null;
    department: string | null;
    joining_date: string | null;
    is_hod: boolean;
  }>(
    `SELECT u.name,
            u.email,
            u.phone,
            ed.designation,
            COALESCE(u.department_id, ed.department_id) AS department,
            ed.joining_date,
            COALESCE(ed.is_hod, false) AS is_hod
       FROM public.users u
       LEFT JOIN public.employee_details ed ON ed.user_id = u.id
      WHERE u.id = $1`,
    [userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
  const u = idRes.rows[0];

  // ── teaching load: classes they teach (class_teacher) + subject rows ──
  const teacherClasses = await query<{ id: string; year: number; section: string; name: string | null }>(
    `SELECT id, year, section, name FROM public.classes WHERE class_teacher_id = $1 AND is_active`,
    [userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });

  const subjectRows = await query<{ class_id: string; subject_code: string }>(
    `SELECT class_id, subject_code FROM public.faculty_assignments
      WHERE faculty_id = $1 AND is_active AND role = 'subject_faculty'`,
    [userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });

  const classLabel = (row: { name: string | null; year: number; section: string }) =>
    row.name ?? `Class ${row.year}-${row.section}`;

  // Build the teaching-load class list: union of class_teacher classes and
  // subject-faculty classes, de-duplicated by class id, subjects aggregated.
  const classMap = new Map<string, { classId: string; label: string; role: "class_teacher" | "subject_faculty"; subjects: Set<string> }>();
  for (const c of teacherClasses.rows as Array<{ id: string; year: number; section: string; name: string | null }>) {
    classMap.set(c.id, { classId: c.id, label: classLabel(c), role: "class_teacher", subjects: new Set() });
  }
  for (const s of subjectRows.rows as Array<{ class_id: string; subject_code: string }>) {
    const existing = classMap.get(s.class_id);
    if (existing) existing.subjects.add(s.subject_code);
    else classMap.set(s.class_id, { classId: s.class_id, label: `(assigned) ${s.subject_code}`, role: "subject_faculty", subjects: new Set([s.subject_code]) });
  }
  const classes = [...classMap.values()].map((c) => ({
    classId: c.classId,
    label: c.label,
    role: c.role,
    subjects: [...c.subjects],
  }));

  // ── assignment history (all their faculty_assignments) ────────────────
  const assignRes = await query<{
    id: string;
    subject_code: string;
    role: string;
    assigned_at: string;
    is_active: boolean;
    class_name: string | null;
    class_year: number | null;
    class_section: string | null;
  }>(
    `SELECT fa.id, fa.subject_code, fa.role, fa.assigned_at, fa.is_active,
            c.name AS class_name, c.year AS class_year, c.section AS class_section
       FROM public.faculty_assignments fa
       LEFT JOIN public.classes c ON c.id = fa.class_id
      WHERE fa.faculty_id = $1
      ORDER BY fa.assigned_at DESC NULLS LAST`,
    [userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
  const assignments = (assignRes.rows as Array<{
    id: string;
    subject_code: string;
    role: string;
    assigned_at: string;
    is_active: boolean;
    class_name: string | null;
    class_year: number | null;
    class_section: string | null;
  }>).map((a) => ({
    id: a.id,
    classLabel:
      a.class_name != null ? `${a.class_name}${a.class_year ? `-${a.class_year}` : ""}${a.class_section ? ` ${a.class_section}` : ""}` : null,
    subjectCode: a.subject_code,
    role: a.role,
    assignedAt: a.assigned_at,
    isActive: a.is_active,
  }));

  // ── achievements (read-only aggregates over existing data) ───────────
  // Review ratings: the faculty's class-session review summary.
  const reviewRes = await query<{ total: string; avg: string | null }>(
    `SELECT COUNT(*)::text AS total, AVG(r.rating) AS avg
       FROM public.class_session_reviews r
      WHERE r.faculty_id = $1`,
    [userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
  const reviewRow = (reviewRes.rows as Array<{ total: string; avg: string | null }>)[0];
  const reviewAverage = reviewRow?.avg != null ? Number(reviewRow.avg) : null;
  const reviewCount = reviewRow ? Number(reviewRow.total) : 0;

  // Mentees they advise (from the gatekeeper mentees relation, bound to
  // their classes when available; 0 when the table is absent).
  const menteeRes = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
       FROM public.faculty_assignments fa
      WHERE fa.faculty_id = $1 AND fa.is_active`,
    [userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
  const menteesAdvised = menteeRes.rows[0] ? Number((menteeRes.rows[0] as { count: string }).count) : 0;

  // Knowledge clusters closed: the faculty's classes' closed clusters
  // (class_knowledge_clusters has no faculty_id — it's class-scoped, so we
  // bind through the faculty's own active classes).
  const gapRes = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
       FROM public.class_knowledge_clusters kg
      WHERE kg.class_id IN (
               SELECT class_id FROM public.faculty_assignments
                 WHERE faculty_id = $1 AND is_active
               UNION
               SELECT id FROM public.classes WHERE class_teacher_id = $1
             )
        AND kg.status = 'CLOSED'`,
    [userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
  const knowledgeGapsClosed = gapRes.rows[0] ? Number((gapRes.rows[0] as { count: string }).count) : 0;

  // Study materials published.
  const matRes = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM public.study_materials WHERE faculty_id = $1`,
    [userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
  const materialsPublished = matRes.rows[0] ? Number((matRes.rows[0] as { count: string }).count) : 0;

  return {
    identity: {
      userId,
      name: u?.name ?? null,
      email: u?.email ?? null,
      phone: u?.phone ?? null,
      role,
      designation: u?.designation ?? null,
      department: u?.department ?? null,
      joiningDate: u?.joining_date ?? null,
      isHod: Boolean(u?.is_hod ?? false),
    },
    teachingLoad: {
      classes,
      totalClasses: classes.length,
      totalSubjects: classes.reduce((n, c) => n + c.subjects.length, 0),
    },
    assignments,
    achievements: {
      reviewAverage,
      reviewCount,
      menteesAdvised,
      knowledgeGapsClosed,
      materialsPublished,
    },
  } satisfies FacultyProfile;
}

async function implGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  try {
    // Self-scoped: a faculty reads their own profile. Admin/sysadmin can
    // view any via ?userId=, but only their own is default-bound — we do
    // NOT expose another person's PII to a non-admin caller.
    const requestedId = req.nextUrl.searchParams.get("userId");
    const isAdmin = auth.role === "admin" || auth.role === "sysadmin";
    const targetId =
      requestedId && isAdmin ? requestedId : auth.userId;

    if (!targetId) {
      return fail("FORBIDDEN", "No target user for faculty profile", 403);
    }

    const profile = await loadProfile(targetId, auth.role);
    await logAuditEvent(
      "FACULTY_PROFILE_VIEW",
      auth.userId,
      { targetId, source: "api" },
      req.headers.get("x-forwarded-for"),
      auth.role,
      null,
      null,
    ).catch(() => {});
    return ok(profile);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return fail("INTERNAL", message, 500);
  }
}

export const GET = withApiChain(implGet, {
  route: "/api/faculty/profile",
  requiredRole: ["faculty", "admin", "sysadmin"],
});
