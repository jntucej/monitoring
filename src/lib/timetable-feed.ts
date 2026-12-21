// src/lib/timetable-feed.ts
//
// Shared published-timetable feed. ONE source of truth for downstream
// consumption of the Zero-Hardcoded Class Timetable & Workload Studio:
//
//   student timetable / next-period confirmations
//   faculty pre-class confirmations / upcoming sessions / roll call
//
// Reads PUBLISHED `institution.timetable_entries` joined with the subject
// allocation (faculty_ids + subject metadata) and template (slots_json), maps
// each section to its public.classes row, expands multi-period spans into
// per-period slots using the template's own slot times, and applies the two
// published-calendar exclusions:
//
//   - schedule_exceptions override_mode='holiday' (campus + class target)
//   - class_flexible approved/auto_approved SKIP_PERIODS / CANCEL_ALL
//
// Callers fall back to the legacy `public.class_periods` clock only when this
// module returns `null` (tables absent or no PUBLISHED rows in scope). Once a
// template is published its rows — including exclusions — are authoritative;
// an empty post-exclusion list never falls back to stale class_periods.

import type { QueryResultRow } from "pg";
import { query } from "@/lib/postgres";
import { TIMETABLE_TENANT_ID } from "@/lib/timetable-roles";
import {
  dayNameForWeekdayNumber,
  parseSlotTimes,
  weekdayNumberForDayName,
} from "@/lib/timetable-slots";
import { resolveStudentSectionIds } from "@/server/services/autonomous/timetable-studio";

/* ── Public types ─────────────────────────────────────────────────────────── */

export interface FeedEntryRow {
  id: string;
  templateId: string;
  sectionId: string;
  sectionCode: string | null;
  departmentId: string | null;
  dayOfWeek: string;
  startPeriod: number;
  spanPeriods: number;
  roomCode: string;
  allocationId: string;
  courseCode: string;
  subjectName: string;
  shortForm: string;
  category: string;
  facultyIds: string[];
  policyVersion: string;
  status: string;
  classId: string | null;
  className: string | null;
  classSection: string | null;
  classYear: number | null;
  slotsJson: unknown;
  workingDays: unknown;
  templateCode: string | null;
}

export interface FeedSlot {
  entryId: string;
  templateId: string;
  sectionId: string;
  classId: string | null;
  className: string | null;
  section: string | null;
  year: number | null;
  dayOfWeek: string;
  weekdayIso: number;
  periodNo: number;
  startPeriod: number;
  spanPeriods: number;
  spanOffset: number;
  start: string;
  end: string;
  slotLabel: string | null;
  room: string | null;
  allocationId: string;
  subjectCode: string;
  subjectName: string;
  shortForm: string;
  category: string;
  facultyIds: string[];
  facultyId: string | null;
  policyVersion: string;
  status: string;
}

export interface FeedHoliday {
  id?: string;
  targetType: string;
  targetId: string;
  date: string;
  reason: string;
}

export interface FlexibleBlock {
  id?: string;
  classId: string | null;
  date: string;
  type: string | null;
  note: string | null;
  periodNo: number | null;
  approvalState?: string | null;
  reason?: string | null;
}

export interface FeedExclusions {
  holidays: FeedHoliday[];
  flexibleBlocks: FlexibleBlock[];
}

export interface SlotExclusion {
  isHoliday: boolean;
  holidayReason: string | null;
  isSkipped: boolean;
  isCancelled: boolean;
  blockReason: string | null;
}

export interface LoadPublishedParams {
  tenantId?: string;
  sectionIds?: string[] | null;
  facultyId?: string | null;
  /** Optional day-name filter (case/abbreviation tolerant). */
  dayNames?: string[] | null;
}

/* ── Pure parsing + exclusion logic ───────────────────────────────────────── */

function safeArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v));
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function normalizeRow(row: Record<string, unknown>): FeedEntryRow {
  const classId = row.class_id == null ? null : String(row.class_id);
  const classYearRaw = row.class_year;
  const classYear =
    classYearRaw == null || classYearRaw === ""
      ? null
      : Number.isFinite(Number(classYearRaw))
        ? Number(classYearRaw)
        : null;
  return {
    id: String(row.id ?? ""),
    templateId: String(row.template_id ?? ""),
    sectionId: String(row.section_id ?? ""),
    sectionCode: row.section_code == null ? null : String(row.section_code),
    departmentId:
      row.department_id == null
        ? row.section_department_id == null
          ? null
          : String(row.section_department_id)
        : String(row.department_id),
    dayOfWeek: String(row.day_of_week ?? ""),
    startPeriod: Number(row.start_period ?? 1) || 1,
    spanPeriods: Math.max(1, Number(row.span_periods ?? 1) || 1),
    roomCode: String(row.room_code ?? ""),
    allocationId: String(row.allocation_id ?? ""),
    courseCode: String(row.course_code ?? ""),
    subjectName: String(row.subject_name ?? ""),
    shortForm: String(row.short_form ?? ""),
    category: String(row.category ?? ""),
    facultyIds: safeArray(row.faculty_ids),
    policyVersion: String(row.policy_version ?? ""),
    status: String(row.status ?? ""),
    classId,
    className: row.class_name == null ? null : String(row.class_name),
    classSection: row.class_section == null ? null : String(row.class_section),
    classYear,
    slotsJson: row.slots_json ?? [],
    workingDays: row.working_days ?? [],
    templateCode: row.template_code == null ? null : String(row.template_code),
  };
}

/**
 * Expand one published entry into per-period slots using the template's own
 * slot windows. A span of N covers startPeriod..startPeriod+N-1, each slot
 * keeping its own start/end from `slots_json` (never a hardcoded clock).
 */
export function expandFeedEntry(
  row: FeedEntryRow,
  opts?: { facultyId?: string | null },
): FeedSlot[] {
  const slotTimes = new Map<
    number,
    { start: string; end: string; label: string }
  >();
  for (const slot of parseSlotTimes(row.slotsJson)) {
    slotTimes.set(slot.period, {
      start: slot.start,
      end: slot.end,
      label: slot.label,
    });
  }
  const weekdayIso = weekdayNumberForDayName(row.dayOfWeek);
  const canonicalDay =
    weekdayIso > 0 ? dayNameForWeekdayNumber(weekdayIso) : row.dayOfWeek.trim();
  const span = Math.max(1, Math.floor(row.spanPeriods || 1));
  const startPeriod = Math.max(1, Math.floor(row.startPeriod || 1));
  const scoped =
    opts?.facultyId && row.facultyIds.includes(opts.facultyId)
      ? opts.facultyId
      : null;
  const primaryFaculty = scoped ?? row.facultyIds[0] ?? null;
  const classLabel =
    row.className ??
    (row.classYear != null && row.classSection
      ? `${row.classYear}-${row.classSection}`
      : (row.sectionCode ?? null));

  const out: FeedSlot[] = [];
  for (let offset = 0; offset < span; offset++) {
    const periodNo = startPeriod + offset;
    const win = slotTimes.get(periodNo);
    const first = slotTimes.get(startPeriod);
    const last = slotTimes.get(startPeriod + span - 1);
    const start = win?.start || first?.start || "";
    const end = win?.end || last?.end || start;
    out.push({
      entryId: row.id,
      templateId: row.templateId,
      sectionId: row.sectionId,
      classId: row.classId,
      className: classLabel,
      section: row.classSection ?? row.sectionCode,
      year: row.classYear,
      dayOfWeek: canonicalDay,
      weekdayIso,
      periodNo,
      startPeriod,
      spanPeriods: span,
      spanOffset: offset,
      start,
      end,
      slotLabel: slotTimes.get(periodNo)?.label ?? null,
      room: row.roomCode || null,
      allocationId: row.allocationId,
      subjectCode: row.courseCode,
      subjectName: row.subjectName,
      shortForm: row.shortForm,
      category: row.category,
      facultyIds: row.facultyIds,
      facultyId: primaryFaculty,
      policyVersion: row.policyVersion,
      status: row.status,
    });
  }
  return out;
}

