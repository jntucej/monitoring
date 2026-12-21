import type {
  ActiveTemplateOption,
  AllocationRecord,
  AllocationView,
  EntryRecord,
  EntryView,
  GovernanceTierView,
  LintDiagnostic,
  SectionOption,
  SectionRecord,
  SlotDef,
  TemplateRecord,
  TemplateView,
} from "./types";
import { computeWorkloadDiff } from "@/lib/kernel/timetable-governance";

/* ── Generic JSON parsers (DB jsonb may arrive as string or array) ──── */

export function parseJsonArray(raw: unknown): unknown[] {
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

export function parseTextArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((v) => String(v)).filter(Boolean);
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("[")) {
      const parsed = parseJsonArray(trimmed);
      if (parsed.length > 0) return parsed.map((v) => String(v));
    }
    return trimmed
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

/** Working days are DB strings or `{ day | name }` objects. */
export function parseWorkingDays(raw: unknown): string[] {
  const rows = parseJsonArray(raw);
  const days: string[] = [];
  for (const item of rows) {
    if (typeof item === "string" && item.trim()) {
      days.push(item.trim());
    } else if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const label = obj.day ?? obj.name ?? obj.dayOfWeek ?? obj.label;
      if (typeof label === "string" && label.trim()) days.push(label.trim());
    }
  }
  return days;
}

function slotPeriod(obj: Record<string, unknown>, index: number): number {
  const raw = obj.period ?? obj.period_no ?? obj.periodNo ?? obj.slot;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : index + 1;
}

function slotLabel(obj: Record<string, unknown>): string {
  if (typeof obj.label === "string" && obj.label.trim()) return obj.label.trim();
  const start = typeof obj.start === "string" ? obj.start : typeof obj.start_time === "string" ? obj.start_time : "";
  const end = typeof obj.end === "string" ? obj.end : typeof obj.end_time === "string" ? obj.end_time : "";
  if (start || end) return [start, end].filter(Boolean).join("–");
  return "";
}

function slotIsBreak(obj: Record<string, unknown>, label: string): boolean {
  if (obj.break === true || obj.is_break === true || obj.isBreak === true) return true;
  if (typeof obj.kind === "string" && /break/i.test(obj.kind)) return true;
  // The DB seed may only encode lunch/break in the slot label text.
  return /\b(lunch|break|recess)\b/i.test(label);
}

/** Slots from the template `slots_json` — supports objects or simple strings. */
export function parseSlots(raw: unknown): SlotDef[] {
  const rows = parseJsonArray(raw);
  const slots: SlotDef[] = [];
  rows.forEach((item, index) => {
    if (typeof item === "string") {
      const period = index + 1;
      slots.push({ period, label: item, isBreak: /\b(lunch|break|recess)\b/i.test(item) });
      return;
    }
    if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const label = slotLabel(obj);
      slots.push({
        period: slotPeriod(obj, index),
        label,
        isBreak: slotIsBreak(obj, label),
      });
    }
  });
  return slots.sort((a, b) => a.period - b.period);
}

/* ── Record normalizers ─────────────────────────────────────────────── */

export function normalizeTemplate(raw: TemplateRecord | null | undefined): TemplateView | null {
  if (!raw?.id) return null;
  return {
    id: String(raw.id),
    code: String(raw.templateCode ?? raw.template_code ?? ""),
    regulationCode: String(raw.regulationCode ?? raw.regulation_code ?? ""),
    academicYear: String(raw.academicYear ?? raw.academic_year ?? ""),
    status: String(raw.status ?? "DRAFT"),
    workingDays: parseWorkingDays(raw.workingDays ?? raw.working_days),
    slots: parseSlots(raw.slots ?? raw.slots_json),
    effectiveWindow: parseTextArray(raw.effectiveWindow ?? raw.effective_window),
    policyVersionId: (raw.policyVersionId ?? raw.policy_version_id ?? null) as string | null,
    departmentId: (raw.department_id ?? null) as string | null,
  };
}

export function normalizeAllocation(raw: AllocationRecord): AllocationView {
  const faculty = raw.facultyIds ?? raw.faculty_ids;
  return {
    id: String(raw.id),
    sectionId: String(raw.sectionId ?? raw.section_id ?? ""),
    sNo: Number(raw.sNo ?? raw.s_no ?? 0),
    courseCode: String(raw.courseCode ?? raw.course_code ?? ""),
    shortForm: String(raw.shortForm ?? raw.short_form ?? ""),
    subjectName: String(raw.subjectName ?? raw.subject_name ?? ""),
    category: String(raw.category ?? "THEORY"),
    workloadLabel: String(raw.workloadLabel ?? raw.workload_label ?? ""),
    targetPeriods: Number(raw.targetPeriods ?? raw.target_periods ?? 0),
    defaultSpan: Number(raw.defaultSpan ?? raw.default_span ?? 1),
    defaultRoomCode: String(raw.defaultRoomCode ?? raw.default_room_code ?? ""),
    facultyIds: Array.isArray(faculty) ? faculty.map(String) : [],
  };
}

export function normalizeEntry(raw: EntryRecord): EntryView {
  return {
    id: String(raw.id),
    templateId: String(raw.templateId ?? raw.template_id ?? ""),
    sectionId: String(raw.sectionId ?? raw.section_id ?? ""),
    dayOfWeek: String(raw.dayOfWeek ?? raw.day_of_week ?? ""),
    startPeriod: Number(raw.startPeriod ?? raw.start_period ?? 0),
    spanPeriods: Number(raw.spanPeriods ?? raw.span_periods ?? 1),
    allocationId: String(raw.allocationId ?? raw.allocation_id ?? ""),
    roomCode: String(raw.roomCode ?? raw.room_code ?? ""),
    status: String(raw.status ?? "DRAFT"),
  };
}

