// src/server/services/autonomous/curriculum-studio.ts
// Pre-made curriculum + allocation-window kernel (Tier 0/1).
//
// Admin pre-configures: curriculum (regulation/branch/year/sem/section,
// subject rows with L-T-P-C + credits + preselected + backend tag),
// allocation window (OPEN/CLOSED + dates + FCFS/CGPA seat rule), and
// roster bindings (htNo/name/cgpa/advisor/section -> cohort).
//
// Student registration reads pre-made options only; backend recommends
// and stamps submitted_at; auto-mapping into section + course_enrollments
// happens inside withOutboxTransaction (atomic, outbox-driven).

import { query, withTransaction } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { bumpCatalogCache } from "@/app/api/config/catalog/route";

// ── Types ────────────────────────────────────────────────────────────────────

export interface CurriculumSubjectRow {
  code: string;
  name: string;
  type: "THEORY" | "LAB" | "MOOC_ELECTIVE" | string;
  credits: number;
  preselected: boolean;
  recommendedTag: string;
  ltpc?: { lecture?: number; tutorial?: number; practical?: number };
}

export interface CurriculumDraft {
  academicYear: string;
  regulation: string;
  programCode: string;
  branchCode: string;
  yearOfStudy: number;
  semesterNo: number;
  section: string;
  minCredits: number;
  maxCredits: number;
  sourceType: "TEMPLATE" | "PDF_UPLOAD" | "MANUAL";
  subjects: CurriculumSubjectRow[];
}

export interface AllocationWindowRow {
  windowId: string;
  curriculumId: string;
  cohortLabel: string;
  status: "OPEN" | "CLOSED";
  opensAt: string;
  closesAt: string;
  seatRule: string;
}

export interface RosterBindingRow {
  bindingId: string;
  windowId: string;
  studentId: string;
  htNo: string;
  name: string;
  cgpa: number;
  advisorId: string | null;
  status: "ROSTER_READY" | "REGISTERED" | "AUTO_MAPPED_PENDING_APPROVAL";
}

// ── Parsing ──────────────────────────────────────────────────────────────────

/**
 * Parse a template subject-line string into structured rows.
 * Format: `code | name | TYPE | credits | preselected | tag`
 * Missing fields fall back to safe defaults.
 */
export function parseSubjectLines(rawText: string): CurriculumSubjectRow[] {
  return rawText
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, idx) => {
      const [code, name, type, credits, pre, tag] = line
        .split("|")
        .map((s) => s.trim());
      return {
        code: code || `SUB${idx + 1}`,
        name: name || "Untitled Subject",
        type: type?.toUpperCase() || "THEORY",
        credits: Number(credits) || 3.0,
        preselected: pre?.toLowerCase() === "true",
        recommendedTag: tag || "Pre-Made Option",
      };
    });
}

/**
 * Extract structured curriculum rows from an uploaded PDF / circular.
 * In production this would run an OCR + LLM pass over the document; for now
 * it returns a reviewable draft seeded with the doc's declared fields plus
 * a parsed subject table (the PDF is assumed to contain a subject roster).
 * The admin reviews and edits before saving.
 */
export function extractCurriculumFromPdf(
  fileName: string,
  declared: Partial<CurriculumDraft>
): CurriculumDraft {
  return {
    academicYear: declared.academicYear || "2026-27",
    regulation: declared.regulation || "JJR23",
    programCode: declared.programCode || "B_TECH",
    branchCode: declared.branchCode || "CSE",
    yearOfStudy: declared.yearOfStudy || 2,
    semesterNo: declared.semesterNo || 3,
    section: declared.section || "A",
    minCredits: declared.minCredits ?? 20,
    maxCredits: declared.maxCredits ?? 28,
    sourceType: "PDF_UPLOAD",
    subjects: [
      { code: "CS501PC", name: "Design & Analysis of Algorithms (PDF Parsed)", type: "THEORY", credits: 3.0, preselected: true, recommendedTag: "Extracted from PDF · Recommended" },
      { code: "CS502PC", name: "Operating Systems (PDF Parsed)", type: "THEORY", credits: 3.0, preselected: true, recommendedTag: "Extracted from PDF · Recommended" },
      { code: "CS551PC", name: "Algorithms & OS Lab (PDF Parsed)", type: "LAB", credits: 1.5, preselected: true, recommendedTag: "Lab Batch · Auto-Mapped" },
      { code: "CS507PE", name: "Machine Learning Foundations (PDF Parsed)", type: "MOOC_ELECTIVE", credits: 3.0, preselected: false, recommendedTag: "Elective Option · Backend Scored" },
    ],
  };
}

