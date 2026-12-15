/**
 * Department setup chain helpers (dept → HOD → faculty → class → assignment).
 *
 * Single source of truth for "who is the HOD of a department" and
 * "generate the classes a department's students actually sit in":
 *
 * - HOD of record = employee_details(is_hod=true, department_id=<dept code>)
 *   joined to users(role='hod'). users.department_id carries the same code.
 *   (The departments console already reads employee_details this way; this
 *   module is the write path for it. No departments.hod_id column exists.)
 *
 * - A class exists per (department code, year, section) present in
 *   student_details — the same key the class_student_counts trigger
 *   maintains. Generating from enrolled students means a new department's
 *   classes appear as soon as its students are imported, and manual
 *   all-section templates remain available via POST /api/classes.
 *
 * Callers run inside a transaction client (PoolClient from withTransaction).
 */

export interface HodOf {
  userId: string;
  email: string;
  name: string | null;
}

export interface GeneratedClass {
  id: string;
  departmentId: string;
  year: number;
  section: string;
  name: string;
  studentCount: number;
  created: boolean;
}

type Client = {
  query: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: T[]; rowCount: number | null }>;
};

/** Resolve a department by UUID, code, short_name, or numeric_code. */
export async function resolveDepartment(
  client: Client,
  ref: string,
): Promise<{ id: string; code: string; name: string } | null> {
  const { rows } = await client.query<{ id: string; code: string; name: string }>(
    `SELECT id, code, name FROM public.departments
      WHERE id::text = $1 OR upper(code) = upper($1)
         OR upper(coalesce(short_name, '')) = upper($1)
         OR coalesce(numeric_code, '') = $1
      LIMIT 1`,
    [ref],
  );
  return rows[0] ?? null;
}

/** Current HODs of a department (employee_details is_hod + users.role='hod'). */
export async function hodOfDepartment(client: Client, deptCode: string): Promise<HodOf[]> {
  const { rows } = await client.query<HodOf & { user_id: string }>(
    `SELECT u.id AS user_id, u.email, u.name
       FROM public.employee_details ed
       JOIN public.users u ON u.id = ed.user_id
      WHERE ed.is_hod = TRUE AND ed.department_id = $1 AND u.deleted_at IS NULL`,
    [deptCode],
  );
  return rows.map((r) => ({ userId: r.user_id, email: r.email, name: r.name }));
}

/**
 * Make `userId` the HOD of a department:
 * - users.role := 'hod', users.department_id := dept code (if unset or forced)
 * - employee_details(is_hod=true, department_id=code) upserted
 * - any previous HOD of this department demoted back to is_hod=false
 *   (users.role is left as-is for the predecessor — role edits stay manual
 *   via the users console; only the is_hod flag moves).
 */
export async function assignHod(
  client: Client,
  dept: { code: string },
  userId: string,
  opts: { forceDepartment?: boolean } = {},
): Promise<HodOf> {
  const { rows } = await client.query<{ id: string; email: string; name: string | null; department_id: string | null }>(
    `SELECT id, email, name, department_id FROM public.users WHERE id = $1::uuid AND deleted_at IS NULL`,
    [userId],
  );
  const user = rows[0];
  if (!user) throw new Error("USER_NOT_FOUND");

  await client.query(
    `UPDATE public.users
        SET role = 'hod',
            department_id = CASE WHEN $3 OR department_id IS NULL THEN $2 ELSE department_id END,
            updated_at = NOW()
      WHERE id = $1::uuid`,
    [userId, dept.code, opts.forceDepartment === true],
  );

  // One HOD of record per department.
  await client.query(
    `UPDATE public.employee_details SET is_hod = FALSE
      WHERE department_id = $1 AND is_hod = TRUE AND user_id <> $2::uuid`,
    [dept.code, userId],
  );

  await client.query(
    `INSERT INTO public.employee_details (user_id, is_hod, department_id, designation)
     VALUES ($1::uuid, TRUE, $2, 'Head of Department')
     ON CONFLICT (user_id) DO UPDATE
       SET is_hod = TRUE, department_id = EXCLUDED.department_id,
           designation = COALESCE(public.employee_details.designation, EXCLUDED.designation)`,
    [userId, dept.code],
  );

  return { userId: user.id, email: user.email, name: user.name };
}

