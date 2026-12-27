// src/lib/student/context-resolver.ts
// Student Role Intelligence Context Resolver (read-only).
// Resolves the authenticated student's identity, organizational scope,
// hostel/mess/mentor/guardian assignments, and read-capability flags.
// Every query is self-scoped to auth.userId — no other student's data is
// ever read. Backend authorization and RLS remain authoritative.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { resolveScope } from "./scope";
import {
  StudentAgentContext,
  StudentEntryType,
  StudentGuardianInfo,
  StudentHostelInfo,
  StudentMentorInfo,
  StudentReadCapabilities,
  StudentTypeCode,
  StudentWardenInfo,
} from "./types";

interface UserDbRow {
  id: string;
  name: string | null;
  email: string | null;
  unique_id: string | null;
  department_id: string | null;
  assigned_hostel: string | null;
}

interface StudentDetailsDbRow {
  roll: string | null;
  year: number | null;
  section: string | null;
  batch: string | null;
  student_type: string | null;
  current_entry_type: string | null;
  class_representative: boolean | null;
  department: string | null;
  branch: string | null;
  semester: string | null;
  regulation: string | null;
  course: string | null;
  hostel_block: string | null;
  room_number: string | null;
  hostel_curfew_time: string | null;
  warden_id: string | null;
}

interface DepartmentDbRow {
  code: string;
  name: string;
}

interface HostelBuildingDbRow {
  code: string;
  name: string;
  curfew_time: string | null;
}

interface MentorDbRow {
  mentor_id: string;
  mentor_name: string | null;
  academic_year: number | null;
  status: string;
}

interface GuardianDbRow {
  guardian_name: string;
  guardian_relation: string;
  guardian_phone_last4: string;
  verification_status: StudentGuardianInfo["verificationStatus"];
  is_primary: boolean;
}

interface MessDecisionDbRow {
  eligible: boolean;
  reason: string;
  explanation: string | null;
  decided_at: string;
}

/**
 * Resolve the full read-only student context for an authenticated user.
 *
 * @throws Error("STUDENT_NOT_FOUND") when the user row is missing or is not a student.
 */
