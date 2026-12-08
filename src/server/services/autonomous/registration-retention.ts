// src/server/services/autonomous/registration-retention.ts
// 4-way retention copies for archived course registrations.
//
// When a registration is academically verified (stage 3), a copy is stamped
// into public.registration_retention_copies for each of the four parties
// (HoD, advisor, student, academic office). The copies are written inside
// withOutboxTransaction so they commit atomically with the outbox event.
//
// retain_until is read from retention_policy_rules (artifact_type
// 'registration_copy') when a rule exists; otherwise the JNTUH 8-yr degree
// window is the cold R2 default.

import { query } from "@/lib/postgres";
import type { Role } from "@/lib/types";

export interface RetentionCopyInput {
  studentId: string;
  academicYear: string;
  semesterNo: number;
  regulationId?: string;
  academicVerifiedBy: string;
  /** The user who performed the verify (typically admin/academic-office). */
  actingUserId: string;
  actingRole: Role;
  /** HoD id for the student's department, when known. */
  hodUserId?: string | null;
  /** Advisor id for the student, when known. */
  advisorUserId?: string | null;
}

/**
 * Write the 4 retention copies. Upsert by (student_id, academic_year,
 * semester_no, party_code) so a re-verification of the same record does not
 * duplicate. Returns the number of rows written/updated.
 */
export async function insertRetentionCopies(
  tx: { query: typeof query },
  input: RetentionCopyInput
): Promise<{ copied: number; retainUntil: string | null }> {
  // Resolve retain_until from the active retention_policy_rules row when
  // present; fall back to the 8-yr JNTUH degree window.
  let retainUntil: string | null = null;
  try {
    const { rows } = await tx.query<{ cold_r2_ttl_years: string | null }>(
      `SELECT cold_r2_ttl_years
         FROM public.retention_policy_rules
        WHERE artifact_type = 'registration_copy'
          AND status = 'ACTIVE'
        ORDER BY version DESC
        LIMIT 1`
    );
    if (rows[0]?.cold_r2_ttl_years) {
      const years = Number(rows[0].cold_r2_ttl_years);
      if (Number.isFinite(years) && years >= 0) {
        const d = new Date();
        d.setFullYear(d.getFullYear() + years);
        retainUntil = d.toISOString();
      }
    }
  } catch {
    // retention_policy_rules table absent → fall through to the default below.
  }
  if (!retainUntil) {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 8);
    retainUntil = d.toISOString();
  }

  // Party → user-id resolution. Each party gets a user id when known;
  // the student party always resolves to the student's own user id.
  const parties: Array<{
    party_code: "hod" | "advisor" | "student" | "academic_office";
    party_user_id: string | null;
    copy_reference: string;
  }> = [
    {
      party_code: "student",
      party_user_id: input.studentId,
      copy_reference: `student-${input.studentId.slice(0, 8)}`,
    },
    {
      party_code: "academic_office",
      party_user_id: input.actingUserId,
      copy_reference: `office-${input.actingUserId.slice(0, 8)}`,
    },
    {
      party_code: "hod",
      party_user_id: input.hodUserId ?? null,
      copy_reference: input.hodUserId ? `hod-${input.hodUserId.slice(0, 8)}` : "hod-unresolved",
    },
    {
      party_code: "advisor",
      party_user_id: input.advisorUserId ?? null,
      copy_reference: input.advisorUserId ? `advisor-${input.advisorUserId.slice(0, 8)}` : "advisor-unresolved",
    },
  ];

  let copied = 0;
  for (const p of parties) {
    await tx.query(
      `INSERT INTO public.registration_retention_copies
         (student_id, academic_year, semester_no, regulation_id,
          party_code, party_user_id, copy_reference,
          academic_verified_by, archived_at, retain_until)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8::uuid, NOW(), $9::timestamptz)
       ON CONFLICT (student_id, academic_year, semester_no, party_code)
       DO UPDATE SET
         party_user_id = EXCLUDED.party_user_id,
         copy_reference = EXCLUDED.copy_reference,
         academic_verified_by = EXCLUDED.academic_verified_by,
         archived_at = NOW(),
         retain_until = EXCLUDED.retain_until`,
      [
        input.studentId,
        input.academicYear,
        input.semesterNo,
        input.regulationId ?? null,
        p.party_code,
        p.party_user_id,
        p.copy_reference,
        input.academicVerifiedBy,
        retainUntil,
      ]
    );
    copied++;
  }

  return { copied, retainUntil };
}

/**
 * Look up the HoD and advisor for a student, used by the verify route to
 * populate the party_user_id fields. Returns null when the source is absent.
 */
export async function resolveRetentionParties(studentId: string): Promise<{
  hodUserId: string | null;
  advisorUserId: string | null;
}> {
  // Advisor: the student's ACTIVE mentee_assignment mentor.
  const { rows: mentorRows } = await query<{ mentor_id: string }>(
    `SELECT mentor_id::text AS mentor_id
       FROM public.mentee_assignments
      WHERE mentee_id = $1::uuid AND status = 'ACTIVE'
      ORDER BY created_at DESC
      LIMIT 1`,
    [studentId]
  );
  const advisorUserId = mentorRows[0]?.mentor_id ?? null;

  // HoD: the faculty row with role 'hod' in the student's department.
  const { rows: deptRows } = await query<{ department_id: string | null }>(
    `SELECT department_id FROM public.users WHERE id = $1::uuid LIMIT 1`,
    [studentId]
  );
  const departmentId = deptRows[0]?.department_id ?? null;

  let hodUserId: string | null = null;
  if (departmentId) {
    const { rows: hodRows } = await query<{ id: string }>(
      `SELECT id::text AS id
         FROM public.users
        WHERE role = 'hod' AND department_id = $1
        LIMIT 1`,
      [departmentId]
    );
    hodUserId = hodRows[0]?.id ?? null;
  }

  return { hodUserId, advisorUserId };
}