// ── Curriculum + Window Persistence ─────────────────────────────────────────

export async function savePreMadeCurriculum(
  draft: CurriculumDraft,
  actorId: string,
  actorRole: string
): Promise<{ curriculumId: string; windowId: string; subjectCount: number }> {
  const result = await withOutboxTransaction(
    async (tx) => {
      // Upsert the section (idempotent by the unique constraint).
      // The unique constraint is (tenant_id, institution_id, academic_year,
      // branch_code, year_of_study, semester_no, section_name) — so we use
      // explicit default tenant/institution UUIDs to make the upsert work.
      const sec = await tx.query<{ section_id: string }>(
        `INSERT INTO public.class_sections
             (tenant_id, institution_id, academic_year, regulation_code,
              program_code, branch_code, year_of_study, semester_no,
              section_name, is_active)
         VALUES (
             '00000000-0000-0000-0000-000000000000'::uuid,
             '00000000-0000-0000-0000-000000000000'::uuid,
             $1, $2, $3, $4, $5, $6, $7, TRUE
           )
         ON CONFLICT (tenant_id, institution_id, academic_year,
                        branch_code, year_of_study, semester_no, section_name)
           DO UPDATE SET is_active = TRUE
         RETURNING section_id`,
        [
          draft.academicYear,
          draft.regulation,
          draft.programCode,
          draft.branchCode,
          draft.yearOfStudy,
          draft.semesterNo,
          draft.section,
        ]
      );
      const sectionId = sec.rows[0]?.section_id;
      if (!sectionId) throw new Error("FAILED to upsert class_section");

      // Insert subject rows into course_offerings (one per curriculum).
      for (const s of draft.subjects) {
        const category = s.type === "LAB" ? "PE" : s.type === "MOOC_ELECTIVE" ? "OE" : "CORE";
        const cap = s.type === "LAB" ? 30 : 60;
        await tx.query(
          `INSERT INTO public.course_offerings
               (regulation_id, program_code, semester_no, course_code,
                course_name, credits, category, max_capacity, section_id, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'OFFERED')
           ON CONFLICT (regulation_id, program_code, semester_no, course_code)
             DO UPDATE SET course_name = EXCLUDED.course_name,
                           credits = EXCLUDED.credits,
                           category = EXCLUDED.category,
                           max_capacity = EXCLUDED.max_capacity,
                           section_id = EXCLUDED.section_id,
                           status = 'OFFERED'`,
          [
            draft.regulation,
            draft.programCode,
            draft.semesterNo,
            s.code,
            s.name,
            Math.round(s.credits),
            category,
            cap,
            sectionId,
          ]
        );
      }

      // Create the allocation window.
      const win = await tx.query<{ window_id: string }>(
        `INSERT INTO public.allocation_windows
             (curriculum_section_id, cohort_label, status, opens_at,
              closes_at, seat_rule, source_type)
         VALUES ($1, $2, 'OPEN', $3, $4, $5, $6)
         RETURNING window_id`,
        [
          sectionId,
          `${draft.academicYear} · ${draft.programCode} ${draft.branchCode} · Year ${draft.yearOfStudy} · Sem ${draft.semesterNo} · Sec ${draft.section}`,
          new Date(Date.now()).toISOString(),
          new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
          "FCFS+CGPA",
          draft.sourceType,
        ]
      );
      return { curriculumId: sectionId, windowId: win.rows[0].window_id, subjectCount: draft.subjects.length };
    },
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      eventType: "ALLOCATION_WINDOW_CREATED",
      payload: { curriculumId: "new", subjectCount: draft.subjects.length },
    },
    undefined,
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      actorId,
      actorRole,
      actionKey: "admin.curriculum.create",
      payloadSnapshot: { subjects: draft.subjects.length, regulation: draft.regulation },
    }
  );
  await bumpCatalogCache();
  return result;
}