export async function resolveStudentContext(
  auth: AuthContext,
): Promise<StudentAgentContext> {
  const resolvedAt = new Date().toISOString();

  // ── 1. Student identity (self-scoped) ────────────────────────────────────
  const userRow = await query<UserDbRow>(
    `SELECT id, name, email, unique_id, department_id, assigned_hostel
       FROM public.users
      WHERE id = $1::uuid AND role = 'student'
      LIMIT 1`,
    [auth.userId],
  );

  const user = userRow.rows[0];
  if (!user) {
    // Fail closed for a non-student caller. The gateway already gates these
    // tools to the student role, so this is defense in depth, not the primary
    // control.
    throw new Error("STUDENT_NOT_FOUND");
  }

  // ── 2. Scope (presence, hostel/mess/library/CR flags) ────────────────────
  const scope = await resolveScope(user.id).catch(() => null);
  if (!scope) {
    // resolveScope reads several optional tables; a failure here must not take
    // down the whole resolver. Build a conservative empty scope.
    throw new Error("STUDENT_SCOPE_UNAVAILABLE");
  }

  // ── 3. Student details (optional layer — may not exist) ──────────────────
  // Day scholars and unmapped students have no student_details row; every
  // downstream section degrades gracefully when this is null.
  const detailsRow = await query<StudentDetailsDbRow>(
    `SELECT roll, year, section, batch, student_type, current_entry_type,
            class_representative, department, branch, semester, regulation,
            course, hostel_block, room_number, hostel_curfew_time, warden_id
       FROM public.student_details
      WHERE user_id = $1::uuid
      LIMIT 1`,
    [user.id],
  );
  const sd = detailsRow.rows[0] ?? null;
  const hasStudentDetails = sd !== null;

  const studentType = (sd?.student_type ?? null) as StudentTypeCode | null;
  const entryType = (sd?.current_entry_type ??
    null) as StudentEntryType | null;

  // ── 4. Department name (best-effort; code may be a UUID/short name) ──────
  let departmentName: string | null = null;
  const departmentCode = sd?.department ?? user.department_id ?? null;
  if (departmentCode) {
    const deptRow = await query<DepartmentDbRow>(
      `SELECT code, name
         FROM public.departments
        WHERE lower(code) = lower($1) OR lower(name) = lower($1)
        LIMIT 1`,
      [departmentCode],
    ).catch(() => ({ rows: [] as DepartmentDbRow[] }));
    departmentName = deptRow.rows[0]?.name ?? null;
  }

  // ── 5. Hostel assignment ──────────────────────────────────────────────────
  const blockCode = sd?.hostel_block ?? user.assigned_hostel ?? null;
  let hostel: StudentHostelInfo | null = null;
  if (blockCode || scope.scopes.hostel_resident) {
    let buildingName: string | null = null;
    let curfewTime = sd?.hostel_curfew_time ?? null;
    if (blockCode) {
      const buildingRow = await query<HostelBuildingDbRow>(
        `SELECT code, name, curfew_time
           FROM public.hostel_buildings
          WHERE code = $1
          LIMIT 1`,
        [blockCode],
      ).catch(() => ({ rows: [] as HostelBuildingDbRow[] }));
      const building = buildingRow.rows[0] ?? null;
      buildingName = building?.name ?? null;
      curfewTime = building?.curfew_time ?? curfewTime;
    }
    hostel = {
      block: blockCode,
      roomNumber: sd?.room_number ?? null,
      buildingName,
      curfewTime,
      isResident: scope.scopes.hostel_resident,
    };
  }

  // ── 6. Mess assignment (latest stored eligibility decision) ───────────────
  const messDecisionRow = await query<MessDecisionDbRow>(
    `SELECT eligible, reason, explanation, decided_at::text AS decided_at
       FROM public.mess_eligibility
      WHERE user_id = $1::uuid
      ORDER BY decided_at DESC
      LIMIT 1`,
    [user.id],
  ).catch(() => ({ rows: [] as MessDecisionDbRow[] }));
  const latest = messDecisionRow.rows[0] ?? null;

  // ── 7. Mentor assignment (student is the mentee) ─────────────────────────
  const mentorRow = await query<MentorDbRow>(
    `SELECT ma.mentor_id::text AS mentor_id,
            u.name AS mentor_name,
            ma.academic_year,
            ma.status
       FROM public.mentee_assignments ma
       LEFT JOIN public.users u ON u.id = ma.mentor_id
      WHERE ma.mentee_id = $1::uuid AND ma.status = 'ACTIVE'
      ORDER BY ma.academic_year DESC NULLS LAST
      LIMIT 1`,
    [user.id],
  ).catch(() => ({ rows: [] as MentorDbRow[] }));
  const mentor: StudentMentorInfo | null = mentorRow.rows[0]
    ? {
        mentorId: mentorRow.rows[0].mentor_id,
        mentorName: mentorRow.rows[0].mentor_name,
        academicYear: mentorRow.rows[0].academic_year,
        status: mentorRow.rows[0].status,
      }
    : null;

  // ── 8. Guardians ─────────────────────────────────────────────────────────
  const guardianRows = await query<GuardianDbRow>(
    `SELECT guardian_name,
            guardian_relation,
            guardian_phone_last4,
            verification_status,
            is_primary
       FROM public.guardian_links
      WHERE student_id = $1::uuid
      ORDER BY is_primary DESC, created_at ASC
      LIMIT 10`,
    [user.id],
  ).catch(() => ({ rows: [] as GuardianDbRow[] }));
  const guardians: StudentGuardianInfo[] = guardianRows.rows.map(r => ({
    name: r.guardian_name,
    relation: r.guardian_relation,
    phoneLast4: r.guardian_phone_last4,
    verificationStatus: r.verification_status,
    isPrimary: r.is_primary,
  }));

  // ── 9. Warden (hostel oversight contact, when mapped) ────────────────────
  let warden: StudentWardenInfo | null = null;
  if (sd?.warden_id) {
    const wardenRow = await query<{ id: string; name: string | null }>(
      `SELECT id, name
         FROM public.users
        WHERE id = $1::uuid
        LIMIT 1`,
      [sd.warden_id],
    ).catch(() => ({ rows: [] as { id: string; name: string | null }[] }));
    const w = wardenRow.rows[0];
    if (w) {
      warden = { wardenId: w.id, wardenName: w.name };
    }
  }

  // ── 10. Read-capability flags (derived from scope; agent is read-only) ───
  const capabilities: StudentReadCapabilities = {
    viewAcademics: scope.academics_visible,
    viewHostel: scope.scopes.hostel_resident || scope.scopes.is_day_scholar,
    viewMess: scope.scopes.mess_member,
    viewMessTokens: scope.scopes.mess_token_available,
    viewLibrary: scope.scopes.library_member,
    viewPresence: true,
    viewGuardians: hasStudentDetails,
    viewMentor: mentor !== null,
    canWrite: false, // read-only agent — never mutates
  };

  return {
    studentId: user.id,
    name: user.name,
    roll: sd?.roll ?? null,
    email: user.email,
    uniqueId: user.unique_id,
    department: departmentCode,
    departmentName,
    year: sd?.year ?? null,
    section: sd?.section ?? null,
    batch: sd?.batch ?? null,
    course: sd?.course ?? null,
    branch: sd?.branch ?? null,
    semester: sd?.semester ?? null,
    regulation: sd?.regulation ?? null,
    studentType,
    entryType,
    isClassRepresentative: Boolean(sd?.class_representative),
    hasStudentDetails,
    scope,
    presence: scope.presence,
    hostel,
    mess: {
      isMember: scope.scopes.mess_member,
      tokenAvailable: scope.scopes.mess_token_available,
      latestDecision: latest
        ? {
            eligible: latest.eligible,
            reason: latest.reason,
            explanation: latest.explanation,
            decidedAt: latest.decided_at,
          }
        : null,
    },
    mentor,
    guardians,
    warden,
    capabilities,
    resolvedAt,
  };
}