/** Flatten published entries into sorted per-period slots. */
export function buildFeedSlots(
  rows: FeedEntryRow[],
  opts?: { facultyId?: string | null; dayNames?: string[] | null },
): FeedSlot[] {
  const dayFilter = opts?.dayNames?.length
    ? new Set(
        opts.dayNames
          .map((d) => weekdayNumberForDayName(d))
          .filter((n) => n > 0),
      )
    : null;
  const slots: FeedSlot[] = [];
  for (const row of rows) {
    for (const slot of expandFeedEntry(row, opts)) {
      if (dayFilter && !dayFilter.has(slot.weekdayIso)) continue;
      slots.push(slot);
    }
  }
  slots.sort((a, b) => {
    if (a.weekdayIso !== b.weekdayIso) return a.weekdayIso - b.weekdayIso;
    if (a.start !== b.start) return a.start < b.start ? -1 : 1;
    if (a.periodNo !== b.periodNo) return a.periodNo - b.periodNo;
    return (a.classId ?? a.sectionId).localeCompare(b.classId ?? b.sectionId);
  });
  return slots;
}

interface ParsedFlexibleBlock {
  hasSkip: boolean;
  hasCancel: boolean;
  cancelAll: boolean;
  skipPeriods: number[] | null;
  periodNo: number | null;
}

function expandPeriodList(raw: string): number[] {
  const periods = new Set<number>();
  const range = /(\d+)\s*(?:-|to|through)\s*(\d+)/i;
  let consumed = false;
  let rest = raw;
  const rm = range.exec(rest);
  if (rm) {
    consumed = true;
    const from = Number(rm[1]);
    const to = Number(rm[2]);
    for (let n = Math.min(from, to); n <= Math.max(from, to); n++)
      periods.add(n);
    rest = rest.replace(rm[0], " ");
  }
  for (const token of rest.match(/\d+/g) ?? []) {
    const n = Number(token);
    if (Number.isFinite(n) && n > 0) periods.add(n);
  }
  if (!consumed && periods.size === 0) return [];
  return Array.from(periods).sort((a, b) => a - b);
}

