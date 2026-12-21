import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import {
  lintTimetable,
  type LintDiagnostic,
} from "@/lib/kernel/timetable-linter";
import {
  computeWorkloadDiff,
  fallbackTimetableGovernance,
  type TimetableGovernance,
  type TimetableGovernanceTier,
} from "@/lib/kernel/timetable-governance";
import { invalidateCatalogCache } from "@/lib/kernel/catalog-cache";
import { isTimetablePrivileged } from "@/lib/timetable-roles";

/**
 * Timetable Studio Service — Zero-Hardcoded Class Timetable & Workload Studio.
 *
 * Every day / period / lunchbreak boundary / working-day set is hydrated from
 * `institution.timetable_templates` (slots_json + working_days). Validation is
 * delegated to the pure kernel linter (`@/lib/kernel/timetable-linter`), so the
 * API, UI and tests share one rule engine.
 *
 * Publishing commits atomically via `withOutboxTransaction` (entries + template
 * status + outbox event + audit_trail in one ACID transaction) and then
 * invalidates the catalog cache.
 */

export type TimetableTemplate = {
  id: string;
  tenantId: string;
  templateCode: string;
  regulationCode: string;
  academicYear: string;
  workingDays: any[];
  slots: any[];
  effectiveWindow: string[];
  status: "DRAFT" | "DRY_RUN_VERIFIED" | "PUBLISHED" | "ARCHIVED";
  policyVersionId: string;
  // Raw snake_case DB fields are retained for the UI/API payload.
  [key: string]: unknown;
};

export type SubjectAllocation = {
  id: string;
  tenantId: string;
  sectionId: string;
  sNo: number;
  courseCode: string;
  shortForm: string;
  subjectName: string;
  category: string;
  workloadLabel: string;
  targetPeriods: number;
  defaultSpan: number;
  defaultRoomCode: string;
  facultyIds: string[];
  isActive: boolean;
  [key: string]: unknown;
};

export type TimetableEntry = {
  id: string;
  tenantId: string;
  templateId: string;
  sectionId: string;
  dayOfWeek: string;
  startPeriod: number;
  spanPeriods: number;
  allocationId: string;
  roomCode: string;
  status: "DRAFT" | "DRY_RUN_VERIFIED" | "PUBLISHED" | "ARCHIVED";
  policyVersion: string;
  updatedBy: string;
  updatedAt: string;
  [key: string]: unknown;
};

export interface TimetableScope {
  role?: string;
  departmentId?: string | null;
  userId?: string;
}

export class TimetableNotFoundError extends Error {
  constructor(message = "Template not found") {
    super(message);
    this.name = "TimetableNotFoundError";
  }
}

export class TimetableConflictError extends Error {
  diagnostics: LintDiagnostic[];
  constructor(diagnostics: LintDiagnostic[]) {
    const errors = diagnostics.filter((d) => d.severity === "error");
    super(
      `Timetable has ${errors.length} blocking lint error(s): ` +
        errors
          .slice(0, 3)
          .map((d) => `[${d.code}] ${d.message}`)
          .join("; "),
    );
    this.name = "TimetableConflictError";
    this.diagnostics = diagnostics;
  }
}

/* ── Row normalizers (DB snake_case → camelCase domain) ─────────────────── */

