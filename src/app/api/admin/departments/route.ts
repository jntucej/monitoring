// src/app/api/admin/departments/route.ts
// GET    /api/admin/departments        — list departments + live user counts
// POST   /api/admin/departments        — create a department
// PATCH  /api/admin/departments        — rename / edit a department
// DELETE /api/admin/departments        — delete a department (only if no users)
//
// Admin/sysadmin only. All reads via the server-side Postgres pool.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import { generateClassesForDepartment } from "@/lib/department-chain";
import { log } from "@/lib/log";

export const GET = withApiChain(async (_req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> => {
  try {
    // A department is referenced from three places in live data:
    //   - users.department_id          (code / short name / legacy UUID)
    //   - student_details.department   (free text written by older imports)
    //   - student_details.branch       (roll-derived fallback)
    // Normalise all three into one membership CTE so the console counts match
    // what the import actually stored. UNION (not UNION ALL) dedupes users who
    // match more than one path.
    const { rows } = await query<{
      id: string;
      name: string;
      code: string;
      numeric_code: string | null;
      short_name: string | null;
      user_count: number;
      active_count: number;
      student_count: number;
      faculty_count: number;
      staff_count: number;
      hod_name: string | null;
      created_at: string;
    }>(`
      WITH dept_user AS (
        SELECT d.id AS dept_id, u.id AS user_id, u.role, u.status
          FROM departments d
          JOIN users u
            ON u.department_id = d.code
            OR u.department_id = d.id::text
            OR (d.short_name IS NOT NULL AND u.department_id = d.short_name)
            OR (d.numeric_code IS NOT NULL AND u.department_id = d.numeric_code)
        UNION
        SELECT d.id, u.id, u.role, u.status
          FROM departments d
          JOIN student_details sd
            ON sd.department = d.code
            OR sd.department = d.name
            OR (d.short_name IS NOT NULL AND sd.department = d.short_name)
            OR (sd.department IS NULL AND sd.branch = d.code)
          JOIN users u ON u.id = sd.user_id
      )
      SELECT d.id, d.name, d.code, d.numeric_code, d.short_name, d.created_at,
             COUNT(du.user_id)::int AS user_count,
             COUNT(du.user_id) FILTER (WHERE du.status = 'ACTIVE')::int AS active_count,
             COUNT(du.user_id) FILTER (WHERE du.role = 'student')::int AS student_count,
             COUNT(du.user_id) FILTER (WHERE du.role = 'faculty')::int AS faculty_count,
             COUNT(du.user_id) FILTER (WHERE du.role NOT IN ('student', 'faculty'))::int AS staff_count,
             hod.name AS hod_name
        FROM departments d
        LEFT JOIN dept_user du ON du.dept_id = d.id
        LEFT JOIN LATERAL (
          SELECT u.name
            FROM employee_details ed
            JOIN users u ON u.id = ed.user_id
           WHERE ed.is_hod = TRUE
             AND (ed.department_id = d.code OR ed.department_id = d.id::text)
           LIMIT 1
        ) hod ON TRUE
       GROUP BY d.id, hod.name
       ORDER BY d.name ASC
    `).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
    return ok(rows);
  } catch (err) {
    console.error("departments GET error:", err);
    return fail("INTERNAL_ERROR", "Failed to load departments.", 500);
  }
}, { route: "/api/admin/departments", auth: "user", requiredRole: ["sysadmin", "admin"], rateLimit: { keyPrefix: "dept_list", maxRequests: 60 } });

async function createDept(req: NextRequest, ctx: { auth: AuthContext }) {
  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    code?: string;
    numeric_code?: string;
    short_name?: string;
    generateClasses?: boolean;
  };
  const name = body.name?.trim();
  const code = body.code?.trim().toUpperCase();
  if (!name || name.length < 2 || !code || code.length < 2) {
    return fail("VALIDATION_ERROR", "name + code are required (min 2 chars).", 400);
  }
  try {
    const { rows } = await query<{ id: string }>(
      `INSERT INTO departments (name, code, numeric_code, short_name)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [name, code, body.numeric_code?.trim() || null, body.short_name?.trim() || null],
    );
    const id = rows[0]?.id;
    // Auto-generate classes from any students already imported under this
    // code (idempotent; no-op for a brand-new empty department).
    let classesCreated = 0;
    if (body.generateClasses !== false) {
      try {
        const gen = await withTransaction(
          (client) => generateClassesForDepartment(client, { code, name }),
          { currentUserId: ctx.auth.userId, currentRole: ctx.auth.role },
        );
        classesCreated = gen.generated.filter((g) => g.created).length;
      } catch (genErr) {
        console.error("departments POST class generation skipped:", genErr);
      }
    }
    return ok({ id, name, code, classesCreated }, 201);
  } catch (err: unknown) {
    const code2 = (err as { code?: string })?.code;
    if (code2 === "23505") return fail("DUPLICATE", "A department with that code already exists.", 409);
    console.error("departments POST error:", err);
    return fail("INTERNAL_ERROR", "Failed to create department.", 500);
  }
}

async function updateDept(req: NextRequest, ctx: { auth: AuthContext }) {
  const body = (await req.json().catch(() => ({}))) as {
    id?: string;
    name?: string;
    numeric_code?: string;
    short_name?: string;
  };
  if (!body.id) return fail("VALIDATION_ERROR", "id is required.", 400);
  const name = body.name?.trim();
  if (body.name !== undefined && (!name || name.length < 2)) {
    return fail("VALIDATION_ERROR", "name must be ≥ 2 chars.", 400);
  }
  try {
    const { rowCount } = await query(
      `UPDATE departments
          SET name = COALESCE($2, name),
              numeric_code = COALESCE($3, numeric_code),
              short_name = COALESCE($4, short_name),
              updated_at = NOW()
        WHERE id = $1`,
      [body.id, name ?? null, body.numeric_code?.trim() || null, body.short_name?.trim() || null],
    );
    if (!rowCount) return fail("NOT_FOUND", "Department not found.", 404);
    return ok({ id: body.id, updated: true });
  } catch (err) {
    console.error("departments PATCH error:", err);
    return fail("INTERNAL_ERROR", "Failed to update department.", 500);
  }
}

async function deleteDept(req: NextRequest, ctx: { auth: AuthContext }) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail("VALIDATION_ERROR", "id query param is required.", 400);
  try {
    // Block delete if users still reference it (by code).
    const { rows: deptRows } = await query<{ code: string }>(
      `SELECT code FROM departments WHERE id = $1`,
      [id],
    );
    const code = deptRows[0]?.code;
    if (code) {
      const { rows: cnt } = await query<{ n: number }>(
        `SELECT COUNT(*)::int AS n FROM users WHERE department_id = $1`,
        [code],
      );
      if (Number(cnt[0]?.n ?? 0) > 0) {
        return fail("IN_USE", "Reassign users before deleting this department.", 409);
      }
    }
    const { rowCount } = await query(`DELETE FROM departments WHERE id = $1`, [id]);
    if (!rowCount) return fail("NOT_FOUND", "Department not found.", 404);
    return ok({ id, deleted: true });
  } catch (err) {
    console.error("departments DELETE error:", err);
    return fail("INTERNAL_ERROR", "Failed to delete department.", 500);
  }
}

export const POST = withApiChain(createDept, {
  route: "/api/admin/departments",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "dept_create", maxRequests: 30 },
});

export const PATCH = withApiChain(updateDept, {
  route: "/api/admin/departments",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "dept_update", maxRequests: 40 },
});

export const DELETE = withApiChain(deleteDept, {
  route: "/api/admin/departments",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "dept_delete", maxRequests: 20 },
});