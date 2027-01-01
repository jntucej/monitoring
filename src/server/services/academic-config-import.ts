// src/server/services/academic-config-import.ts
//
// Validate-first bulk import for academic configuration:
//   - regulations  (academic_regulations + academic_policy_rules + branch_regulation_bindings)
//   - courses      (academic_courses, per-semester subject catalogue)
//   - assignments  (faculty_assignments, faculty ↔ class ↔ subject)
//
// Two phases, shared by every admin bulk endpoint:
//   validateAcademicConfig(raw, mode)  -> dry-run report (zero writes)
//   commitAcademicConfig(raw, mode, auth) -> transactional upsert + audit + cache flush
//
// The validator is deliberately forgiving about aliases (snake_case or
// camelCase keys) and strict about referential integrity: unknown programs,
// branches, regulations, faculty, or classes are reported per-item with a
// JSON path so the admin UI can render an actionable preview.

import { query, withTransaction } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";
import { log } from "@/lib/log";

export type ImportMode = "all" | "regulations" | "courses" | "assignments";

export interface ImportIssue {
  path: string;
  message: string;
}

export interface ImportDiffEntry {
  field: string;
  from: unknown;
  to: unknown;
}

export type ImportAction = "CREATE" | "UPDATE" | "SKIP" | "ERROR";

export interface ImportItemReport {
  kind: "regulation" | "course" | "assignment";
  index: number;
  key: string;
  label: string;
  action: ImportAction;
  errors: ImportIssue[];
  warnings: ImportIssue[];
  diff: ImportDiffEntry[];
  /** Normalized row handed to the commit phase. Omitted for invalid items. */
  normalized?: Record<string, unknown>;
}

export interface AcademicImportSummary {
  total: number;
  errors: number;
  warnings: number;
  regulations: { create: number; update: number; error: number };
  courses: { create: number; update: number; error: number };
  assignments: { create: number; update: number; skip: number; error: number };
  policyRules: number;
  bindings: number;
}

export interface AcademicImportReport {
  ok: boolean;
  summary: AcademicImportSummary;
  items: ImportItemReport[];
  errors: Array<ImportIssue & { kind?: string; key?: string }>;
}

const CODE_RE = /^[A-Z0-9][A-Z0-9_.-]{1,31}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const REG_STATUSES = new Set(["DRAFT", "ARCHIVED"]);
const SCOPE_MODES = new Set(["SINGLE_BRANCH", "SHARED_FIRST_YEAR", "OPEN_ELECTIVE_ALL"]);
const ASSIGNMENT_MODES = new Set(["AUTO", "MANUAL"]);
const WINDOW_STATUSES = new Set(["DRAFT", "OPEN", "CLOSED"]);
const ASSIGN_ROLES = new Set(["subject_faculty", "assistant"]);

// ── small normalizers ────────────────────────────────────────────────────────

type RawObj = Record<string, unknown>;

function isObj(v: unknown): v is RawObj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function pick(obj: RawObj, ...keys: string[]): unknown {
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
}

function asStr(v: unknown): string | undefined {
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return undefined;
}

function asUpper(v: unknown): string | undefined {
  const s = asStr(v);
  return s ? s.toUpperCase() : undefined;
}

function asNum(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function asBool(v: unknown): boolean | undefined {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (["true", "1", "yes"].includes(s)) return true;
    if (["false", "0", "no"].includes(s)) return false;
  }
  if (typeof v === "number") return v !== 0;
  return undefined;
}

function asArr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function isPlainObject(v: unknown): v is RawObj {
  return isObj(v);
}

// ── payload extraction ───────────────────────────────────────────────────────

interface ExtractedPayload {
  regulations: unknown[];
  courses: unknown[];
  assignments: unknown[];
}

export function extractImportPayload(raw: unknown, mode: ImportMode): ExtractedPayload {
  if (Array.isArray(raw)) {
    if (mode === "courses") return { regulations: [], courses: raw, assignments: [] };
    if (mode === "assignments") return { regulations: [], courses: [], assignments: raw };
    return { regulations: raw, courses: [], assignments: [] };
  }
  if (!isObj(raw)) return { regulations: [], courses: [], assignments: [] };

  const obj = raw as RawObj;
  const wantRegs = mode === "all" || mode === "regulations";
  const wantCourses = mode === "all" || mode === "courses";
  const wantAssignments = mode === "all" || mode === "assignments";

  let regulations: unknown[] = [];
  if (wantRegs) {
    if (Array.isArray(obj.regulations)) regulations = obj.regulations;
    else if (isObj(obj.regulation)) regulations = [obj.regulation];
    else if (mode === "regulations" && typeof pick(obj, "code", "regulation_code", "regulationCode") === "string" && !pick(obj, "courses")) {
      regulations = [obj];
    }
  }

  let courses: unknown[] = [];
  if (wantCourses) {
    if (Array.isArray(obj.courses)) courses = obj.courses;
    else if (mode === "courses" && typeof pick(obj, "code", "subject_code", "subjectCode") === "string" && !pick(obj, "faculty_id", "faculty_email")) {
      courses = [obj];
    }
  }

  let assignments: unknown[] = [];
  if (wantAssignments) {
    if (Array.isArray(obj.assignments)) assignments = obj.assignments;
    else if (mode === "assignments" && (pick(obj, "faculty_id", "facultyId", "faculty_email", "facultyEmail") !== undefined)) {
      assignments = [obj];
    }
  }

  return { regulations, courses, assignments };
}

// ── DB context ───────────────────────────────────────────────────────────────

interface ExistingRegulation {
  code: string;
  program_code: string;
  effective_from: string;
  effective_to_year: number | null;
  is_active: boolean;
  status: string;
  version: number;
  description: string | null;
  name: string | null;
  min_credits: number;
  max_credits: number;
  attendance_gate_pct: number;
  condonation_floor_pct: number;
  target_batches_label: string | null;
  cloned_from_code: string | null;
  rules_payload: RawObj;
}