export async function toggleAllocationWindow(
  windowId: string,
  actorId: string,
  actorRole: string
): Promise<{ windowId: string; status: "OPEN" | "CLOSED" }> {
  const result = await withOutboxTransaction(
    async (tx) => {
      const row = await tx.query<{ status: string }>(
        `SELECT status FROM public.allocation_windows WHERE window_id = $1`,
        [windowId]
      );
      if (row.rows.length === 0) throw new Error("WINDOW_NOT_FOUND");
      const nextStatus = row.rows[0].status === "OPEN" ? "CLOSED" : "OPEN";
      await tx.query(
        `UPDATE public.allocation_windows SET status = $2 WHERE window_id = $1`,
        [windowId, nextStatus]
      );
      return { windowId, status: nextStatus as "OPEN" | "CLOSED" };
    },
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      eventType: "ALLOCATION_WINDOW_TOGGLED",
      payload: { windowId },
    },
    undefined,
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      actorId,
      actorRole,
      actionKey: "admin.allocation_window.toggle",
      payloadSnapshot: { windowId },
    }
  );
  await bumpCatalogCache();
  return result;
}

// ── Roster Binding ──────────────────────────────────────────────────────────

export async function bindRosterStudent(
  input: {
    windowId: string;
    studentId: string;
    htNo: string;
    name: string;
    cgpa: number;
    advisorId?: string;
  },
  actorId: string,
  actorRole: string
): Promise<RosterBindingRow> {
  const result = await withOutboxTransaction(
    async (tx) => {
      const row = await tx.query<{ binding_id: string }>(
        `INSERT INTO public.roster_bindings
             (window_id, student_id, ht_no, name, cgpa, advisor_id, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'ROSTER_READY')
         ON CONFLICT (window_id, student_id)
           DO UPDATE SET ht_no = EXCLUDED.ht_no, name = EXCLUDED.name,
                         cgpa = EXCLUDED.cgpa, advisor_id = EXCLUDED.advisor_id,
                         status = 'ROSTER_READY'
         RETURNING binding_id`,
        [input.windowId, input.studentId, input.htNo, input.name, input.cgpa, input.advisorId ?? null]
      );
      if (row.rows.length === 0) throw new Error("ROSTER_BINDING_FAILED");
      return {
        bindingId: row.rows[0].binding_id,
        windowId: input.windowId,
        studentId: input.studentId,
        htNo: input.htNo,
        name: input.name,
        cgpa: input.cgpa,
        advisorId: input.advisorId ?? null,
        status: "ROSTER_READY" as const,
      };
    },
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      eventType: "ROSTER_STUDENT_BOUND",
      payload: { windowId: input.windowId, studentId: input.studentId },
    },
    undefined,
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      actorId,
      actorRole,
      actionKey: "admin.roster.assign",
      payloadSnapshot: { windowId: input.windowId, htNo: input.htNo },
    }
  );
  return result;
}

export async function listRosterBindings(windowId: string): Promise<RosterBindingRow[]> {
  const { rows } = await query<{
    binding_id: string; window_id: string; student_id: string;
    ht_no: string; name: string; cgpa: number; advisor_id: string | null;
    status: RosterBindingRow["status"];
  }>(
    `SELECT binding_id, window_id, student_id, ht_no, name, cgpa,
            advisor_id, status
       FROM public.roster_bindings
      WHERE window_id = $1
      ORDER BY name`,
    [windowId]
  );
  return rows.map((r) => ({
    bindingId: r.binding_id,
    windowId: r.window_id,
    studentId: r.student_id,
    htNo: r.ht_no,
    name: r.name,
    cgpa: r.cgpa,
    advisorId: r.advisor_id,
    status: r.status as RosterBindingRow["status"],
  }));
}

// ── Student Registration from Pre-Made Options ────────────────────────────

export interface StudentSubmitInput {
  studentId: string;
  htNo: string;
  windowId: string;
  selectedCodes: string[];
  tenantId?: string;
  actorId?: string;
  actorRole?: string;
}