/** Parse the SKIP_PERIODS / CANCEL_ALL signals from a class_flexible row. */
export function parseFlexibleBlock(block: FlexibleBlock): ParsedFlexibleBlock {
  const text = [block.type, block.note, block.reason]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join(" ");
  const hasSkip = /SKIP/i.test(text);
  const hasCancel = /CANCEL/i.test(text);
  const cancelAll = /CANCEL[_\s-]*ALL/i.test(text);
  const periodNoRaw = Number(block.periodNo);
  const periodNo =
    Number.isFinite(periodNoRaw) && periodNoRaw > 0
      ? Math.round(periodNoRaw)
      : null;

  let skipPeriods: number[] | null = null;
  const token = /SKIP(?:[_\s-]*PERIODS?)?/i.exec(text);
  if (token) {
    const tail = text.slice(
      token.index + token[0].length,
      token.index + token[0].length + 60,
    );
    // Only consume a period list adjacent to the token (allow separators like
    // `:`, `=`, `(`, `[`, whitespace) — stop at non-list characters.
    const m = /^[\s:=([\-]*([0-9]+(?:\s*(?:,|[-]|to\s+)\s*[0-9]+)*)/i.exec(
      tail,
    );
    if (m) {
      const parsed = expandPeriodList(m[1]);
      if (parsed.length > 0) skipPeriods = parsed;
    }
  }
  return { hasSkip, hasCancel, cancelAll, skipPeriods, periodNo };
}

/**
 * Whether one class_flexible block blocks a given period of a class.
 * CANCEL_ALL blocks the whole day. SKIP_PERIODS blocks the listed periods (or
 * `period_no` when the list is not embedded, or the whole day when neither is
 * present). Generic legacy CANCEL rows keep whole-day cancellation semantics.
 */
export function flexibleBlockCoversPeriod(
  block: FlexibleBlock,
  periodNo: number,
): { blocked: boolean; skipped: boolean; cancelled: boolean } {
  const parsed = parseFlexibleBlock(block);
  if (!parsed.hasSkip && !parsed.hasCancel) {
    return { blocked: false, skipped: false, cancelled: false };
  }
  if (parsed.cancelAll) {
    return { blocked: true, skipped: false, cancelled: true };
  }
  if (parsed.hasSkip) {
    if (parsed.skipPeriods && parsed.skipPeriods.length > 0) {
      const hit = parsed.skipPeriods.includes(periodNo);
      return { blocked: hit, skipped: hit, cancelled: false };
    }
    if (parsed.periodNo != null) {
      const hit = parsed.periodNo === periodNo;
      return { blocked: hit, skipped: hit, cancelled: false };
    }
    // SKIP with no period qualifier -> whole day skipped.
    return { blocked: true, skipped: true, cancelled: false };
  }
  // Generic CANCEL: honour period_no when the row targets one period, else
  // whole-day cancellation (legacy class_flexible contract).
  if (parsed.periodNo != null) {
    const hit = parsed.periodNo === periodNo;
    return { blocked: hit, skipped: false, cancelled: hit };
  }
  return { blocked: true, skipped: false, cancelled: true };
}

export function holidayMatchesSlot(
  holidays: FeedHoliday[],
  date: string,
  slot: Pick<FeedSlot, "classId" | "sectionId">,
): FeedHoliday | null {
  for (const h of holidays) {
    if (h.date !== date) continue;
    if (h.targetType === "campus") return h;
    if (h.targetType === "class") {
      if (h.targetId === slot.classId || h.targetId === slot.sectionId)
        return h;
    }
  }
  return null;
}

/** Evaluate holiday + class_flexible exclusions for one slot on one date. */
export function evaluateSlotExclusions(
  slot: FeedSlot,
  date: string,
  exclusions: FeedExclusions,
): SlotExclusion {
  const result: SlotExclusion = {
    isHoliday: false,
    holidayReason: null,
    isSkipped: false,
    isCancelled: false,
    blockReason: null,
  };
  const holiday = holidayMatchesSlot(exclusions.holidays, date, slot);
  if (holiday) {
    result.isHoliday = true;
    result.holidayReason = holiday.reason || "Holiday";
  }
  const ids = new Set(
    [slot.classId, slot.sectionId].filter((v): v is string => Boolean(v)),
  );
  for (const block of exclusions.flexibleBlocks) {
    if (block.date !== date) continue;
    if (block.classId && !ids.has(block.classId)) continue;
    const covered = flexibleBlockCoversPeriod(block, slot.periodNo);
    if (!covered.blocked) continue;
    if (covered.skipped) result.isSkipped = true;
    if (covered.cancelled) result.isCancelled = true;
    if (!result.blockReason) {
      result.blockReason =
        [block.type, block.note].filter(Boolean).join(" — ") ||
        "Class cancelled";
    }
  }
  return result;
}

/* ── DB loaders (safe: missing tables degrade to fallback signals) ────────── */

async function safeQuery<T extends QueryResultRow>(
  sql: string,
  params: unknown[],
): Promise<T[]> {
  try {
    const res = await query<T>(sql, params);
    return res?.rows ?? [];
  } catch {
    return [];
  }
}

/** Resolve user display names (faculty/students) for feed payloads. */
export async function loadUserNames(
  ids: string[],
): Promise<Map<string, string>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  const map = new Map<string, string>();
  if (unique.length === 0) return map;
  const rows = await safeQuery<{ id: string; name: string | null }>(
    `SELECT id::text AS id, name
       FROM public.users
      WHERE id = ANY($1::uuid[])`,
    [unique],
  );
  for (const row of rows) {
    if (row.name) map.set(row.id, row.name);
  }
  return map;
}

/**
 * Load PUBLISHED timetable entries for the tenant, optionally scoped to
 * sections / faculty / days. Returns `null` when the schema is unavailable or
 * when there are no PUBLISHED rows in scope — the route's signal to fall back
 * to legacy `class_periods`. An empty array from a non-null result means
 * entries exist but the day filter matched none.
 */
export async function loadPublishedEntries(
  params: LoadPublishedParams = {},
): Promise<FeedEntryRow[] | null> {
  const tenantId = params.tenantId ?? TIMETABLE_TENANT_ID;
  if (!tenantId) return null;

  const conditions: string[] = ["e.tenant_id = $1", "e.status = 'PUBLISHED'"];
  const values: unknown[] = [tenantId];

  if (params.sectionIds) {
    if (params.sectionIds.length === 0) return null;
    values.push(params.sectionIds);
    conditions.push(`e.section_id = ANY($${values.length}::uuid[])`);
  }
  if (params.facultyId) {
    values.push(params.facultyId);
    conditions.push(`$${values.length}::uuid = ANY(a.faculty_ids)`);
  }

  try {
    const res = await query<Record<string, unknown>>(
      `SELECT e.id::text AS id,
              e.template_id::text AS template_id,
              e.section_id::text AS section_id,
              e.department_id AS department_id,
              e.day_of_week AS day_of_week,
              e.start_period AS start_period,
              e.span_periods AS span_periods,
              e.room_code AS room_code,
              e.allocation_id::text AS allocation_id,
              e.status AS status,
              e.policy_version AS policy_version,
              a.course_code AS course_code,
              a.subject_name AS subject_name,
              a.short_form AS short_form,
              a.category AS category,
              ARRAY(SELECT f::text FROM unnest(a.faculty_ids) AS f) AS faculty_ids,
              t.slots_json AS slots_json,
              t.working_days AS working_days,
              t.template_code AS template_code,
              s.section_code AS section_code,
              s.department_id AS section_department_id,
              s.year_of_study AS year_of_study,
              c.id::text AS class_id,
              c.name AS class_name,
              c.section AS class_section,
              c.year AS class_year
         FROM institution.timetable_entries e
         JOIN institution.subject_allocations a ON a.id = e.allocation_id
         JOIN institution.timetable_templates t ON t.id = e.template_id
         LEFT JOIN institution.sections s ON s.id = e.section_id
         LEFT JOIN LATERAL (
           SELECT c.id, c.name, c.section, c.year
             FROM public.classes c
            WHERE s.id IS NOT NULL
              AND upper(trim(COALESCE(c.section, ''))) = upper(trim(COALESCE(s.section_code, '')))
              AND c.year = s.year_of_study
              AND c.department_id = s.department_id
            ORDER BY c.id
            LIMIT 1
         ) c ON TRUE
        WHERE ${conditions.join(" AND ")}
        ORDER BY e.day_of_week, e.start_period`,
      values,
    );
    const rows = (res?.rows ?? []).map((r) => normalizeRow(r));
    if (rows.length === 0) return null;

    const dayNames = params.dayNames?.filter(Boolean) ?? null;
    if (!dayNames || dayNames.length === 0) return rows;
    const wanted = new Set(
      dayNames.map((d) => weekdayNumberForDayName(d)).filter((n) => n > 0),
    );
    return rows.filter((row) =>
      wanted.has(weekdayNumberForDayName(row.dayOfWeek)),
    );
  } catch {
    return null;
  }
}

/** Load holidays + approved class_flexible exceptions for the given dates. */
export async function loadFeedExclusions(
  dates: string[],
): Promise<FeedExclusions> {
  if (!dates.length) return { holidays: [], flexibleBlocks: [] };

  const holidayRows = await safeQuery<{
    id: string;
    target_type: string;
    target_id: string;
    exception_date: string;
    reason: string;
  }>(
    `SELECT id::text AS id, target_type, target_id,
            to_char(exception_date, 'YYYY-MM-DD') AS exception_date, reason
       FROM public.schedule_exceptions
      WHERE override_mode = 'holiday'
        AND exception_date = ANY($1::date[])`,
    [dates],
  );
  const holidays: FeedHoliday[] = holidayRows.map((h) => ({
    id: h.id,
    targetType: h.target_type,
    targetId: h.target_id == null ? "" : String(h.target_id),
    date: h.exception_date,
    reason: h.reason,
  }));

  const flexibleRows = await safeQuery<{
    id: string;
    class_id: string | null;
    session_date: string | null;
    type: string | null;
    note: string | null;
    period_no: number | null;
  }>(
    `SELECT id::text AS id, class_id::text AS class_id,
            to_char(session_date, 'YYYY-MM-DD') AS session_date,
            type, note, period_no
       FROM public.class_flexible
      WHERE session_date = ANY($1::date[])
        AND approval_state IN ('approved', 'auto_approved')
        AND (
          COALESCE(type, '') ILIKE '%SKIP%'
          OR COALESCE(type, '') ILIKE '%CANCEL%'
          OR COALESCE(note, '') ILIKE '%SKIP%'
          OR COALESCE(note, '') ILIKE '%CANCEL%'
        )`,
    [dates],
  );
  const flexibleBlocks: FlexibleBlock[] = flexibleRows.map((b) => ({
    id: b.id,
    classId: b.class_id,
    date: b.session_date ?? "",
    type: b.type,
    note: b.note,
    periodNo: b.period_no == null ? null : Number(b.period_no),
    approvalState: "approved",
  }));

  return { holidays, flexibleBlocks };
}

/**
 * Convenience loader: returns expanded slots or `null` when no published
 * rows exist in scope (caller falls back to class_periods).
 */
export async function loadPublishedSlots(
  params: LoadPublishedParams = {},
): Promise<FeedSlot[] | null> {
  const rows = await loadPublishedEntries(params);
  if (!rows) return null;
  return buildFeedSlots(rows, {
    facultyId: params.facultyId ?? null,
    dayNames: params.dayNames ?? null,
  });
}

/**
 * Resolve the institution section ids for a student — combines the enrolled
 * section lookup (`student_details` / memberships) with the student's explicit
 * class assignments mapped onto configured sections.
 */
export async function resolveStudentFeedSections(
  tenantId: string,
  userId: string,
): Promise<string[]> {
  const ids = new Set<string>();
  try {
    for (const id of await resolveStudentSectionIds(tenantId, userId))
      ids.add(id);
  } catch {
    /* handled below via class mapping */
  }
  if (userId) {
    const rows = await safeQuery<{ id: string }>(
      `WITH class_ids AS (
         SELECT class_id AS id FROM public.student_details WHERE user_id = $1::uuid
         UNION
         SELECT class_id AS id FROM public.course_enrollments WHERE student_id = $1::uuid
       )
       SELECT DISTINCT s.id::text AS id
         FROM class_ids ci
         JOIN public.classes c ON c.id = ci.id
         JOIN institution.sections s
           ON s.tenant_id = $2
          AND COALESCE(s.is_active, TRUE) = TRUE
          AND upper(trim(s.section_code)) = upper(trim(COALESCE(c.section, '')))
          AND s.year_of_study = c.year
          AND s.department_id = c.department_id`,
      [userId, tenantId],
    );
    for (const row of rows) if (row.id) ids.add(row.id);
  }
  return Array.from(ids);
}

/**
 * Lookup PUBLISHED entry faculty ids for a class/date/period (used by the
 * confirmation authority check). Returns `null` when published tables are
 * absent or no matching entry exists → caller falls back to class_periods.
 */
export async function findPublishedFacultyForSlot(params: {
  tenantId?: string;
  classId: string;
  dateIST: string;
  periodNo: number;
}): Promise<string[] | null> {
  const tenantId = params.tenantId ?? TIMETABLE_TENANT_ID;
  if (!tenantId) return null;
  const dayName = dayNameForWeekdayNumber(
    ((new Date(`${params.dateIST}T00:00:00Z`).getUTCDay() + 6) % 7) + 1,
  );
  try {
    const res = await query<{ faculty_ids: string[] }>(
      `SELECT ARRAY(SELECT f::text FROM unnest(a.faculty_ids) AS f) AS faculty_ids
         FROM institution.timetable_entries e
         JOIN institution.subject_allocations a ON a.id = e.allocation_id
         JOIN institution.sections s ON s.id = e.section_id
         JOIN public.classes c ON c.id = $2::uuid
        WHERE e.tenant_id = $1
          AND e.status = 'PUBLISHED'
          AND upper(trim(e.day_of_week)) = upper(trim($3))
          AND $4::int BETWEEN e.start_period AND e.start_period + GREATEST(e.span_periods, 1) - 1
          AND upper(trim(COALESCE(c.section, ''))) = upper(trim(COALESCE(s.section_code, '')))
          AND c.year = s.year_of_study
          AND c.department_id = s.department_id
        LIMIT 1`,
      [tenantId, params.classId, dayName, params.periodNo],
    );
    const row = res?.rows?.[0];
    if (!row) return null;
    return safeArray(row.faculty_ids);
  } catch {
    return null;
  }
}