interface ExistingCourse {
  code: string;
  title: string;
  branch_code: string;
  regulation_code: string;
  semester_number: number;
  credits: number;
  is_active: boolean;
}

interface DbContext {
  programs: Set<string>;
  branches: Set<string>;
  regs: Map<string, ExistingRegulation>;
  courses: Map<string, ExistingCourse>;
  subjects: Set<string>;
  facultyById: Map<string, { id: string; email: string | null; name: string | null }>;
  facultyByEmail: Map<string, { id: string; email: string | null; name: string | null }>;
  classesById: Map<string, { id: string; department_id: string; year: number; section: string; name: string | null }>;
  classByKey: Map<string, { id: string; department_id: string; year: number; section: string; name: string | null }>;
  existingAssignments: Map<string, { id: string; role: string; is_active: boolean }>;
}

function classKey(dept: string, year: number, section: string): string {
  return `${(dept ?? "").trim()}::${year}::${(section ?? "").trim().toUpperCase()}`;
}

function assignmentKey(facultyId: string, classId: string, subjectCode: string): string {
  return `${facultyId}::${classId}::${subjectCode.toUpperCase()}`;
}

async function loadContext(needAssignments: boolean): Promise<DbContext> {
  const [programs, branches, regs, courses, subjects, faculty, classes] = await Promise.all([
    query<{ code: string }>(`SELECT code FROM public.academic_programs ORDER BY code`),
    query<{ code: string }>(`SELECT code FROM public.academic_branches ORDER BY code`),
    query<ExistingRegulation>(
      `SELECT code, program_code, effective_from::text AS effective_from,
              effective_to_year, is_active, status, version, description, name,
              min_credits::float8 AS min_credits, max_credits::float8 AS max_credits,
              attendance_gate_pct::float8 AS attendance_gate_pct,
              condonation_floor_pct::float8 AS condonation_floor_pct,
              target_batches_label, cloned_from_code,
              COALESCE(rules_payload, '{}'::jsonb) AS rules_payload
         FROM public.academic_regulations`,
    ),
    query<ExistingCourse>(
      `SELECT code, title, branch_code, regulation_code, semester_number,
              credits::float8 AS credits, is_active
         FROM public.academic_courses`,
    ),
    query<{ code: string }>(`SELECT code FROM public.subjects`).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string }[] }; }),
    query<{ id: string; email: string | null; name: string | null }>(
      `SELECT id::text AS id, email, name FROM public.users WHERE role = 'faculty' AND deleted_at IS NULL`,
    ),
    query<{ id: string; department_id: string; year: number; section: string; name: string | null }>(
      `SELECT id::text AS id, department_id, year, section, name
         FROM public.classes WHERE is_active`,
    ),
  ]);

  const facultyById = new Map<string, { id: string; email: string | null; name: string | null }>();
  const facultyByEmail = new Map<string, { id: string; email: string | null; name: string | null }>();
  for (const f of faculty.rows) {
    facultyById.set(f.id, f);
    if (f.email) facultyByEmail.set(f.email.trim().toLowerCase(), f);
  }

  const classesById = new Map<string, { id: string; department_id: string; year: number; section: string; name: string | null }>();
  const classByKey = new Map<string, { id: string; department_id: string; year: number; section: string; name: string | null }>();
  for (const c of classes.rows) {
    classesById.set(c.id, c);
    classByKey.set(classKey(c.department_id, c.year, c.section), c);
  }

  let existingAssignments = new Map<string, { id: string; role: string; is_active: boolean }>();
  if (needAssignments) {
    const res = await query<{ id: string; faculty_id: string; class_id: string; subject_code: string; role: string; is_active: boolean }>(
      `SELECT id::text AS id, faculty_id::text AS faculty_id, class_id::text AS class_id,
              subject_code, role, is_active
         FROM public.faculty_assignments`,
    );
    existingAssignments = new Map(
      res.rows.map((r) => [
        assignmentKey(r.faculty_id, r.class_id, r.subject_code),
        { id: r.id, role: r.role, is_active: Boolean(r.is_active) },
      ]),
    );
  }

  return {
    programs: new Set(programs.rows.map((r) => r.code)),
    branches: new Set(branches.rows.map((r) => r.code)),
    regs: new Map(regs.rows.map((r) => [r.code, r])),
    courses: new Map(courses.rows.map((r) => [r.code, r])),
    subjects: new Set(subjects.rows.map((r) => r.code.toUpperCase())),
    facultyById,
    facultyByEmail,
    classesById,
    classByKey,
    existingAssignments,
  };
}

// ── validation ───────────────────────────────────────────────────────────────

function pushError(errors: ImportIssue[], path: string, message: string) {
  errors.push({ path, message });
}
function pushWarning(warnings: ImportIssue[], path: string, message: string) {
  warnings.push({ path, message });
}

function diffFields(
  existing: Record<string, unknown>,
  next: Record<string, unknown>,
  fields: string[],
): ImportDiffEntry[] {
  const out: ImportDiffEntry[] = [];
  for (const f of fields) {
    const from = existing[f];
    const to = next[f];
    const same =
      (typeof from === "object" && from !== null) || (typeof to === "object" && to !== null)
        ? JSON.stringify(from) === JSON.stringify(to)
        : from === to;
    if (!same) out.push({ field: f, from: from ?? null, to: to ?? null });
  }
  return out;
}