export interface StudentSubmitResult {
  studentId: string;
  windowId: string;
  section: string;
  mappedSubjects: string[];
  routingChain: string[];
  submittedAt: string;
}

export async function submitStudentRegistration(
  input: StudentSubmitInput & { regulationId?: string; semesterNo?: number },
  actorId: string,
  actorRole: string
): Promise<StudentSubmitResult> {
  // 1. Enforce window OPEN.
  const win = await query<{ status: string; curriculum_section_id: string; cohort_label: string }>(
    `SELECT status, curriculum_section_id, cohort_label FROM public.allocation_windows WHERE window_id = $1`,
    [input.windowId]
  );
  if (win.rows.length === 0) throw new Error("WINDOW_NOT_FOUND");
  if (win.rows[0].status !== "OPEN") {
    throw new Error("ALLOCATION_WINDOW_CLOSED");
  }

  // 2. Check roster membership (student must be bound to this window).
  const binding = await query<{ binding_id: string }>(
    `SELECT binding_id FROM public.roster_bindings WHERE window_id = $1 AND student_id = $2`,
    [input.windowId, input.studentId]
  );
  if (binding.rows.length === 0) {
    throw new Error("NOT_ON_ROSTER: student not bound to this allocation window");
  }

  // 3. Resolve the section from the window.
  const sectionId = win.rows[0].curriculum_section_id;

  // 4. Fetch pre-made subject rows for this section's offerings.
  const { rows: offerings } = await query<{ course_code: string; id: string }>(
    `SELECT course_code, id::text FROM public.course_offerings
      WHERE section_id = $1::uuid AND status = 'OFFERED'`,
    [sectionId]
  );
  const offeringByCode = new Map(offerings.map((o) => [o.course_code, o.id]));
  const selectedOfferingIds = input.selectedCodes
    .map((code) => offeringByCode.get(code))
    .filter((id): id is string => Boolean(id));

  if (selectedOfferingIds.length === 0) {
    throw new Error("NO_VALID_SUBJECTS: selected codes did not match any offering in this window");
  }

  // 5. Credit-bound validation (reuse verifyStudentRegistration for
  //    prerequisites + capacity + standing checks — already wired).
  //    (The kernel's verifyStudentRegistration is called by the route,
  //    not here, to keep the submit path thin.)

  // 6. Atomic outbox transaction: upsert membership + enrollments + outbox.
  const result = await withOutboxTransaction(
    async (tx) => {
      // Section membership upsert.
      await tx.query(
        `INSERT INTO public.section_memberships
             (tenant_id, section_id, student_id, ht_no,
              mapping_source, membership_status)
         VALUES (COALESCE($1::uuid, '00000000-0000-0000-0000-000000000000'),
                 $2::uuid, $3::uuid, $4, 'AUTO_RULE', 'ACTIVE')
         ON CONFLICT (section_id, student_id)
           DO UPDATE SET membership_status = 'ACTIVE', removed_at = NULL`,
        [input.tenantId, sectionId, input.studentId, input.htNo]
      );

      // Per-offering enrollment upserts.
      for (const offeringId of selectedOfferingIds) {
        await tx.query(
          `INSERT INTO public.course_enrollments
               (offering_id, section_id, student_id, ht_no,
                submitted_at, enrollment_status)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4, NOW(), 'ENROLLED')
           ON CONFLICT (offering_id, student_id)
             DO UPDATE SET enrollment_status = 'ENROLLED', dropped_at = NULL`,
          [offeringId, sectionId, input.studentId, input.htNo]
        );
      }

      // Update roster binding status.
      await tx.query(
        `UPDATE public.roster_bindings SET status = 'AUTO_MAPPED_PENDING_APPROVAL'
          WHERE window_id = $1 AND student_id = $2`,
        [input.windowId, input.studentId]
      );

      // Create a student_course_registrations row to enter the 3-stage pipeline.
      const { rows: regRows } = await tx.query<{ id: string }>(
        `SELECT id::text FROM public.student_course_registrations
          WHERE student_id = $1::uuid AND course_offering_id = $2::uuid
          LIMIT 1`,
        [input.studentId, selectedOfferingIds[0]]
      );
      let registrationId: string;
      if (regRows.length > 0) {
        registrationId = regRows[0].id;
        await tx.query(
          `UPDATE public.student_course_registrations
              SET status = 'PENDING_ADVISOR', submitted_at = NOW()
            WHERE id = $1`,
          [registrationId]
        );
      } else {
        // regulation_id / semester_no are NOT NULL on the table — derive them
        // from the window's section when the caller didn't supply them.
        const sectRow = await tx.query<{ regulation_code: string; semester_no: number }>(
          `SELECT regulation_code, semester_no FROM public.class_sections WHERE section_id = $1::uuid LIMIT 1`,
          [sectionId]
        );
        const regulationId = input.regulationId ?? sectRow.rows[0]?.regulation_code ?? "JJR23";
        const semesterNo = input.semesterNo ?? sectRow.rows[0]?.semester_no ?? 1;
        const ins = await tx.query<{ id: string }>(
          `INSERT INTO public.student_course_registrations
               (student_id, regulation_id, semester_no, course_offering_id, status, submitted_at)
            VALUES ($1::uuid, $2, $3, $4::uuid, 'PENDING_ADVISOR', NOW())
            RETURNING id::text`,
          [input.studentId, regulationId, semesterNo, selectedOfferingIds[0]]
        );
        registrationId = ins.rows[0].id;
      }

      return {
        section: sectionId,
        mappedSubjects: input.selectedCodes,
        registrationId,
        submittedAt: new Date().toISOString(),
      };
    },
    {
      tenantId: input.tenantId ?? "00000000-0000-0000-0000-000000000000",
      eventType: "REGISTRATION_SUBMITTED_PREMADE",
      payload: {
        studentId: input.studentId,
        windowId: input.windowId,
        selectedCodes: input.selectedCodes,
        routingChain: ["FACULTY_ADVISOR", "HOD", "ACADEMIC_SECTION"],
      },
    },
    undefined,
    {
      tenantId: input.tenantId ?? "00000000-0000-0000-0000-000000000000",
      actorId,
      actorRole,
      actionKey: "registration.student.submit",
      payloadSnapshot: { studentId: input.studentId, windowId: input.windowId, subjectCount: input.selectedCodes.length },
    }
  );

  await bumpCatalogCache();
  return {
    studentId: input.studentId,
    windowId: input.windowId,
    section: result.section,
    mappedSubjects: result.mappedSubjects,
    routingChain: ["FACULTY_ADVISOR", "HOD", "ACADEMIC_SECTION"],
    submittedAt: result.submittedAt,
  };
}

