// /api/faculty/study-materials
//
// The canonical study-materials feed for faculty dashboards and the dedicated
// materials page. Repairs the earlier drift where this route referenced
// `file_url` / `description` columns that were never created by the real
// `study_materials` table (the second CREATE TABLE in 20270131000032 was a
// no-op). The additive migration 20271215000001 supplies `subject_code` and
// `description`, and this route maps `url` <-> `file_url` for compatibility
// with both the old and new UI contracts.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import { isUuid } from "@/lib/utils";
import type { AuthContext } from "@/lib/authContext";

const KINDS = new Set(["PDF", "VIDEO", "LINK", "FOLDER", "OTHER"]);
const STUDENT_ROLES = new Set(["student", "parent", "guardian"]);

interface MaterialRow {
  id: string;
  class_id: string;
  faculty_id: string;
  subject_code: string | null;
  title: string;
  description: string | null;
  url: string;
  kind: string;
  created_at: string;
  faculty_name: string;
}

function toContract(row: MaterialRow) {
  return { ...row, file_url: row.url };
}

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const classId = sp.get("class_id") ?? sp.get("classId");
  if (classId && !isUuid(classId)) {
    return fail("VALIDATION_ERROR", "class_id must be a UUID", 400);
  }

  const params: unknown[] = [auth.userId];
  let sql = `SELECT sm.id, sm.class_id::text AS class_id, sm.faculty_id,
                    sm.subject_code, sm.title, sm.description, sm.url, sm.kind,
                    sm.created_at, u.name AS faculty_name
               FROM public.study_materials sm
               JOIN public.users u ON u.id = sm.faculty_id`;

  if (STUDENT_ROLES.has(auth.role)) {
    // Students see materials for classes matching their own dept/year/section.
    sql += ` WHERE sm.class_id IN (
               SELECT c2.id FROM public.classes c2
                 JOIN public.student_details sd2
                   ON sd2.department = c2.department_id::text
                WHERE sd2.user_id = $1
                  AND sd2.year = c2.year
                  AND sd2.section = c2.section)`;
  } else {
    // Faculty (and approvers inspecting) see materials they authored.
    sql += ` WHERE sm.faculty_id = $1`;
  }

  if (classId) sql += ` AND sm.class_id = $${params.push(classId)}::uuid`;
  sql += " ORDER BY sm.created_at DESC LIMIT 200";

  const { rows } = await query<MaterialRow>(sql, params);
  return ok({ materials: rows.map(toContract) });
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const classId = String(b?.class_id ?? b?.classId ?? "").trim();
  const subjectCode = String(b?.subject_code ?? b?.subjectCode ?? "").trim();
  const title = String(b?.title ?? "").trim();
  const fileUrl = String(b?.file_url ?? b?.url ?? "").trim();
  const description = b?.description ? String(b.description).trim() : null;
  const kind = String(b?.kind ?? "LINK").toUpperCase();

  if (!classId || !isUuid(classId)) {
    return fail("VALIDATION_ERROR", "class_id must be a valid UUID", 400);
  }
  if (!subjectCode) {
    return fail("VALIDATION_ERROR", "subject_code is required", 400);
  }
  if (!title) return fail("VALIDATION_ERROR", "title is required", 400);
  if (!fileUrl) return fail("VALIDATION_ERROR", "file_url is required", 400);
  if (!KINDS.has(kind)) {
    return fail("VALIDATION_ERROR", "kind must be PDF|VIDEO|LINK|FOLDER|OTHER", 400);
  }

  // Scope: caller must teach the class (class teacher or active assignment).
  const { rows: allowed } = await query<{ ok: boolean }>(
    `SELECT TRUE AS ok
       FROM public.classes c
      WHERE c.id = $1::uuid
        AND (
          c.class_teacher_id = $2
          OR EXISTS (
            SELECT 1 FROM public.faculty_assignments fa
             WHERE fa.class_id = c.id
               AND fa.faculty_id = $2
               AND fa.is_active
          )
        )
      LIMIT 1`,
    [classId, auth.userId],
  );
  if (allowed.length === 0) {
    return fail("FORBIDDEN", "You are not assigned to this class", 403);
  }

  const { rows } = await query<MaterialRow>(
    `INSERT INTO public.study_materials
       (class_id, faculty_id, subject_code, title, description, url, kind)
     VALUES ($1::uuid, $2, $3, $4, $5, $6, $7)
     RETURNING id, class_id::text AS class_id, faculty_id, subject_code,
               title, description, url, kind, created_at,
               (SELECT name FROM public.users u2 WHERE u2.id = study_materials.faculty_id) AS faculty_name`,
    [classId, auth.userId, subjectCode || null, title, description, fileUrl, kind],
  );

  return ok(toContract(rows[0]), 201);
}

export const GET = withApiChain(implGet, {
  route: "/api/faculty/study-materials",
  auth: "user",
  requiredRole: ["student", "faculty", "hod", "dean", "principal", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "faculty-materials-get", maxRequests: 60, windowMs: 60_000 },
});

export const POST = withApiChain(implPost, {
  route: "/api/faculty/study-materials",
  auth: "user",
  requiredRole: ["faculty", "hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "faculty-materials-post", maxRequests: 20, windowMs: 60_000 },
});