interface NormalizedRegulation {
  code: string;
  name: string | null;
  program_code: string;
  effective_from: string;
  effective_to_year: number | null;
  status: string;
  version: number;
  description: string | null;
  is_active: boolean;
  min_credits: number;
  max_credits: number;
  attendance_gate_pct: number;
  condonation_floor_pct: number;
  target_batches_label: string | null;
  cloned_from_code: string | null;
  rules_payload: RawObj;
  policy_rules: Array<{
    policy_category: string;
    sub_category: string;
    rule_expression: unknown;
    rule_metadata: RawObj;
  }>;
  bindings: Array<{
    branch_code: string;
    scope_mode: string;
    assignment_mode: string;
    target_admission_years: number[];
    assigned_sections: string[];
    allocation_window_status: string;
  }>;
}

interface NormalizedCourse {
  code: string;
  title: string;
  branch_code: string;
  regulation_code: string;
  semester_number: number;
  credits: number;
  is_active: boolean;
}

interface NormalizedAssignment {
  faculty_id: string;
  class_id: string;
  subject_code: string;
  role: string;
  is_active: boolean;
}

export async function validateAcademicConfig(
  raw: unknown,
  mode: ImportMode = "all",
): Promise<AcademicImportReport> {
  const extracted = extractImportPayload(raw, mode);
  const hasAssignments = extracted.assignments.length > 0;
  const ctx = await loadContext(hasAssignments);

  const items: ImportItemReport[] = [];
  const summary: AcademicImportSummary = {
    total: 0,
    errors: 0,
    warnings: 0,
    regulations: { create: 0, update: 0, error: 0 },
    courses: { create: 0, update: 0, error: 0 },
    assignments: { create: 0, update: 0, skip: 0, error: 0 },
    policyRules: 0,
    bindings: 0,
  };

  // Track codes across the whole batch so references and duplicates resolve.
  // Only codes from items that pass validation are considered "available" for
  // later items (so a broken regulation cannot make its courses look valid).
  const validRegCodes = new Set<string>();
  const validCourseCodes = new Set<string>();
  const seenRegCodes = new Set<string>();
  const batchAssignmentKeys = new Set<string>();

  // Flatten nested courses from regulations. Each nested course inherits the
  // parent regulation code when omitted.
  interface RawCourseEntry {
    raw: unknown;
    index: number;
    source: string;
    parentRegulationCode?: string;
  }
  const rawCourses: RawCourseEntry[] = extracted.courses.map((raw, index) => ({
    raw,
    index,
    source: `courses[${index}]`,
  }));

  // ── Regulations ──────────────────────────────────────────────────────────
  extracted.regulations.forEach((entry, index) => {
    const source = `regulations[${index}]`;
    const errors: ImportIssue[] = [];
    const warnings: ImportIssue[] = [];
    const report: ImportItemReport = {
      kind: "regulation",
      index,
      key: `regulation-${index}`,
      label: "Regulation",
      action: "ERROR",
      errors,
      warnings,
      diff: [],
    };

    if (!isObj(entry)) {
      pushError(errors, source, "Each regulation must be a JSON object");
      items.push(report);
      return;
    }
    const obj = entry as RawObj;

    const code = asUpper(pick(obj, "code", "regulation_code", "regulationCode"));
    const name = asStr(pick(obj, "name", "title")) ?? null;
    const programCode = asUpper(pick(obj, "program_code", "programCode", "program"));
    const effectiveFrom = asStr(pick(obj, "effective_from", "effectiveFrom"));
    const effectiveToYear = asNum(pick(obj, "effective_to_year", "effectiveToYear"));
    const statusRaw = asUpper(pick(obj, "status"));
    const version = asNum(pick(obj, "version"));
    const description = asStr(pick(obj, "description")) ?? null;
    const isActiveRaw = asBool(pick(obj, "is_active", "isActive"));
    const minCredits = asNum(pick(obj, "min_credits", "minCredits"));
    const maxCredits = asNum(pick(obj, "max_credits", "maxCredits"));
    const gatePct = asNum(pick(obj, "attendance_gate_pct", "attendanceGatePct"));
    const condonationPct = asNum(pick(obj, "condonation_floor_pct", "condonationFloorPct"));
    const targetBatches = asStr(pick(obj, "target_batches_label", "targetBatchesLabel")) ?? null;
    const clonedFrom = asUpper(pick(obj, "cloned_from_code", "clonedFromCode")) ?? null;
    const rulesPayloadRaw = pick(obj, "rules_payload", "rulesPayload");
    const policyRulesRaw = pick(obj, "policy_rules", "policyRules");
    const bindingsRaw = pick(obj, "bindings");
    const nestedCourses = asArr(pick(obj, "courses"));

    report.label = code || `regulation #${index + 1}`;
    report.key = code ? `regulation:${code}` : `regulation-${index}`;

    if (!code) pushError(errors, `${source}.code`, "code is required");
    else if (!CODE_RE.test(code)) {
      pushError(errors, `${source}.code`, "code must be 2–32 chars: A-Z, 0-9, underscore, dot, dash");
    }

    if (!programCode) pushError(errors, `${source}.program_code`, "program_code is required");
    else if (!ctx.programs.has(programCode)) {
      pushError(
        errors,
        `${source}.program_code`,
        `Unknown program_code "${programCode}". Known: ${[...ctx.programs].join(", ") || "(none)"}`,
      );
    }

    if (!effectiveFrom) pushError(errors, `${source}.effective_from`, "effective_from is required (YYYY-MM-DD)");
    else if (!DATE_RE.test(effectiveFrom) || Number.isNaN(Date.parse(`${effectiveFrom}T00:00:00Z`))) {
      pushError(errors, `${source}.effective_from`, "effective_from must be a valid YYYY-MM-DD date");
    }

    if (effectiveToYear !== undefined) {
      if (!Number.isInteger(effectiveToYear) || effectiveToYear < 2000 || effectiveToYear > 2100) {
        pushError(errors, `${source}.effective_to_year`, "effective_to_year must be an integer between 2000 and 2100");
      } else if (effectiveFrom && DATE_RE.test(effectiveFrom) && effectiveToYear < Number(effectiveFrom.slice(0, 4))) {
        pushError(errors, `${source}.effective_to_year`, "effective_to_year cannot be earlier than effective_from");
      }
    }

    const existing = code ? ctx.regs.get(code) : undefined;
    if (code) {
      if (seenRegCodes.has(code)) {
        pushError(errors, `${source}.code`, `Duplicate regulation code "${code}" within this import`);
      }
      seenRegCodes.add(code);
    }

    let status: string;
    if (statusRaw) {
      if (REG_STATUSES.has(statusRaw)) {
        status = statusRaw;
      } else if (statusRaw === "ACTIVE" && existing?.status === "ACTIVE") {
        // Round-tripping an already-published regulation is allowed; it does
        // not change governance state. Publishing a DRAFT still requires the
        // principal two-person publish workflow.
        status = statusRaw;
      } else if (statusRaw === "ACTIVE") {
        pushError(
          errors,
          `${source}.status`,
          "ACTIVE regulations must be published through the principal publish workflow; import status must be DRAFT or ARCHIVED",
        );
        status = "DRAFT";
      } else {
        pushError(errors, `${source}.status`, "status must be DRAFT or ARCHIVED (or ACTIVE when it is already published)");
        status = "DRAFT";
      }
    } else {
      status = existing?.status ?? "DRAFT";
    }

    let isActive: boolean;
    if (isActiveRaw !== undefined) {
      isActive = isActiveRaw;
      if (isActive && status !== "ACTIVE" && existing?.status !== "ACTIVE") {
        pushWarning(
          warnings,
          `${source}.is_active`,
          "is_active=true on a DRAFT/ARCHIVED regulation does not publish it; publish via the governance workflow",
        );
      }
    } else {
      isActive = existing ? existing.is_active : false;
    }

    if (version !== undefined) {
      if (!Number.isInteger(version) || version < 1 || version > 999) {
        pushError(errors, `${source}.version`, "version must be an integer between 1 and 999");
      }
    }
    const resolvedVersion = version !== undefined ? Math.trunc(version) : existing?.version ?? 1;

    const resolvedMin = minCredits !== undefined ? minCredits : existing?.min_credits ?? 20;
    const resolvedMax = maxCredits !== undefined ? maxCredits : existing?.max_credits ?? 28;
    if (!Number.isFinite(resolvedMin) || resolvedMin < 0 || resolvedMin > 300) {
      pushError(errors, `${source}.min_credits`, "min_credits must be between 0 and 300");
    }
    if (!Number.isFinite(resolvedMax) || resolvedMax < 0 || resolvedMax > 300) {
      pushError(errors, `${source}.max_credits`, "max_credits must be between 0 and 300");
    }
    if (resolvedMin > resolvedMax) {
      pushError(errors, `${source}.min_credits`, "min_credits cannot exceed max_credits");
    }

    const resolvedGate = gatePct !== undefined ? gatePct : existing?.attendance_gate_pct ?? 75;
    const resolvedCondonation = condonationPct !== undefined ? condonationPct : existing?.condonation_floor_pct ?? 65;
    if (!Number.isFinite(resolvedGate) || resolvedGate < 0 || resolvedGate > 100) {
      pushError(errors, `${source}.attendance_gate_pct`, "attendance_gate_pct must be between 0 and 100");
    }
    if (!Number.isFinite(resolvedCondonation) || resolvedCondonation < 0 || resolvedCondonation > 100) {
      pushError(errors, `${source}.condonation_floor_pct`, "condonation_floor_pct must be between 0 and 100");
    }
    if (resolvedCondonation > resolvedGate) {
      pushError(errors, `${source}.condonation_floor_pct`, "condonation_floor_pct cannot exceed attendance_gate_pct");
    }

    let rulesPayload: RawObj = existing?.rules_payload ?? {};
    if (rulesPayloadRaw !== undefined) {
      if (!isPlainObject(rulesPayloadRaw)) {
        pushError(errors, `${source}.rules_payload`, "rules_payload must be a JSON object");
      } else {
        rulesPayload = rulesPayloadRaw;
      }
    }

    const policyRules: NormalizedRegulation["policy_rules"] = [];
    const seenRules = new Set<string>();
    if (policyRulesRaw !== undefined && !Array.isArray(policyRulesRaw)) {
      pushError(errors, `${source}.policy_rules`, "policy_rules must be an array");
    } else {
      asArr(policyRulesRaw).forEach((rule, rIdx) => {
        const rp = `${source}.policy_rules[${rIdx}]`;
        if (!isObj(rule)) {
          pushError(errors, rp, "policy rule must be an object");
          return;
        }
        const ro = rule as RawObj;
        const category = asUpper(pick(ro, "policy_category", "policyCategory"));
        const sub = asUpper(pick(ro, "sub_category", "subCategory"));
        const expr = pick(ro, "rule_expression", "ruleExpression");
        const meta = pick(ro, "rule_metadata", "ruleMetadata");
        let bad = false;
        if (!category) {
          pushError(errors, `${rp}.policy_category`, "policy_category is required");
          bad = true;
        }
        if (!sub) {
          pushError(errors, `${rp}.sub_category`, "sub_category is required");
          bad = true;
        }
        if (expr === undefined || expr === null) {
          pushError(errors, `${rp}.rule_expression`, "rule_expression is required");
          bad = true;
        }
        if (meta !== undefined && !isPlainObject(meta)) {
          pushError(errors, `${rp}.rule_metadata`, "rule_metadata must be a JSON object");
          bad = true;
        }
        if (category && sub) {
          const rk = `${category}::${sub}`;
          if (seenRules.has(rk)) {
            pushError(errors, rp, `Duplicate policy rule ${category}/${sub} within this regulation`);
            bad = true;
          }
          seenRules.add(rk);
        }
        if (!bad && category && sub) {
          policyRules.push({
            policy_category: category,
            sub_category: sub,
            rule_expression: expr,
            rule_metadata: isPlainObject(meta) ? meta : {},
          });
        }
      });
    }

    const bindings: NormalizedRegulation["bindings"] = [];
    const seenBindings = new Set<string>();
    if (bindingsRaw !== undefined && !Array.isArray(bindingsRaw)) {
      pushError(errors, `${source}.bindings`, "bindings must be an array");
    } else {
      asArr(bindingsRaw).forEach((binding, bIdx) => {
        const bp = `${source}.bindings[${bIdx}]`;
        if (!isObj(binding)) {
          pushError(errors, bp, "binding must be an object");
          return;
        }
        const bo = binding as RawObj;
        const branchCode = asStr(pick(bo, "branch_code", "branchCode"));
        const scopeMode = asUpper(pick(bo, "scope_mode", "scopeMode")) ?? "SINGLE_BRANCH";
        const assignmentMode = asUpper(pick(bo, "assignment_mode", "assignmentMode")) ?? "AUTO";
        const windowStatus = asUpper(pick(bo, "allocation_window_status", "allocationWindowStatus")) ?? "DRAFT";
        const yearsRaw = pick(bo, "target_admission_years", "targetAdmissionYears");
        const sectionsRaw = pick(bo, "assigned_sections", "assignedSections");
        let bad = false;
        if (!branchCode) {
          pushError(errors, `${bp}.branch_code`, "branch_code is required");
          bad = true;
        } else if (!ctx.branches.has(branchCode)) {
          pushError(errors, `${bp}.branch_code`, `Unknown branch_code "${branchCode}"`);
          bad = true;
        }
        if (!SCOPE_MODES.has(scopeMode)) {
          pushError(errors, `${bp}.scope_mode`, `scope_mode must be one of ${[...SCOPE_MODES].join(", ")}`);
          bad = true;
        }
        if (!ASSIGNMENT_MODES.has(assignmentMode)) {
          pushError(errors, `${bp}.assignment_mode`, "assignment_mode must be AUTO or MANUAL");
          bad = true;
        }
        if (!WINDOW_STATUSES.has(windowStatus)) {
          pushError(errors, `${bp}.allocation_window_status`, "allocation_window_status must be DRAFT, OPEN, or CLOSED");
          bad = true;
        }
        const years = asArr(yearsRaw).map((y) => asNum(y));
        if (yearsRaw !== undefined && (years.some((y) => y === undefined || !Number.isInteger(y) || y < 2000 || y > 2100))) {
          pushError(errors, `${bp}.target_admission_years`, "target_admission_years must be integers between 2000 and 2100");
          bad = true;
        }
        const sections = asArr(sectionsRaw).map((s) => asStr(s) ?? "").filter(Boolean);
        if (branchCode) {
          const bk = `${branchCode}::${scopeMode}`;
          if (seenBindings.has(bk)) {
            pushError(errors, bp, `Duplicate binding for branch ${branchCode} / scope ${scopeMode}`);
            bad = true;
          }
          seenBindings.add(bk);
        }
        if (!bad && branchCode) {
          bindings.push({
            branch_code: branchCode,
            scope_mode: scopeMode,
            assignment_mode: assignmentMode,
            target_admission_years: years as number[],
            assigned_sections: sections,
            allocation_window_status: windowStatus,
          });
        }
      });
    }

    // Register nested courses for the shared course pass.
    nestedCourses.forEach((c, cIdx) => {
      rawCourses.push({
        raw: c,
        index: cIdx,
        source: `${source}.courses[${cIdx}]`,
        parentRegulationCode: code,
      });
    });

    if (errors.length > 0) {
      report.action = "ERROR";
      summary.regulations.error++;
    } else {
      const normalized: NormalizedRegulation = {
        code: code!,
        name,
        program_code: programCode!,
        effective_from: effectiveFrom!,
        effective_to_year: effectiveToYear !== undefined ? Math.trunc(effectiveToYear) : existing?.effective_to_year ?? null,
        status,
        version: resolvedVersion,
        description,
        is_active: isActive,
        min_credits: resolvedMin,
        max_credits: resolvedMax,
        attendance_gate_pct: resolvedGate,
        condonation_floor_pct: resolvedCondonation,
        target_batches_label: targetBatches,
        cloned_from_code: clonedFrom,
        rules_payload: rulesPayload,
        policy_rules: policyRules,
        bindings,
      };
      report.normalized = normalized as unknown as Record<string, unknown>;
      report.action = existing ? "UPDATE" : "CREATE";
      if (existing) {
        report.diff = diffFields(
          existing as unknown as Record<string, unknown>,
          normalized as unknown as Record<string, unknown>,
          [
            "name",
            "program_code",
            "effective_from",
            "effective_to_year",
            "status",
            "version",
            "description",
            "is_active",
            "min_credits",
            "max_credits",
            "attendance_gate_pct",
            "condonation_floor_pct",
            "target_batches_label",
            "cloned_from_code",
            "rules_payload",
          ],
        );
        summary.regulations.update++;
      } else {
        summary.regulations.create++;
      }
      validRegCodes.add(code!);
      summary.policyRules += policyRules.length;
      summary.bindings += bindings.length;
    }
    items.push(report);
  });

  // ── Courses ──────────────────────────────────────────────────────────────
  const courseItems: ImportItemReport[] = [];
  rawCourses.forEach((entry, flatIndex) => {
    const source = entry.source;
    const errors: ImportIssue[] = [];
    const warnings: ImportIssue[] = [];
    const report: ImportItemReport = {
      kind: "course",
      index: flatIndex,
      key: `course-${flatIndex}`,
      label: `course #${flatIndex + 1}`,
      action: "ERROR",
      errors,
      warnings,
      diff: [],
    };

    if (!isObj(entry.raw)) {
      pushError(errors, source, "Each course must be a JSON object");
      items.push(report);
      return;
    }
    const obj = entry.raw as RawObj;
    const code = asUpper(pick(obj, "code", "subject_code", "subjectCode"));
    const title = asStr(pick(obj, "title", "name", "label"));
    const branchCode = asStr(pick(obj, "branch_code", "branchCode"));
    const regulationCode = asUpper(pick(obj, "regulation_code", "regulationCode")) ?? entry.parentRegulationCode;
    const semesterNumber = asNum(pick(obj, "semester_number", "semesterNumber", "semester"));
    const credits = asNum(pick(obj, "credits"));
    const isActiveRaw = asBool(pick(obj, "is_active", "isActive"));

    report.label = code || `course #${flatIndex + 1}`;
    report.key = code ? `course:${code}` : `course-${flatIndex}`;

    if (!code) pushError(errors, `${source}.code`, "code is required");
    else if (!CODE_RE.test(code)) {
      pushError(errors, `${source}.code`, "code must be 2–32 chars: A-Z, 0-9, underscore, dot, dash");
    }
    if (!title) pushError(errors, `${source}.title`, "title is required");
    if (!branchCode) pushError(errors, `${source}.branch_code`, "branch_code is required");
    else if (!ctx.branches.has(branchCode)) {
      pushError(errors, `${source}.branch_code`, `Unknown branch_code "${branchCode}"`);
    }
    if (!regulationCode) pushError(errors, `${source}.regulation_code`, "regulation_code is required");
    else if (!ctx.regs.has(regulationCode) && !validRegCodes.has(regulationCode)) {
      pushError(
        errors,
        `${source}.regulation_code`,
        `Unknown regulation_code "${regulationCode}" (not in database or this import batch)`,
      );
    }
    if (semesterNumber === undefined) {
      pushError(errors, `${source}.semester_number`, "semester_number (1–12) is required");
    } else if (!Number.isInteger(semesterNumber) || semesterNumber < 1 || semesterNumber > 12) {
      pushError(errors, `${source}.semester_number`, "semester_number must be an integer between 1 and 12");
    }
    if (credits !== undefined && (!Number.isFinite(credits) || credits < 0 || credits > 30)) {
      pushError(errors, `${source}.credits`, "credits must be between 0 and 30");
    }

    const existing = code ? ctx.courses.get(code) : undefined;
    if (code) {
      // Duplicate detection across top-level + nested course lists.
      const prior = courseItems.find((c) => c.key === `course:${code}`);
      if (prior) {
        pushError(errors, `${source}.code`, `Duplicate course code "${code}" within this import`);
      }
    }

    if (errors.length > 0) {
      report.action = "ERROR";
      summary.courses.error++;
    } else {
      const normalized: NormalizedCourse = {
        code: code!,
        title: title!,
        branch_code: branchCode!,
        regulation_code: regulationCode!,
        semester_number: Math.trunc(semesterNumber!),
        credits: credits !== undefined ? credits : existing?.credits ?? 3,
        is_active: isActiveRaw !== undefined ? isActiveRaw : existing ? existing.is_active : true,
      };
      report.normalized = normalized as unknown as Record<string, unknown>;
      report.action = existing ? "UPDATE" : "CREATE";
      if (existing) {
        report.diff = diffFields(
          existing as unknown as Record<string, unknown>,
          normalized as unknown as Record<string, unknown>,
          ["title", "branch_code", "regulation_code", "semester_number", "credits", "is_active"],
        );
        summary.courses.update++;
      } else {
        summary.courses.create++;
      }
      validCourseCodes.add(code!);
    }
    courseItems.push(report);
    items.push(report);
  });

  // ── Assignments ──────────────────────────────────────────────────────────
  extracted.assignments.forEach((entry, index) => {
    const source = `assignments[${index}]`;
    const errors: ImportIssue[] = [];
    const warnings: ImportIssue[] = [];
    const report: ImportItemReport = {
      kind: "assignment",
      index,
      key: `assignment-${index}`,
      label: `assignment #${index + 1}`,
      action: "ERROR",
      errors,
      warnings,
      diff: [],
    };

    if (!isObj(entry)) {
      pushError(errors, source, "Each assignment must be a JSON object");
      items.push(report);
      return;
    }
    const obj = entry as RawObj;
    const facultyIdRaw = asStr(pick(obj, "faculty_id", "facultyId"));
    const facultyEmail = asStr(pick(obj, "faculty_email", "facultyEmail", "email"))?.toLowerCase();
    const classIdRaw = asStr(pick(obj, "class_id", "classId"));
    const classObj = pick(obj, "class");
    const departmentId =
      asStr(pick(obj, "department_id", "departmentId")) ??
      (isObj(classObj) ? asStr(pick(classObj, "department_id", "departmentId", "department")) : undefined);
    const yearRaw = pick(obj, "year") ?? (isObj(classObj) ? pick(classObj, "year") : undefined);
    const sectionRaw = pick(obj, "section") ?? (isObj(classObj) ? pick(classObj, "section") : undefined);
    const year = asNum(yearRaw);
    const section = asStr(sectionRaw);
    const subjectCode = asUpper(pick(obj, "subject_code", "subjectCode", "subject"));
    const roleRaw = asStr(pick(obj, "role"))?.toLowerCase() ?? "subject_faculty";
    const isActiveRaw = asBool(pick(obj, "is_active", "isActive"));

    let faculty: { id: string; email: string | null; name: string | null } | undefined;
    if (facultyIdRaw) faculty = ctx.facultyById.get(facultyIdRaw);
    else if (facultyEmail) faculty = ctx.facultyByEmail.get(facultyEmail);

    if (!facultyIdRaw && !facultyEmail) {
      pushError(errors, `${source}.faculty`, "faculty_id or faculty_email is required");
    } else if (!faculty) {
      pushError(
        errors,
        `${source}.faculty`,
        `Faculty not found for ${facultyIdRaw ? `id "${facultyIdRaw}"` : `email "${facultyEmail}"`}`,
      );
    }

    let cls: { id: string; department_id: string; year: number; section: string; name: string | null } | undefined;
    if (classIdRaw) {
      cls = ctx.classesById.get(classIdRaw);
      if (!cls) pushError(errors, `${source}.class_id`, `Class not found for id "${classIdRaw}"`);
    } else {
      if (!departmentId) pushError(errors, `${source}.department_id`, "class_id or department_id is required");
      if (year === undefined) pushError(errors, `${source}.year`, "class_id or year is required");
      if (!section) pushError(errors, `${source}.section`, "class_id or section is required");
      if (departmentId && year !== undefined && section) {
        cls = ctx.classByKey.get(classKey(departmentId, Math.trunc(year), section));
        if (!cls) {
          pushError(
            errors,
            `${source}.class`,
            `Class not found for department ${departmentId}, year ${year}, section ${section}`,
          );
        }
      }
    }

    if (!subjectCode) pushError(errors, `${source}.subject_code`, "subject_code is required");
    else if (!ctx.subjects.has(subjectCode) && !ctx.courses.has(subjectCode) && !validCourseCodes.has(subjectCode)) {
      pushWarning(
        warnings,
        `${source}.subject_code`,
        `subject_code "${subjectCode}" is not in the subject catalogue yet`,
      );
    }

    if (!ASSIGN_ROLES.has(roleRaw)) {
      pushError(errors, `${source}.role`, "role must be subject_faculty or assistant");
    }

    report.label = `${faculty?.name ?? facultyEmail ?? facultyIdRaw ?? "faculty"} → ${cls?.name ?? `${departmentId ?? "?"}-${year ?? "?"}-${section ?? "?"}`} · ${subjectCode ?? "subject"}`;
    if (faculty && cls && subjectCode) {
      report.key = `assignment:${assignmentKey(faculty.id, cls.id, subjectCode)}`;
    }

    let action: ImportAction = "CREATE";
    let diff: ImportDiffEntry[] = [];
    if (faculty && cls && subjectCode) {
      const k = assignmentKey(faculty.id, cls.id, subjectCode);
      if (batchAssignmentKeys.has(k)) {
        pushError(errors, `${source}`, "Duplicate assignment (same faculty, class, subject) within this import");
      }
      batchAssignmentKeys.add(k);

      const existing = ctx.existingAssignments.get(k);
      if (existing) {
        if (existing.is_active && existing.role === roleRaw) {
          action = "SKIP";
          pushWarning(warnings, `${source}`, "Already assigned and active — will be skipped");
        } else {
          action = "UPDATE";
          diff = diffFields(
            { role: existing.role, is_active: existing.is_active },
            { role: roleRaw, is_active: isActiveRaw !== undefined ? isActiveRaw : true },
            ["role", "is_active"],
          );
        }
      }
    }

    if (errors.length > 0) {
      report.action = "ERROR";
      summary.assignments.error++;
    } else {
      const normalized: NormalizedAssignment = {
        faculty_id: faculty!.id,
        class_id: cls!.id,
        subject_code: subjectCode!,
        role: roleRaw,
        is_active: isActiveRaw !== undefined ? isActiveRaw : true,
      };
      report.normalized = normalized as unknown as Record<string, unknown>;
      report.action = action;
      report.diff = diff;
      if (action === "CREATE") summary.assignments.create++;
      else if (action === "UPDATE") summary.assignments.update++;
      else summary.assignments.skip++;
    }
    items.push(report);
  });

  const flatErrors: AcademicImportReport["errors"] = [];
  let warningCount = 0;
  for (const item of items) {
    for (const e of item.errors) flatErrors.push({ ...e, kind: item.kind, key: item.key });
    warningCount += item.warnings.length;
  }
  summary.total = items.length;
  summary.errors = flatErrors.length;
  summary.warnings = warningCount;

  return {
    ok: flatErrors.length === 0,
    summary,
    items,
    errors: flatErrors,
  };
}