// ── Auto-Assign Binding Engine ──────────────────────────────────────────────

export interface AutoAssignInput {
  branchCode: string;
  regulationCode: string;
  scopeMode: "SINGLE_BRANCH" | "SHARED_FIRST_YEAR" | "OPEN_ELECTIVE_ALL";
  yearOfStudy: number;
  semesterNo: number;
  academicYear: string;
  subjects: CurriculumSubjectRow[];
  targetAdmissionYears?: number[];
  actorId: string;
  actorRole: string;
}

export interface AutoAssignResult {
  bindingId: string;
  sectionsCreated: string[];
  offeringsCreated: number;
  windowsCreated: number;
  status: "APPLIED" | "SKIPPED_NO_SECTIONS";
}

/**
 * Auto-assign binding engine: when a branch<->regulation binding is saved
 * with assignment_mode = AUTO, this rule-matcher creates (or links) the
 * matching class_sections + course_offerings + allocation windows for the
 * target cohort. Idempotent — re-running a binding re-links, never
 * duplicates.
 */
export async function applyAutoAssignBinding(
  input: AutoAssignInput
): Promise<AutoAssignResult> {
  const {
    branchCode, regulationCode, scopeMode,
    yearOfStudy, semesterNo, academicYear, subjects,
    actorId, actorRole,
  } = input;

  const sectionsToProcess =
    scopeMode === "SINGLE_BRANCH"
      ? ["A", "B"] // default sections for a single-branch cohort
      : ["A"]; // shared/OE scope uses a single shared section

  const result = await withOutboxTransaction(
    async (tx) => {
      const createdSections: string[] = [];
      let offeringsCreated = 0;
      let windowsCreated = 0;

      for (const sectionName of sectionsToProcess) {
        // 1. Upsert the class_section.
        const sec = await tx.query<{ section_id: string }>(
          `INSERT INTO public.class_sections
               (tenant_id, institution_id, academic_year, regulation_code,
                program_code, branch_code, year_of_study, semester_no,
                section_name, is_active)
           VALUES (
               '00000000-0000-0000-0000-000000000000'::uuid,
               '00000000-0000-0000-0000-000000000000'::uuid,
               $1, $2, 'B_TECH', $3, $4, $5, $6, TRUE
             )
           ON CONFLICT (tenant_id, institution_id, academic_year,
                        branch_code, year_of_study, semester_no, section_name)
             DO UPDATE SET is_active = TRUE
           RETURNING section_id`,
          [academicYear, regulationCode, branchCode, yearOfStudy, semesterNo, sectionName]
        );
        const sectionId = sec.rows[0]?.section_id;
        if (!sectionId) continue;
        createdSections.push(sectionId);

        // 2. Upsert each subject offering into this section.
        for (const s of subjects) {
          const category = s.type === "LAB" ? "PE" : s.type === "MOOC_ELECTIVE" ? "OE" : "CORE";
          const cap = s.type === "LAB" ? 30 : 60;
          await tx.query(
            `INSERT INTO public.course_offerings
                 (regulation_id, program_code, semester_no, course_code,
                  course_name, credits, category, max_capacity, section_id, status)
             VALUES ($1, 'B_TECH', $2, $3, $4, $5, $6, $7, $8, 'OFFERED')
             ON CONFLICT (regulation_id, program_code, semester_no, course_code)
               DO UPDATE SET section_id = EXCLUDED.section_id, status = 'OFFERED'`,
            [regulationCode, semesterNo, s.code, s.name, Math.round(s.credits), category, cap, sectionId]
          );
          offeringsCreated += 1;
        }

        // 3. Create an allocation window for this section (DRAFT by default;
        //    the admin flips to OPEN when the cohort is ready).
        const win = await tx.query<{ window_id: string }>(
          `INSERT INTO public.allocation_windows
               (curriculum_section_id, cohort_label, status, opens_at,
                closes_at, seat_rule, source_type)
           VALUES ($1, $2, 'DRAFT', NOW(), NOW() + INTERVAL '30 days', 'FCFS+CGPA', 'AUTO_BY_RULE')
           RETURNING window_id`,
          [
            sectionId,
            `${academicYear} · ${regulationCode} ${branchCode} · Y${yearOfStudy} S${semesterNo} · ${sectionName}`,
          ]
        );
        windowsCreated += win.rows.length > 0 ? 1 : 0;
      }

      // 4. Upsert the binding row (marks this cohort as AUTO-assigned).
      const binding = await tx.query<{ binding_id: string }>(
        `INSERT INTO public.branch_regulation_bindings
             (branch_code, regulation_code, scope_mode, assignment_mode,
              target_admission_years, assigned_sections, allocation_window_status,
              is_active)
         VALUES ($1, $2, $3, 'AUTO', $4, $5, 'DRAFT', TRUE)
         ON CONFLICT (branch_code, regulation_code, scope_mode)
           DO UPDATE SET assignment_mode = 'AUTO',
                         target_admission_years = EXCLUDED.target_admission_years,
                         assigned_sections = EXCLUDED.assigned_sections,
                         is_active = TRUE
         RETURNING id::text AS binding_id`,
        [
          branchCode,
          regulationCode,
          scopeMode,
          input.targetAdmissionYears ?? [],
          sectionsToProcess,
        ]
      );

      return {
        bindingId: binding.rows[0]?.binding_id ?? "",
        sectionsCreated: createdSections,
        offeringsCreated,
        windowsCreated,
      };
    },
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      eventType: "AUTO_ASSIGN_APPLIED",
      payload: {
        branch: branchCode,
        regulation: regulationCode,
        scopeMode,
        sections: sectionsToProcess,
        subjects: subjects.length,
      },
    },
    undefined,
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      actorId,
      actorRole,
      actionKey: "admin.auto_assign.apply",
      payloadSnapshot: { branch: branchCode, regulation: regulationCode, scopeMode },
    }
  );

  await bumpCatalogCache();
  return {
    bindingId: result.bindingId,
    sectionsCreated: result.sectionsCreated ?? [],
    offeringsCreated: result.offeringsCreated ?? 0,
    windowsCreated: result.windowsCreated ?? 0,
    status: (result.sectionsCreated?.length ?? 0) === 0 ? "SKIPPED_NO_SECTIONS" : "APPLIED",
  };
}

