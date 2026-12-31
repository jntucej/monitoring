// src/lib/class-roster.ts
// ─────────────────────────────────────────────────────────────────────────────
// CANONICAL class-roster derivation (D-002 convergence, corrected 2026-12-29).
//
// Enrollment ownership ruling (audit + user correction):
//
//   classes                         — defines the academic class (dept/year/section)
//   student_details.class_id → classes.id — AUTHORITATIVE membership link
//
// Membership rules (strict — do NOT relax):
//
//   1. A student belongs to a class ONLY via:
//        (a) an explicit enrollment link: student_details.class_id = class.id,
//            OR
//        (b) an EXACT (department, year, section) triple match between the
//            student's record and the class's own (department_id, year,
//            section).
//
//   2. Department identity is VALIDATION context, not an enrollment basis.
//      Two classes in the same department with different year/section are
//      disjoint: a student in IT 3A must never surface in IT 3B merely
//      because both belong to IT. Department equality alone NEVER creates
//      membership — it must always be paired with year + section equality.
//
//   3. NULL / empty section means "unsectioned". An unsectioned class
//      matches only students with a NULL/empty section (or an explicit
//      link). A sectioned class matches only students with that exact
//      section (or an explicit link). NULL is NOT defaulted to 'A':
//      `NULLIF(NULLIF(c.section,'A'),'')` treats a NULL section as
//      equivalent to the legacy 'A' default (documented in
//      20281225000005_auto_group_students.sql: `coalesce(sd.section,'A')`).
//      This is a legacy display convention, NOT an invented assignment.
//
//      CRITICAL (user ruling 2026-12-29): a NULL section is a valid,
//      distinct state (unsectioned class, legacy data, or incomplete
//      import). It is NOT section 'A'. Two same-department, same-year
//      classes with different sections are DISJOINT: a student in 3A
//      never appears in 3B merely because both belong to the same
//      department. The triple (dept, year, section) — not the department
//      alone — is the membership predicate.
//
//   4. Students whose enrollment cannot be established (no student_details
//      row, or (dept,year,section) matching no live class) are NOT forced
//      into a class. They are integrity findings (I-01 / I-03 in
//      src/lib/integrity-center.ts), reported to operators, and left
//      unchanged pending approval. Roster queries stay closed.
//
//   5. Soft-deleted users (users.deleted_at IS NOT NULL) are excluded.
//
//   6. Students are never hidden because an OPTIONAL relationship is
//      missing (hostel, etc.). A missing REQUIRED enrollment is an
//      integrity issue, not a silent exclusion — see the Integrity Center.
//
// Both GET /api/faculty/my-class/[id] and GET /api/faculty/attendance/roster
// use CLASS_ROSTER_SQL as their membership source. They are forbidden from
// forking this predicate.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The one and only roster SQL. Parameter order:
 *   $1 = class id (uuid)
 *
 * Membership is a closed OR of:
 *   (a) explicit canonical link  — student_details.class_id = $1
 *   (b) exact triple match       — (dept, year, section) of the student's
 *                                   student_details row equals the class's
 *                                   own triple, with NULL-section handling.
 *
 * The users.department_id column is a FALLBACK source for the department
 * side of the triple only when student_details.department is NULL/empty.
 * It never contributes on its own — year and section equality are always
 * required in addition to the department match.
 */
export const CLASS_ROSTER_SQL = `
  SELECT DISTINCT u.id::text AS user_id,
                  u.name,
                  u.unique_id,
                  sd.roll,
                  sd.year,
                  sd.section AS student_section
    FROM public.users u
    LEFT JOIN public.student_details sd ON sd.user_id = u.id
   WHERE u.role = 'student'
     AND u.deleted_at IS NULL
     AND (
        -- (a) explicit canonical enrollment link
        EXISTS (
          SELECT 1 FROM public.student_details sdx
           WHERE sdx.user_id = u.id
             AND sdx.class_id = $1::uuid
        )
        OR
        -- (b) exact (department, year, section) triple match
        EXISTS (
          SELECT 1
            FROM public.classes c
           WHERE c.id = $1::uuid
             AND (c.department_id::text =
                  COALESCE(NULLIF(sd.department::text, ''), NULLIF(u.department_id::text, ''), '')
                  AND c.year = COALESCE(sd.year, 0)
                AND (
                     -- unsectioned class (NULL/empty section)
                     -- matches students with NULL/empty or legacy-default section
                     (NULLIF(NULLIF(c.section, 'A'), '') IS NULL
                      AND COALESCE(NULLIF(sd.section, 'A'), '') = '')
                     OR
                     -- sectioned class matches exact section
                     (NULLIF(NULLIF(c.section, 'A'), '') IS NOT NULL
                      AND NULLIF(NULLIF(sd.section, 'A'), '') = NULLIF(NULLIF(c.section, 'A'), ''))
                   )
             )
        )
      )
  ORDER BY sd.roll NULLS LAST, u.name
`;

/**
 * Eligible-student WHERE clause (same semantics as CLASS_ROSTER_SQL),
 * exported separately for test assertions and reuse in the Integrity
 * Center drill-downs.
 *
 * Parameter: $1 = class id (uuid)
 * Assumes:    FROM public.users u LEFT JOIN public.student_details sd ON sd.user_id = u.id
 */
export const CLASS_ROSTER_WHERE_SQL = `
  u.role = 'student'
  AND u.deleted_at IS NULL
  AND (
     EXISTS (
       SELECT 1 FROM public.student_details sdx
        WHERE sdx.user_id = u.id
          AND sdx.class_id = $1::uuid
     )
     OR
     EXISTS (
       SELECT 1
         FROM public.classes c
        WHERE c.id = $1::uuid
          AND (c.department_id::text =
                 COALESCE(NULLIF(sd.department::text, ''), NULLIF(u.department_id::text, ''), '')
                 AND c.year = COALESCE(sd.year, 0)
               AND (
                    (NULLIF(NULLIF(c.section, 'A'), '') IS NULL
                     AND COALESCE(NULLIF(sd.section, 'A'), '') = '')
                 OR
                    (NULLIF(NULLIF(c.section, 'A'), '') IS NOT NULL
                     AND NULLIF(NULLIF(sd.section, 'A'), '') = NULLIF(NULLIF(c.section, 'A'), ''))
                 )
          )
     )
  )
`;

export interface ClassRosterStudent {
  user_id: string;
  name: string | null;
  unique_id: string | null;
  roll: string | null;
  year: number | null;
  student_section: string | null;
}