// ── commit ───────────────────────────────────────────────────────────────────

export interface CommitResult {
  committed: boolean;
  reason?: string;
  report: AcademicImportReport;
  written?: {
    regulations: number;
    courses: number;
    assignments: number;
    policyRules: number;
    bindings: number;
  };
}

export async function commitAcademicConfig(
  raw: unknown,
  mode: ImportMode,
  auth: AuthContext,
  opts: { skipInvalid?: boolean } = {},
): Promise<CommitResult> {
  const report = await validateAcademicConfig(raw, mode);

  if (!report.ok && !opts.skipInvalid) {
    return { committed: false, reason: "VALIDATION_FAILED", report };
  }

  const regulations = report.items.filter(
    (i) => i.kind === "regulation" && i.errors.length === 0 && i.normalized,
  );
  const courses = report.items.filter(
    (i) => i.kind === "course" && i.errors.length === 0 && i.normalized,
  );
  const assignments = report.items.filter(
    (i) => i.kind === "assignment" && i.errors.length === 0 && i.action !== "SKIP" && i.normalized,
  );

  if (regulations.length === 0 && courses.length === 0 && assignments.length === 0) {
    return {
      committed: false,
      reason: "NOTHING_TO_COMMIT",
      report,
      written: { regulations: 0, courses: 0, assignments: 0, policyRules: 0, bindings: 0 },
    };
  }

  let policyRulesWritten = 0;
  let bindingsWritten = 0;

  await withTransaction(
    async (client) => {
      // 1. Regulations first so courses' regulation_code FK resolves.
      for (const item of regulations) {
        const r = item.normalized as unknown as NormalizedRegulation;
        await client.query(
          `INSERT INTO public.academic_regulations
             (code, program_code, effective_from, effective_to_year, is_active,
              status, version, description, name, min_credits, max_credits,
              attendance_gate_pct, condonation_floor_pct, target_batches_label,
              cloned_from_code, rules_payload, created_at, updated_at)
           VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb, NOW(), NOW())
           ON CONFLICT (code) DO UPDATE SET
             program_code = EXCLUDED.program_code,
             effective_from = EXCLUDED.effective_from,
             effective_to_year = EXCLUDED.effective_to_year,
             is_active = EXCLUDED.is_active,
             status = EXCLUDED.status,
             version = EXCLUDED.version,
             description = EXCLUDED.description,
             name = EXCLUDED.name,
             min_credits = EXCLUDED.min_credits,
             max_credits = EXCLUDED.max_credits,
             attendance_gate_pct = EXCLUDED.attendance_gate_pct,
             condonation_floor_pct = EXCLUDED.condonation_floor_pct,
             target_batches_label = EXCLUDED.target_batches_label,
             cloned_from_code = EXCLUDED.cloned_from_code,
             rules_payload = EXCLUDED.rules_payload,
             updated_at = NOW()`,
          [
            r.code,
            r.program_code,
            r.effective_from,
            r.effective_to_year,
            r.is_active,
            r.status,
            r.version,
            r.description,
            r.name,
            r.min_credits,
            r.max_credits,
            r.attendance_gate_pct,
            r.condonation_floor_pct,
            r.target_batches_label,
            r.cloned_from_code,
            JSON.stringify(r.rules_payload ?? {}),
          ],
        );

        for (const rule of r.policy_rules) {
          await client.query(
            `INSERT INTO public.academic_policy_rules
               (regulation_code, policy_category, sub_category, rule_expression, rule_metadata, created_at, updated_at)
             VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, NOW(), NOW())
             ON CONFLICT (regulation_code, policy_category, sub_category) DO UPDATE SET
               rule_expression = EXCLUDED.rule_expression,
               rule_metadata = EXCLUDED.rule_metadata,
               updated_at = NOW()`,
            [
              r.code,
              rule.policy_category,
              rule.sub_category,
              JSON.stringify(rule.rule_expression),
              JSON.stringify(rule.rule_metadata ?? {}),
            ],
          );
          policyRulesWritten++;
        }

        for (const b of r.bindings) {
          await client.query(
            `INSERT INTO public.branch_regulation_bindings
               (branch_code, regulation_code, scope_mode, assignment_mode,
                target_admission_years, assigned_sections, allocation_window_status,
                created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5::int[], $6::text[], $7, NOW(), NOW())
             ON CONFLICT (branch_code, regulation_code, scope_mode) DO UPDATE SET
               assignment_mode = EXCLUDED.assignment_mode,
               target_admission_years = EXCLUDED.target_admission_years,
               assigned_sections = EXCLUDED.assigned_sections,
               allocation_window_status = EXCLUDED.allocation_window_status,
               is_active = TRUE,
               updated_at = NOW()`,
            [
              b.branch_code,
              r.code,
              b.scope_mode,
              b.assignment_mode,
              b.target_admission_years,
              b.assigned_sections,
              b.allocation_window_status,
            ],
          );
          bindingsWritten++;
        }
      }

      // 2. Courses.
      for (const item of courses) {
        const c = item.normalized as unknown as NormalizedCourse;
        await client.query(
          `INSERT INTO public.academic_courses
             (code, title, branch_code, regulation_code, semester_number, credits, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (code) DO UPDATE SET
             title = EXCLUDED.title,
             branch_code = EXCLUDED.branch_code,
             regulation_code = EXCLUDED.regulation_code,
             semester_number = EXCLUDED.semester_number,
             credits = EXCLUDED.credits,
             is_active = EXCLUDED.is_active`,
          [c.code, c.title, c.branch_code, c.regulation_code, c.semester_number, c.credits, c.is_active],
        );
      }

      // 3. Faculty assignments.
      for (const item of assignments) {
        const a = item.normalized as unknown as NormalizedAssignment;
        await client.query(
          `INSERT INTO public.faculty_assignments
             (id, faculty_id, class_id, subject_code, role, assigned_by, is_active)
           VALUES (gen_random_uuid(), $1::uuid, $2::uuid, $3, $4, $5::uuid, $6)
           ON CONFLICT (faculty_id, class_id, subject_code) DO UPDATE SET
             role = EXCLUDED.role,
             is_active = EXCLUDED.is_active,
             assigned_by = EXCLUDED.assigned_by`,
          [a.faculty_id, a.class_id, a.subject_code, a.role, auth.userId, a.is_active],
        );
      }
    },
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  const written = {
    regulations: regulations.length,
    courses: courses.length,
    assignments: assignments.length,
    policyRules: policyRulesWritten,
    bindings: bindingsWritten,
  };

  await addAudit({
    action: "ACADEMIC_CONFIG_BULK_IMPORT",
    userId: auth.userId,
    role: auth.role as Role,
    details: {
      mode,
      skipInvalid: Boolean(opts.skipInvalid),
      ...written,
      validationErrors: report.summary.errors,
      regulationCodes: regulations.map((i) => i.label),
    },
    userName: auth.email,
  }).catch(() => undefined);

  try {
    const { bumpCatalogCache } = await import("@/app/api/config/catalog/route");
    bumpCatalogCache();
  } catch {
    /* cache flush is best-effort */
  }

  return { committed: true, report, written };
}