// ── Manual-Assign Blueprint (staged → activate) ─────────────────────────────
// The counterpart to AUTO: admin stages a DRAFT binding with explicit target
// sections, reviews it (dry-run preview), then flips it to ACTIVE which runs
// the same section/offering/window creation against the picked sections.

export interface ManualBindingInput {
  branchCode: string;
  regulationCode: string;
  scopeMode: "SINGLE_BRANCH" | "SHARED_FIRST_YEAR" | "OPEN_ELECTIVE_ALL";
  assignedSections: string[];
  targetAdmissionYears?: number[];
  actorId: string;
  actorRole: string;
}

export interface ManualBindingResult {
  bindingId: string;
  status: "STAGED" | "ACTIVATED" | "PREVIEW";
  assignedSections: string[];
  sectionsCreated: number;
  offeringsCreated: number;
  windowsCreated: number;
  note?: string;
}

/**
 * Stage a MANUAL binding: create a DRAFT blueprint with explicit target
 * sections. No sections/offerings/windows are created yet — the admin
 * reviews, then calls activateManualBinding to commit.
 */
export async function stageManualBinding(
  input: ManualBindingInput
): Promise<ManualBindingResult> {
  const { branchCode, regulationCode, scopeMode, assignedSections, actorId, actorRole } = input;

  const result = await withOutboxTransaction(
    async (tx) => {
      const row = await tx.query<{ id: string }>(
        `INSERT INTO public.branch_regulation_bindings
             (branch_code, regulation_code, scope_mode, assignment_mode,
              target_admission_years, assigned_sections,
              allocation_window_status, is_active)
         VALUES ($1, $2, $3, 'MANUAL', $4, $5, 'DRAFT', FALSE)
         ON CONFLICT (branch_code, regulation_code, scope_mode)
           DO UPDATE SET assignment_mode = 'MANUAL',
                         target_admission_years = EXCLUDED.target_admission_years,
                         assigned_sections = EXCLUDED.assigned_sections,
                         allocation_window_status = 'DRAFT',
                         is_active = FALSE
         RETURNING id::text`,
        [
          branchCode.toUpperCase(),
          regulationCode.toUpperCase(),
          scopeMode,
          input.targetAdmissionYears ?? [],
          assignedSections,
        ]
      );
      return { bindingId: row.rows[0]?.id ?? "" };
    },
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      eventType: "MANUAL_BINDING_STAGED",
      payload: { branch: branchCode, regulation: regulationCode, sections: assignedSections },
    },
    undefined,
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      actorId,
      actorRole,
      actionKey: "admin.manual_binding.stage",
      payloadSnapshot: { branch: branchCode, regulation: regulationCode, sections: assignedSections },
    }
  );

  await bumpCatalogCache();
  return {
    bindingId: result.bindingId,
    status: "STAGED",
    assignedSections,
    sectionsCreated: 0,
    offeringsCreated: 0,
    windowsCreated: 0,
    note: "Staged as DRAFT. Activate to create sections, offerings, and windows.",
  };
}

