/**
 * Shared domain + API payload types for the Zero-Hardcoded Timetable Studio.
 *
 * The API returns a mix of camelCase normalized fields and the raw snake_case
 * DB row (`...row`), so every record keeps both optional shapes and the model
 * layer normalizes once. No day names, period numbers or break boundaries are
 * declared here — they all come from the live template.
 */

export interface TemplateRecord {
  id: string;
  template_code?: string;
  templateCode?: string;
  regulation_code?: string;
  regulationCode?: string;
  academic_year?: string;
  academicYear?: string;
  status: string;
  working_days?: unknown;
  workingDays?: unknown;
  slots_json?: unknown;
  slots?: unknown;
  effective_window?: unknown;
  effectiveWindow?: unknown;
  policy_version_id?: string | null;
  policyVersionId?: string | null;
  department_id?: string | null;
  [key: string]: unknown;
}

export interface AllocationRecord {
  id: string;
  section_id?: string;
  sectionId?: string;
  s_no?: number;
  sNo?: number;
  course_code?: string;
  courseCode?: string;
  short_form?: string;
  shortForm?: string;
  subject_name?: string;
  subjectName?: string;
  category?: string;
  workload_label?: string;
  workloadLabel?: string;
  target_periods?: number;
  targetPeriods?: number;
  default_span?: number;
  defaultSpan?: number;
  default_room_code?: string;
  defaultRoomCode?: string;
  faculty_ids?: string[];
  facultyIds?: string[];
  [key: string]: unknown;
}

export interface EntryRecord {
  id: string;
  template_id?: string;
  templateId?: string;
  section_id?: string;
  sectionId?: string;
  day_of_week?: string;
  dayOfWeek?: string;
  start_period?: number;
  startPeriod?: number;
  span_periods?: number;
  spanPeriods?: number;
  allocation_id?: string;
  allocationId?: string;
  room_code?: string;
  roomCode?: string;
  status: string;
  [key: string]: unknown;
}

export interface SectionRecord {
  id: string;
  section_code?: string;
  sectionCode?: string;
  department_id?: string;
  departmentId?: string;
}

export interface LintDiagnostic {
  code: string;
  severity: "error" | "warning" | string;
  message: string;
  entryId?: string;
  allocationId?: string;
  facultyId?: string;
  sectionId?: string;
  dayOfWeek?: string;
  period?: number;
  roomCode?: string;
  scheduled?: number;
  target?: number;
}

export interface TimetableCatalogResponse {
  success: boolean;
  data: {
    template: TemplateRecord | null;
    allocations: AllocationRecord[];
    entries: EntryRecord[];
    sections: SectionRecord[];
    governance: { tiers: unknown[] };
    lintDiagnostics: LintDiagnostic[];
    canManage: boolean;
  };
}

export interface FacultyRosterRow {
  id: string;
  name: string | null;
  email: string | null;
  department_id?: string | null;
  status?: string | null;
}

export interface RoomOption {
  code: string;
  name: string;
  category: string;
  config?: Record<string, unknown>;
}

export interface ActiveTemplateOption {
  code: string;
  regulationCode: string;
  academicYear: string;
  status: string;
  workingDays: unknown[];
  slots: unknown[];
  effectiveWindow: unknown[];
}

export interface GovernanceTierView {
  scope: string;
  stewardRoles: string[];
  ownerRoles: string[];
  custodianRoles: string[];
}

/* ── Normalized view models consumed by the panels ──────────────────── */

export interface SlotDef {
  period: number;
  label: string;
  isBreak: boolean;
}

export interface TemplateView {
  id: string;
  code: string;
  regulationCode: string;
  academicYear: string;
  status: string;
  workingDays: string[];
  slots: SlotDef[];
  effectiveWindow: string[];
  policyVersionId: string | null;
  departmentId: string | null;
}

export interface AllocationView {
  id: string;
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
}

export interface EntryView {
  id: string;
  templateId: string;
  sectionId: string;
  dayOfWeek: string;
  startPeriod: number;
  spanPeriods: number;
  allocationId: string;
  roomCode: string;
  status: string;
}

export interface SectionOption {
  id: string;
  code: string;
  departmentId: string;
}

export interface ChangeRequestContextBundle {
  section_id: string | null;
  template_id: string | null;
  policy_version: string | null;
  conflict_linter_report: { valid: boolean; diagnostics: LintDiagnostic[] };
  workload_diff: {
    rows: Array<{
      allocation_id: string;
      subject_code: string;
      subject_name: string;
      target_periods: number;
      scheduled_periods: number;
      delta: number;
      faculty_ids: string[];
    }>;
    totals: {
      target_periods: number;
      scheduled_periods: number;
      delta: number;
      deficit_allocations: number;
      surplus_allocations: number;
    };
    per_faculty: Array<{ faculty_id: string; scheduled_periods: number; allocations: number }>;
  };
  audit_history: Array<{
    id?: string;
    action_key?: string;
    actor_role?: string;
    created_at?: string;
  }>;
  reason: string;
  scope: string;
  authority: string | null;
  next_authority: string | null;
  escalate_to_roles: string[];
  chain: string[];
  requested_at: string;
}

export interface ChangeRequestResult {
  requestId: string;
  dueAt: string;
  forwardedTo: string[];
  nextAuthority: string | null;
  allowed: boolean;
  contextBundle: ChangeRequestContextBundle;
}