/** Remove the HOD flag for a department (is_hod=false; role/dept untouched). */
export async function clearHod(client: Client, deptCode: string): Promise<number> {
  const { rowCount } = await client.query(
    `UPDATE public.employee_details SET is_hod = FALSE WHERE department_id = $1 AND is_hod = TRUE`,
    [deptCode],
  );
  return rowCount ?? 0;
}

/**
 * Create the classes implied by enrolled students for one department:
 * one row per distinct (year, section) in student_details with
 * department = dept code (branch fallback), skipping combos that already
 * have a class. section defaults to 'A' when blank; junk years (outside
 * 1..8, e.g. import artifacts like 20261) are skipped and reported.
 *
 * Capacity = live student count; name = "<CODE> <year><section>".
 */
export async function generateClassesForDepartment(
  client: Client,
  dept: { code: string; name: string },
): Promise<{ generated: GeneratedClass[]; skipped: Array<{ year: number; section: string; reason: string }> }> {
  const { rows: combos } = await client.query<{ year: number; section: string | null; n: number }>(
    `SELECT sd.year::int AS year, NULLIF(trim(sd.section), '') AS section, count(*)::int AS n
       FROM public.student_details sd
      WHERE (sd.department = $1 OR (sd.department IS NULL AND sd.branch = $1))
        AND sd.year IS NOT NULL
      GROUP BY sd.year, NULLIF(trim(sd.section), '')
      ORDER BY sd.year, section`,
    [dept.code],
  );

  const generated: GeneratedClass[] = [];
  const skipped: Array<{ year: number; section: string; reason: string }> = [];

  for (const c of combos) {
    const year = Number(c.year);
    const section = (c.section ?? "A").toUpperCase();
    if (!Number.isInteger(year) || year < 1 || year > 8) {
      skipped.push({ year, section, reason: "year_out_of_range" });
      continue;
    }
    const { rows } = await client.query<{
      id: string;
      department_id: string;
      year: number;
      section: string;
      name: string;
      student_count: number;
      created: boolean;
    }>(
      `WITH ins AS (
         INSERT INTO public.classes (department_id, year, section, name, capacity)
         SELECT $1::text, $2::int, $3::text, $4::text, $5::int
          WHERE NOT EXISTS (
            SELECT 1 FROM public.classes
             WHERE department_id = $1 AND year = $2 AND section = $3)
         RETURNING id, true AS is_new)
       SELECT c.id, c.department_id, c.year, c.section, c.name,
              $5::int AS student_count, coalesce(i.is_new, false) AS created
         FROM public.classes c
         LEFT JOIN ins i ON i.id = c.id
        WHERE c.department_id = $1::text AND c.year = $2::int AND c.section = $3::text
        LIMIT 1`,
      [dept.code, year, section, `${dept.code} ${year}${section}`, Number(c.n)],
    );
    const row = rows[0];
    if (row) {
      generated.push({
        id: row.id,
        departmentId: row.department_id,
        year: Number(row.year),
        section: row.section,
        name: row.name,
        studentCount: Number(row.student_count),
        created: Boolean(row.created),
      });
    }
  }
  return { generated, skipped };
}

/** Generate classes for every department (backfill). Returns per-dept results. */
export async function generateClassesForAllDepartments(client: Client) {
  const { rows: depts } = await client.query<{ id: string; code: string; name: string }>(
    `SELECT id, code, name FROM public.departments ORDER BY code`,
  );
  const out: Array<{ department: string; generated: GeneratedClass[]; skipped: Array<{ year: number; section: string; reason: string }> }> = [];
  for (const d of depts) {
    const r = await generateClassesForDepartment(client, d);
    out.push({ department: d.code, ...r });
  }
  return out;
}