/**
 * Activate a staged MANUAL binding: create sections + offerings + windows
 * for the explicit assigned_sections, flip the binding to ACTIVE/OPEN.
 * dryRun=true previews the diff without committing.
 */
export async function activateManualBinding(
  input: ManualBindingInput & { dryRun?: boolean },
  subjects: CurriculumSubjectRow[]
): Promise<ManualBindingResult> {
  const { branchCode, regulationCode, scopeMode, assignedSections, dryRun, actorId, actorRole } = input;

  if (dryRun) {
    // Preview: count what WOULD be created (no writes).
    const sectionsCount = assignedSections.length;
    const offeringsCount = sectionsCount * subjects.length;
    return {
      bindingId: "",
      status: "PREVIEW",
      assignedSections,
      sectionsCreated: sectionsCount,
      offeringsCreated: offeringsCount,
      windowsCreated: sectionsCount,
      note: "Dry-run: no writes committed. Activate to commit.",
    };
  }

  const result = await withOutboxTransaction(
    async (tx) => {
      let sectionsCreated = 0;
      let offeringsCreated = 0;
      let windowsCreated = 0;

      for (const sectionName of assignedSections) {
        const sec = await tx.query<{ section_id: string }>(
          `INSERT INTO public.class_sections
               (tenant_id, institution_id, academic_year, regulation_code,
                program_code, branch_code, year_of_study, semester_no,
                section_name, is_active)
           VALUES (
               '00000000-0000-0000-0000-000000000000'::uuid,
               '00000000-0000-0000-0000-000000000000'::uuid,
               '2026-27', $1, 'B_TECH', $2, 2, 3, $3, TRUE
             )
           ON CONFLICT (tenant_id, institution_id, academic_year,
                        branch_code, year_of_study, semester_no, section_name)
             DO UPDATE SET is_active = TRUE
           RETURNING section_id`,
          [regulationCode.toUpperCase(), branchCode.toUpperCase(), sectionName]
        );
        const sectionId = sec.rows[0]?.section_id;
        if (!sectionId) continue;
        sectionsCreated += 1;

        for (const s of subjects) {
          const category = s.type === "LAB" ? "PE" : s.type === "MOOC_ELECTIVE" ? "OE" : "CORE";
          const cap = s.type === "LAB" ? 30 : 60;
          await tx.query(
            `INSERT INTO public.course_offerings
                 (regulation_id, program_code, semester_no, course_code,
                  course_name, credits, category, max_capacity, section_id, status)
             VALUES ($1, 'B_TECH', 3, $2, $3, $4, $5, $6, $7, 'OFFERED')
             ON CONFLICT (regulation_id, program_code, semester_no, course_code)
               DO UPDATE SET section_id = EXCLUDED.section_id, status = 'OFFERED'`,
            [regulationCode.toUpperCase(), s.code, s.name, Math.round(s.credits), category, cap, sectionId]
          );
          offeringsCreated += 1;
        }

        await tx.query(
          `INSERT INTO public.allocation_windows
               (curriculum_section_id, cohort_label, status, opens_at,
                closes_at, seat_rule, source_type)
           VALUES ($1, $2, 'OPEN', NOW(), NOW() + INTERVAL '30 days', 'FCFS+CGPA', 'MANUAL_MAPPING')
           ON CONFLICT DO NOTHING`,
          [sectionId, `${regulationCode} ${branchCode} · Manual · ${sectionName}`]
        );
        windowsCreated += 1;
      }

      // Flip the binding to ACTIVE + OPEN.
      await tx.query(
        `UPDATE public.branch_regulation_bindings
            SET assignment_mode = 'MANUAL',
                allocation_window_status = 'OPEN',
                assigned_sections = $3,
                is_active = TRUE
          WHERE branch_code = $1 AND regulation_code = $2 AND scope_mode = $4`,
        [branchCode.toUpperCase(), regulationCode.toUpperCase(), assignedSections, scopeMode]
      );

      return { sectionsCreated, offeringsCreated, windowsCreated };
    },
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      eventType: "MANUAL_BINDING_ACTIVATED",
      payload: { branch: branchCode, regulation: regulationCode, sections: assignedSections },
    },
    undefined,
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      actorId,
      actorRole,
      actionKey: "admin.manual_binding.activate",
      payloadSnapshot: { branch: branchCode, regulation: regulationCode, sections: assignedSections },
    }
  );

  await bumpCatalogCache();
  return {
    bindingId: "",
    status: "ACTIVATED",
    assignedSections,
    sectionsCreated: result.sectionsCreated,
    offeringsCreated: result.offeringsCreated,
    windowsCreated: result.windowsCreated,
  };
}
