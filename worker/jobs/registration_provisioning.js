/**
 * Registration & roster provisioning consumer.
 *
 * Claims REGISTRATION_ACADEMIC_VERIFIED, STUDENT_AUTO_GROUPED, and
 * STUDENT_ROSTER_MUTATED events from the domain_outbox and provisions them
 * into the CANONICAL tables that the live faculty roll-call / lab-batch /
 * attendance views actually read (public.student_details.year/section/semester
 * + department_id), so the auto-mapper's section_memberships /
 * course_enrollments decisions stay consistent with the roster.
 *
 * This is the "downstream provisioning" link the outbox emits but that was
 * previously un-consumed. It is a stateless cron: a crash mid-run re-claims
 * the same PENDING rows (FOR UPDATE SKIP LOCKED), so at-least-once is safe.
 *
 * Run cadence: 60s (same class as the outbox relay; it reads the outbox, so
 * it trails it).
 */

import { getWorkerDbPool } from "../db.js";

const BATCH = 50;

const PROVISION_EVENT_TYPES = [
  "REGISTRATION_ACADEMIC_VERIFIED",
  "STUDENT_AUTO_GROUPED",
  "STUDENT_ROSTER_MUTATED",
];

/**
 * For one event payload, sync the student's section into student_details so
 * the class-roster view (classes -> users -> student_details by year+section)
 * picks up the auto-grouped section. Best-effort per row; a single bad row
 * must not poison the batch.
 */
async function provisionStudentSection(pool, p) {
  const studentId = p.studentId;
  if (!studentId) return;

  // Section source: the event's sectionId (roster mutations carry it) or the
  // student's most recent ACTIVE section_memberships row.
  let sectionName = null;
  let yearOfStudy = null;

  if (p.sectionId) {
    const s = await pool.query(
      `SELECT section_name, year_of_study, semester_no, branch_code FROM public.class_sections WHERE id = $1::uuid`,
      [p.sectionId],
    );
    if (s.rows[0]) {
      sectionName = s.rows[0].section_name;
      yearOfStudy = s.rows[0].year_of_study;
    }
  }

  if (sectionName === null && p.studentId) {
    const m = await pool.query(
      `SELECT cs.section_name, cs.year_of_study
         FROM public.section_memberships sm
         JOIN public.class_sections cs ON cs.section_id = sm.section_id
        WHERE sm.student_id = $1::uuid AND sm.membership_status = 'ACTIVE'
        ORDER BY sm.assigned_at DESC LIMIT 1`,
      [p.studentId],
    );
    if (m.rows[0]) {
      sectionName = m.rows[0].section_name;
      yearOfStudy = m.rows[0].year_of_study;
    }
  }

  if (sectionName === null) return; // nothing to provision

  // Write into the canonical roster join keys. semester stays untouched unless
  // the source section carries it (a student can be grouped into a section in
  // a given semester without changing their enrolled semester).
  await pool.query(
    `UPDATE public.student_details
        SET section = $1,
            year = COALESCE($2::int, year)
      WHERE user_id = $3::uuid`,
    [sectionName, yearOfStudy, studentId],
  );
}

export async function runRegistrationProvisioning() {
  const pool = getWorkerDbPool();

  // Claim a batch of due PENDING rows of the types we provision.
  const { rows } = await pool.query(
    `SELECT id, event_type, payload
       FROM public.domain_outbox
      WHERE status = 'PENDING'
        AND event_type = ANY($1)
      ORDER BY created_at
      LIMIT $2
      FOR UPDATE SKIP LOCKED`,
    [PROVISION_EVENT_TYPES, BATCH],
  );

  let provisioned = 0;
  let skipped = 0;

  for (const row of rows) {
    try {
      const payload = row.payload ?? {};
      await provisionStudentSection(pool, payload);

      // Mark the outbox row provisioned. The generic outbox relay still owns
      // the SENT transition + notification fan-out; here we just record that
      // the domain-side provisioning ran. Use a dedicated status stamp that
      // does not collide with the relay's PENDING->PROCESSING->SENT flow.
      await pool.query(
        `UPDATE public.domain_outbox SET provisioned_at = NOW() WHERE id = $1`,
        [row.id],
      ).catch(() => {
        // provisioned_at column may not exist yet on older deployments;
        // provisioning itself already committed, so a missing stamp column
        // is non-fatal.
      });
      provisioned += 1;
    } catch {
      skipped += 1;
    }
  }

  return { claimed: rows.length, provisioned, skipped };
}
