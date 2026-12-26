/* ───────────────────────────────────────────────────────────────────────
 * src/lib/resource-library/sync.ts
 * Idempotent synchronization of resource spaces from the source of truth:
 * classes → subjects (via faculty_assignments.subject_code) → resource_spaces.
 *
 * - New classes/subjects create spaces.
 * - New subjects associated with a class create the matching space.
 * - Students joining/leaving a class: access computed on read via class_id,
 *   so no per-student sync needed (no data loss when a student leaves).
 * - Faculty assignments: reflected in space faculty assignment table via
 *   faculty_assignments re-read on access checks.
 * - Idempotent: repeated syncs never duplicate spaces, memberships or perms.
 * - Never deletes resource data when a student leaves / faculty changes.
 * ─────────────────────────────────────────────────────────────────────── */

import { query } from "@/lib/postgres";

export interface SpaceRow {
  id: string;
  class_id: string;
  subject_code: string;
}

export interface ClassSubjectLink {
  classId: string;
  subjectCode: string;
  departmentId: string;
}

/** Discover all active (class, subject) pairs from faculty assignments. */
async function discoverLinks(): Promise<ClassSubjectLink[]> {
  const { rows } = await query<{
    class_id: string;
    subject_code: string;
    department_id: string;
  }>(
    `SELECT DISTINCT c.id AS class_id,
            fa.subject_code,
            c.department_id
       FROM public.classes c
       JOIN public.faculty_assignments fa
         ON fa.class_id = c.id AND fa.is_active
       JOIN public.subjects s ON s.code = fa.subject_code
      WHERE c.is_active
      ORDER BY class_id, subject_code`,
  );
  return rows.map((r) => ({
    classId: r.class_id,
    subjectCode: r.subject_code,
    departmentId: r.department_id,
  }));
}

/** Compute desired spaces from source of truth. */
async function desiredSpaces(): Promise<ClassSubjectLink[]> {
  const links = await discoverLinks();
  return links;
}

/** Sync spaces; returns {created, existing, total}. Idempotent. */
export async function syncResourceSpaces() {
  const desired = await desiredSpaces();
  let created = 0;
  let existing = 0;

  for (const link of desired) {
    const { rows } = await query<{ id: string }>(
      `INSERT INTO public.resource_spaces (class_id, subject_code)
       VALUES ($1::uuid, $2)
       ON CONFLICT (class_id, subject_code) DO NOTHING
       RETURNING id`,
      [link.classId, link.subjectCode],
    );
    if (rows.length === 1) {
      created += 1;
      await query(
        `INSERT INTO public.resource_audit_events (actor_id, action, details)
         VALUES (NULL, 'RESOURCE_SPACE_CREATED', $1::jsonb)`,
        [JSON.stringify({ classId: link.classId, subjectCode: link.subjectCode })],
      );
    } else {
      existing += 1;
    }
  }

  return { created, existing, total: desired.length };
}

/** List all active spaces with class + subject metadata. */
export async function listSpaces() {
  const { rows } = await query<SpaceRow & { label?: string; department_id?: string }>(
    `SELECT rs.id, rs.class_id, rs.subject_code,
            s.label AS subject_label,
            c.department_id,
            c.year, c.section
       FROM public.resource_spaces rs
       JOIN public.classes c ON c.id = rs.class_id
       LEFT JOIN public.subjects s ON s.code = rs.subject_code
      WHERE rs.is_active AND c.is_active
      ORDER BY c.department_id, c.year, c.section, s.sort_order, rs.subject_code`,
  );
  return rows;
}

/** Get a space by id with class/subject metadata. */
export async function getSpace(spaceId: string) {
  const { rows } = await query<SpaceRow & { label?: string; department_id?: string }>(
    `SELECT rs.id, rs.class_id, rs.subject_code,
            s.label AS subject_label,
            c.department_id,
            c.year, c.section, c.name AS class_name
       FROM public.resource_spaces rs
       JOIN public.classes c ON c.id = rs.class_id
       LEFT JOIN public.subjects s ON s.code = rs.subject_code
      WHERE rs.id = $1::uuid AND rs.is_active`,
    [spaceId],
  );
  return rows[0] ?? null;
}

/** Given a subject code, find all spaces across active classes. */
export async function spacesBySubject(subjectCode: string) {
  const { rows } = await query<SpaceRow & { classId?: string; departmentId?: string }>(
    `SELECT rs.id, rs.class_id, rs.subject_code,
            c.department_id,
            c.year, c.section
       FROM public.resource_spaces rs
       JOIN public.classes c ON c.id = rs.class_id
      WHERE rs.subject_code = $1 AND rs.is_active AND c.is_active
      ORDER BY c.year, c.section`,
    [subjectCode],
  );
  return rows;
}

export { syncResourceSpaces as sync };