export function normalizeSections(rows: SectionRecord[] | undefined): SectionOption[] {
  return (rows ?? [])
    .filter((r) => r?.id)
    .map((r) => ({
      id: String(r.id),
      code: String(r.sectionCode ?? r.section_code ?? r.id),
      departmentId: String(r.departmentId ?? r.department_id ?? ""),
    }));
}

export function normalizeGovernanceTiers(rawTiers: unknown): GovernanceTierView[] {
  if (!Array.isArray(rawTiers)) return [];
  const out: GovernanceTierView[] = [];
  for (const row of rawTiers) {
    if (!row || typeof row !== "object") continue;
    const obj = row as Record<string, unknown>;
    const scope = typeof obj.scope === "string" ? obj.scope.trim() : "";
    if (!scope) continue;
    out.push({
      scope,
      stewardRoles: parseTextArray(obj.stewardRoles ?? obj.steward_roles),
      ownerRoles: parseTextArray(obj.ownerRoles ?? obj.owner_roles),
      custodianRoles: parseTextArray(obj.custodianRoles ?? obj.custodian_roles),
    });
  }
  return out;
}

/* ── Derived lookups ────────────────────────────────────────────────── */

export function buildAllocationMap(allocations: AllocationView[]): Map<string, AllocationView> {
  return new Map(allocations.map((a) => [a.id, a]));
}

export function buildSectionMap(sections: SectionOption[]): Map<string, SectionOption> {
  return new Map(sections.map((s) => [s.id, s]));
}

/**
 * Workload reconciliation reuses the governance kernel (`computeWorkloadDiff`),
 * so the KPI cards, per-faculty load strip and forwarded change-request bundle
 * all compute the exact same numbers from one engine.
 */
export function buildWorkload(allocations: AllocationView[], entries: EntryView[]) {
  return computeWorkloadDiff(
    allocations.map((a) => ({
      id: a.id,
      sectionId: a.sectionId,
      courseCode: a.courseCode,
      subjectName: a.subjectName,
      targetPeriods: a.targetPeriods,
      facultyIds: a.facultyIds,
    })),
    entries.map((e) => ({ allocationId: e.allocationId, spanPeriods: e.spanPeriods })),
  );
}

export function countByStatus(entries: EntryView[]) {
  let published = 0;
  let draft = 0;
  let other = 0;
  for (const e of entries) {
    if (e.status === "PUBLISHED") published += 1;
    else if (e.status === "DRAFT") draft += 1;
    else other += 1;
  }
  return { published, draft, other };
}

export function lintCounts(lint: LintDiagnostic[]) {
  let errors = 0;
  let warnings = 0;
  for (const d of lint) {
    if (d.severity === "error") errors += 1;
    else warnings += 1;
  }
  return { errors, warnings };
}

/**
 * How many contiguous periods (including the start period) can an entry span
 * from `startPeriod` without touching a break or leaving the configured slots?
 */
export function maxSpanFrom(slots: SlotDef[], startPeriod: number): number {
  const ordered = [...slots].sort((a, b) => a.period - b.period);
  const startIndex = ordered.findIndex((s) => s.period === startPeriod);
  if (startIndex < 0 || ordered[startIndex].isBreak) return 0;
  let span = 0;
  for (let i = startIndex; i < ordered.length; i++) {
    if (ordered[i].isBreak) break;
    span += 1;
  }
  return Math.max(span, 1);
}

export function nonBreakSlots(slots: SlotDef[]): SlotDef[] {
  return slots.filter((s) => !s.isBreak);
}

export function isLabCategory(category: string): boolean {
  return /lab|practical/i.test(category);
}

export function isTheoryCategory(category: string): boolean {
  return /theory|lecture/i.test(category);
}

/** Union of working days available across catalog active templates (DB-driven). */
export function workingDayOptions(
  activeTemplates: ActiveTemplateOption[],
  currentTemplate: TemplateView | null,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (d: string) => {
    if (d && !seen.has(d)) {
      seen.add(d);
      out.push(d);
    }
  };
  for (const t of activeTemplates) for (const d of parseWorkingDays(t.workingDays)) push(d);
  if (currentTemplate) for (const d of currentTemplate.workingDays) push(d);
  return out;
}

/* ── Visual helpers (presentation only) ─────────────────────────────── */

const SUBJECT_ACCENTS = [
  {
    bar: "bg-sky-500",
    chip: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30",
  },
  {
    bar: "bg-emerald-500",
    chip: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
  {
    bar: "bg-violet-500",
    chip: "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/30",
  },
  {
    bar: "bg-amber-500",
    chip: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  {
    bar: "bg-rose-500",
    chip: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30",
  },
  {
    bar: "bg-cyan-500",
    chip: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
  },
];

export function subjectAccent(key: string) {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return SUBJECT_ACCENTS[hash % SUBJECT_ACCENTS.length];
}

export function statusPillClass(status: string): string {
  switch (status) {
    case "PUBLISHED":
      return "bg-action-success/15 text-action-success";
    case "DRAFT":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300";
    case "DRY_RUN_VERIFIED":
      return "bg-action-info/15 text-action-info";
    case "ARCHIVED":
      return "bg-bg-elevated text-text-muted";
    default:
      return "bg-bg-elevated text-text-muted";
  }
}

export function categoryChipClass(category: string): string {
  if (isLabCategory(category)) return "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/30";
  if (isTheoryCategory(category)) return "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30";
  return "bg-bg-elevated text-text-secondary border-border";
}

export function formatDue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