function parseJsonArray(raw: unknown): any[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseWindow(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((v) => String(v));
  if (typeof raw === "string") {
    const t = raw.trim();
    if (t.startsWith("[")) {
      try {
        const parsed = JSON.parse(t);
        if (Array.isArray(parsed)) return parsed.map((v) => String(v));
      } catch {
        /* fall through to CSV */
      }
    }
    return t
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

type Row = Record<string, any>;

function normalizeTemplate(
  row: Row | null | undefined,
): TimetableTemplate | null {
  if (!row) return null;
  return {
    ...row,
    id: String(row.id),
    tenantId: String(row.tenantId ?? row.tenant_id ?? ""),
    templateCode: String(row.templateCode ?? row.template_code ?? ""),
    regulationCode: String(row.regulationCode ?? row.regulation_code ?? ""),
    academicYear: String(row.academicYear ?? row.academic_year ?? ""),
    workingDays: parseJsonArray(row.workingDays ?? row.working_days),
    slots: parseJsonArray(row.slots ?? row.slots_json),
    effectiveWindow: parseWindow(row.effectiveWindow ?? row.effective_window),
    status: (row.status ?? "DRAFT") as TimetableTemplate["status"],
    policyVersionId: String(row.policyVersionId ?? row.policy_version_id ?? ""),
  };
}

function normalizeAllocation(row: Row): SubjectAllocation {
  return {
    ...row,
    id: String(row.id),
    tenantId: String(row.tenantId ?? row.tenant_id ?? ""),
    sectionId: String(row.sectionId ?? row.section_id ?? ""),
    sNo: Number(row.sNo ?? row.s_no ?? 0),
    courseCode: String(row.courseCode ?? row.course_code ?? ""),
    shortForm: String(row.shortForm ?? row.short_form ?? ""),
    subjectName: String(row.subjectName ?? row.subject_name ?? ""),
    category: String(row.category ?? "THEORY"),
    workloadLabel: String(row.workloadLabel ?? row.workload_label ?? ""),
    targetPeriods: Number(row.targetPeriods ?? row.target_periods ?? 0),
    defaultSpan: Number(row.defaultSpan ?? row.default_span ?? 1),
    defaultRoomCode: String(row.defaultRoomCode ?? row.default_room_code ?? ""),
    facultyIds: Array.isArray(row.facultyIds ?? row.faculty_ids)
      ? (row.facultyIds ?? row.faculty_ids).map(String)
      : [],
    isActive: row.isActive ?? row.is_active ?? true,
  };
}

function normalizeEntry(row: Row): TimetableEntry {
  return {
    ...row,
    id: String(row.id),
    tenantId: String(row.tenantId ?? row.tenant_id ?? ""),
    templateId: String(row.templateId ?? row.template_id ?? ""),
    sectionId: String(row.sectionId ?? row.section_id ?? ""),
    dayOfWeek: String(row.dayOfWeek ?? row.day_of_week ?? ""),
    startPeriod: Number(row.startPeriod ?? row.start_period ?? 0),
    spanPeriods: Number(row.spanPeriods ?? row.span_periods ?? 1),
    allocationId: String(row.allocationId ?? row.allocation_id ?? ""),
    roomCode: String(row.roomCode ?? row.room_code ?? ""),
    status: (row.status ?? "DRAFT") as TimetableEntry["status"],
    policyVersion: String(row.policyVersion ?? row.policy_version ?? ""),
    updatedBy: String(row.updatedBy ?? row.updated_by ?? ""),
    updatedAt: String(row.updatedAt ?? row.updated_at ?? ""),
  };
}

function toLintAllocations(allocations: SubjectAllocation[] | Row[]) {
  return allocations.map((raw) => {
    const a = raw as Row;
    return {
      id: String(a.id),
      sectionId: String(a.sectionId ?? a.section_id ?? ""),
      facultyIds: Array.isArray(a.facultyIds ?? a.faculty_ids)
        ? (a.facultyIds ?? a.faculty_ids).map(String)
        : [],
      targetPeriods: Number(a.targetPeriods ?? a.target_periods ?? 0),
      defaultSpan: Number(a.defaultSpan ?? a.default_span ?? 1),
      defaultRoomCode: a.defaultRoomCode ?? a.default_room_code ?? undefined,
      category: a.category ?? undefined,
    };
  });
}

function toLintEntries(entries: TimetableEntry[] | Row[]) {
  return entries.map((raw) => {
    const e = raw as Row;
    return {
      id: String(e.id),
      sectionId: String(e.sectionId ?? e.section_id ?? ""),
      dayOfWeek: String(e.dayOfWeek ?? e.day_of_week ?? ""),
      startPeriod: Number(e.startPeriod ?? e.start_period ?? 0),
      spanPeriods: Number(e.spanPeriods ?? e.span_periods ?? 1),
      allocationId: String(e.allocationId ?? e.allocation_id ?? ""),
      roomCode: e.roomCode ?? e.room_code ?? undefined,
      status: e.status ?? undefined,
    };
  });
}

/* ── Governance + catalog descriptor helpers ─────────────────────────────── */

export async function loadTimetableGovernance(
  tenantId: string,
): Promise<TimetableGovernance> {
  try {
    const res = await query<{
      scope: string;
      steward_roles: string[];
      owner_roles: string[];
      custodian_roles: string[];
    }>(
      `SELECT scope, steward_roles, owner_roles, custodian_roles
         FROM institution.timetable_governance
        WHERE tenant_id = $1
        ORDER BY scope`,
      [tenantId],
    );
    const rows = res?.rows ?? [];
    if (rows.length > 0) {
      return {
        tiers: rows.map<TimetableGovernanceTier>((r) => ({
          scope: r.scope,
          steward_roles: r.steward_roles ?? [],
          owner_roles: r.owner_roles ?? [],
          custodian_roles: r.custodian_roles ?? [],
        })),
      };
    }
  } catch {
    /* table may be absent pre-migration → fallback below */
  }
  return fallbackTimetableGovernance();
}

/**
 * Resolve the configured `institution.sections` rows a student belongs to.
 *
 * The student's enrolment record (`public.student_details`) is matched against
 * the configured sections on department/branch + year + section code — never
 * a hardcoded mapping. As a secondary source, `public.section_memberships`
 * linked through `public.class_sections` is consulted (same three keys, where
 * the section name is the section code). Missing optional tables degrade to an
 * empty list so the catalog still loads pre-migration.
 */
export async function resolveStudentSectionIds(
  tenantId: string,
  userId: string,
): Promise<string[]> {
  const ids = new Set<string>();
  if (!tenantId || !userId) return [];

  // Primary: student_details → institution.sections.
  try {
    const res = await query<{ id: string }>(
      `SELECT s.id::text AS id
         FROM public.student_details sd
         JOIN institution.sections s
           ON s.tenant_id = $1
          AND COALESCE(s.is_active, TRUE) = TRUE
          AND upper(trim(s.section_code)) = upper(trim(COALESCE(sd.section, '')))
          AND (s.department_id = sd.department OR s.department_id = sd.branch)
          AND (
            sd.year IS NULL
            OR s.year_of_study = NULLIF(regexp_replace(sd.year::text, '\\D', '', 'g'), '')::int
            OR regexp_replace(sd.year::text, '\\D', '', 'g') = ''
          )
        WHERE sd.user_id = $2::uuid`,
      [tenantId, userId],
    );
    for (const row of res?.rows ?? []) {
      if (row.id) ids.add(row.id);
    }
  } catch {
    /* student_details or sections unavailable → try secondary source */
  }

  // Secondary: section_memberships → class_sections → institution.sections.
  if (ids.size === 0) {
    try {
      const res = await query<{ id: string }>(
        `SELECT DISTINCT s.id::text AS id
           FROM public.section_memberships sm
           JOIN public.class_sections cs
             ON cs.section_id = sm.section_id
            AND COALESCE(cs.is_active, TRUE) = TRUE
            AND COALESCE(sm.membership_status, 'ACTIVE') = 'ACTIVE'
           JOIN institution.sections s
             ON s.tenant_id = $1
            AND COALESCE(s.is_active, TRUE) = TRUE
            AND upper(trim(s.section_code)) = upper(trim(cs.section_name))
            AND s.department_id = cs.branch_code
            AND s.year_of_study = cs.year_of_study
          WHERE sm.student_id = $2::uuid`,
        [tenantId, userId],
      );
      for (const row of res?.rows ?? []) {
        if (row.id) ids.add(row.id);
      }
    } catch {
      /* optional table missing → empty scope (student sees nothing) */
    }
  }

  return Array.from(ids);
}

/**
 * Builds the full timetable catalog scoped to the caller's role:
 *   - privileged (admin/sysadmin/principal)   → tenant-wide
 *   - faculty                                 → only allocations they teach
 *   - hod / oie / exam_branch / committee     → their department
 *   - others                                  → tenant-wide (read-only)
 */
export async function buildTimetableCatalog(
  tenantId: string,
  scope: TimetableScope = {},
) {
  const privileged = isTimetablePrivileged(scope.role);
  const departmentScoped =
    Boolean(scope.departmentId) && !privileged && scope.role !== "faculty";

  const templateRes = await query(
    `SELECT * FROM institution.timetable_templates
       WHERE tenant_id = $1 ${departmentScoped ? "AND (department_id = $2 OR department_id IS NULL)" : ""}
       ORDER BY (status = 'DRAFT') DESC, created_at DESC
       LIMIT 1`,
    departmentScoped ? [tenantId, scope.departmentId] : [tenantId],
  );
  const template = normalizeTemplate(templateRes?.rows?.[0]);

  const allocWhere = departmentScoped
    ? `WHERE tenant_id = $1 AND is_active = TRUE
         AND section_id IN (SELECT id FROM institution.sections WHERE department_id = $2)`
    : `WHERE tenant_id = $1 AND is_active = TRUE`;
  const allocationsRes = await query(
    `SELECT * FROM institution.subject_allocations
       ${allocWhere}
       ORDER BY s_no`,
    departmentScoped ? [tenantId, scope.departmentId] : [tenantId],
  );
  let allocations = (allocationsRes?.rows ?? []).map(normalizeAllocation);

  const entryWhere = departmentScoped
    ? `WHERE tenant_id = $1
         AND section_id IN (SELECT id FROM institution.sections WHERE department_id = $2)`
    : `WHERE tenant_id = $1`;
  const entriesRes = await query(
    `SELECT * FROM institution.timetable_entries
       ${entryWhere}
       ORDER BY day_of_week, start_period`,
    departmentScoped ? [tenantId, scope.departmentId] : [tenantId],
  );
  let entries = (entriesRes?.rows ?? []).map(normalizeEntry);

  // Faculty only see allocations they are assigned to (lead or co-instructor).
  if (scope.role === "faculty" && scope.userId) {
    const mine = new Set(
      allocations
        .filter((a) => a.facultyIds.includes(scope.userId as string))
        .map((a) => a.id),
    );
    allocations = allocations.filter((a) => mine.has(a.id));
    entries = entries.filter((e) => mine.has(e.allocationId));
  }

  // Students only see their own section's allocations + slots. The section is
  // resolved from the student's enrolment record against the configured
  // sections (department + year + section code) — never a hardcoded mapping.
  if (scope.role === "student" && scope.userId) {
    const sectionIds = await resolveStudentSectionIds(tenantId, scope.userId);
    const allowed = new Set(sectionIds);
    allocations = allocations.filter((a) => allowed.has(a.sectionId));
    entries = entries.filter((e) => allowed.has(e.sectionId));
  }

  // Sections for pickers (department-scoped).
  const sectionsRes = await query<{
    id: string;
    section_code: string;
    department_id: string;
  }>(
    `SELECT id, section_code, department_id
       FROM institution.sections
      WHERE tenant_id = $1 AND is_active = TRUE
        ${departmentScoped ? "AND department_id = $2" : ""}
      ORDER BY section_code`,
    departmentScoped ? [tenantId, scope.departmentId] : [tenantId],
  ).catch(() => ({
    rows: [] as { id: string; section_code: string; department_id: string }[],
  }));

  const governance = await loadTimetableGovernance(tenantId);
  const lintDiagnostics = validateTimetable({ template, allocations, entries });

  return {
    template,
    allocations,
    entries,
    sections: sectionsRes?.rows ?? [],
    governance,
    lintDiagnostics,
  };
}

/**
 * Validates timetable entries via the zero-hardcoding kernel linter.
 * Days, periods, break boundaries and span limits come from the template.
 */
export function validateTimetable(data: {
  template: TimetableTemplate | null;
  allocations: SubjectAllocation[] | Row[];
  entries: TimetableEntry[] | Row[];
}): LintDiagnostic[] {
  return lintTimetable({
    template: data.template,
    allocations: toLintAllocations(data.allocations),
    entries: toLintEntries(data.entries),
  }).diagnostics;
}

export interface EntryCandidate {
  templateId: string;
  sectionId: string;
  dayOfWeek: string;
  startPeriod: number;
  spanPeriods?: number;
  allocationId: string;
  roomCode: string;
  status?: string;
}

/**
 * Runs the kernel linter against the prospective timetable state with a single
 * candidate entry inserted/replaced. Returns only blocking diagnostics that
 * belong to the candidate entry (so a pre-existing clash on another entry does
 * not blame the new slot).
 */
export async function checkEntryConflicts(
  tenantId: string,
  candidate: EntryCandidate,
  excludeEntryId?: string,
): Promise<LintDiagnostic[]> {
  const tplRes = await query(
    `SELECT * FROM institution.timetable_templates WHERE id = $1 AND tenant_id = $2`,
    [candidate.templateId, tenantId],
  );
  const template = normalizeTemplate(tplRes?.rows?.[0] as Row | undefined);
  if (!template) {
    return [
      {
        code: "missing_template",
        severity: "error",
        message: `Template ${candidate.templateId} not found`,
      },
    ];
  }
  const allocRes = await query(
    `SELECT * FROM institution.subject_allocations WHERE tenant_id = $1 AND is_active = TRUE`,
    [tenantId],
  );
  const allocations = (allocRes?.rows ?? []).map(normalizeAllocation);
  const entryRes = await query(
    `SELECT * FROM institution.timetable_entries WHERE template_id = $1 AND tenant_id = $2`,
    [candidate.templateId, tenantId],
  );
  const existing = (entryRes?.rows ?? [])
    .map(normalizeEntry)
    .filter((e) => e.id !== excludeEntryId);

  const candidateEntry = {
    id: excludeEntryId ?? "__candidate__",
    sectionId: candidate.sectionId,
    dayOfWeek: candidate.dayOfWeek,
    startPeriod: candidate.startPeriod,
    spanPeriods: candidate.spanPeriods ?? 1,
    allocationId: candidate.allocationId,
    roomCode: candidate.roomCode,
    status: candidate.status ?? "DRAFT",
  };

  const lint = lintTimetable({
    template,
    allocations: toLintAllocations(allocations),
    entries: toLintEntries([...existing, candidateEntry]),
  });
  const candidateId = candidateEntry.id;
  return lint.diagnostics.filter(
    (d) => d.severity === "error" && (!d.entryId || d.entryId === candidateId),
  );
}

/**
 * Reconciles workload coverage between allocations and timetable entries for a
 * template. Span-aware via the shared workload diff helper.
 */
export async function reconcileWorkload(templateId: string, tenantId: string) {
  const templateRes = await query<{
    id: string;
    department_id: string | null;
    status: string;
  }>(
    `SELECT id, department_id, status
       FROM institution.timetable_templates
      WHERE id = $1 AND tenant_id = $2`,
    [templateId, tenantId],
  );
  const template = templateRes?.rows?.[0];
  if (!template)
    throw new TimetableNotFoundError(`Template ${templateId} not found`);

  const deptId = template.department_id;
  const allocationsRes = await query(
    `SELECT * FROM institution.subject_allocations
       WHERE tenant_id = $1 AND is_active = TRUE
         ${deptId ? "AND section_id IN (SELECT id FROM institution.sections WHERE department_id = $2)" : ""}
       ORDER BY s_no`,
    deptId ? [tenantId, deptId] : [tenantId],
  );
  const allocations = (allocationsRes?.rows ?? []).map(normalizeAllocation);

  const entriesRes = await query(
    `SELECT * FROM institution.timetable_entries
       WHERE tenant_id = $1 AND template_id = $2
       ORDER BY day_of_week, start_period`,
    [tenantId, templateId],
  );
  const entries = (entriesRes?.rows ?? []).map(normalizeEntry);

  const diff = computeWorkloadDiff(
    allocations.map((a) => ({
      id: a.id,
      sectionId: a.sectionId,
      courseCode: a.courseCode,
      shortForm: a.shortForm,
      subjectName: a.subjectName,
      targetPeriods: a.targetPeriods,
      facultyIds: a.facultyIds,
    })),
    entries.map((e) => ({
      allocationId: e.allocationId,
      spanPeriods: e.spanPeriods,
    })),
  );

  const covered = new Set(
    entries.filter((e) => e.status === "PUBLISHED").map((e) => e.allocationId),
  );
  const uncovered = allocations
    .filter((a) => !covered.has(a.id))
    .map((a) => ({
      allocation_id: a.id,
      subject_name: a.subjectName,
      short_form: a.shortForm,
    }));

  return {
    templateId,
    tenantId,
    totalAllocatedSubjects: allocations.length,
    totalEntries: entries.length,
    publishedEntries: entries.filter((e) => e.status === "PUBLISHED").length,
    uncoveredSubjects: uncovered,
    workloadDiff: diff,
  };
}

export interface PublishActor {
  userId: string;
  role: string;
}

export interface PublishResult {
  templateId: string;
  publishedCount: number;
  diagnostics: LintDiagnostic[];
}

/**
 * Publishes a timetable template atomically:
 *   1. Loads template + allocations + entries inside the transaction.
 *   2. Runs the kernel linter; blocking errors abort with TimetableConflictError
 *      (route maps this to HTTP 409 with the diagnostics).
 *   3. Promotes DRAFT/DRY_RUN_VERIFIED entries + template to PUBLISHED.
 *   4. Writes domain_outbox + audit_trail in the same ACID transaction.
 *   5. Invalidates the catalog cache after commit.
 */
export async function publishTimetable(
  templateId: string,
  tenantId: string,
  actor: PublishActor,
): Promise<PublishResult> {
  const result = await withOutboxTransaction<PublishResult>(
    async (tx) => {
      const tplRes = await tx.query(
        `SELECT * FROM institution.timetable_templates
          WHERE id = $1 AND tenant_id = $2`,
        [templateId, tenantId],
      );
      const template = normalizeTemplate(tplRes?.rows?.[0] as Row | undefined);
      if (!template)
        throw new TimetableNotFoundError(`Template ${templateId} not found`);

      const allocRes = await tx.query(
        `SELECT * FROM institution.subject_allocations
          WHERE tenant_id = $1 AND is_active = TRUE
            AND section_id IN (SELECT id FROM institution.sections WHERE department_id = COALESCE($2, department_id))
          ORDER BY s_no`,
        [tenantId, (template.department_id as string | null) ?? null],
      );
      const allocations = (allocRes?.rows ?? []).map(normalizeAllocation);

      const entryRes = await tx.query(
        `SELECT * FROM institution.timetable_entries
          WHERE template_id = $1 AND tenant_id = $2
          ORDER BY day_of_week, start_period`,
        [templateId, tenantId],
      );
      const entries = (entryRes?.rows ?? []).map(normalizeEntry);

      const lint = lintTimetable({
        template,
        allocations: toLintAllocations(allocations),
        entries: toLintEntries(entries),
      });
      if (!lint.valid) {
        throw new TimetableConflictError(lint.diagnostics);
      }

      const draftEntries = entries.filter(
        (e) => e.status === "DRAFT" || e.status === "DRY_RUN_VERIFIED",
      );

      if (draftEntries.length > 0) {
        await tx.query(
          `UPDATE institution.timetable_entries
              SET status = 'PUBLISHED',
                  updated_by = $3::uuid,
                  updated_at = NOW()
            WHERE template_id = $1 AND tenant_id = $2
              AND status IN ('DRAFT', 'DRY_RUN_VERIFIED')`,
          [
            templateId,
            tenantId,
            /^[0-9a-f-]{36}$/i.test(actor.userId) ? actor.userId : null,
          ],
        );
      }

      await tx.query(
        `UPDATE institution.timetable_templates
            SET status = 'PUBLISHED', updated_at = NOW()
          WHERE id = $1 AND tenant_id = $2`,
        [templateId, tenantId],
      );

      const sectionIds = [...new Set(entries.map((e) => e.sectionId))];
      return {
        templateId,
        publishedCount: draftEntries.length,
        diagnostics: lint.diagnostics,
      };
    },
    {
      tenantId,
      eventType: "TimetablePublished",
      scopeFilter: { template_id: templateId },
      payload: {
        template_id: templateId,
        published_by: actor.userId,
        published_role: actor.role,
        published_at: new Date().toISOString(),
      },
    },
    undefined,
    {
      tenantId,
      actorId: actor.userId,
      actorRole: actor.role,
      actionKey: "timetable.publish",
      payloadSnapshot: { template_id: templateId, actor_role: actor.role },
    },
  );

  // Best-effort cache invalidation after commit.
  await invalidateCatalogCache(tenantId).catch(() => undefined);
  return result;
}

/**
 * Utility: canonical day list used only for legacy callers that need an
 * ordering; the live template.workingDays is always authoritative for rules.
 */
export function getDaysOfWeek(): string[] {
  return [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ];
}
