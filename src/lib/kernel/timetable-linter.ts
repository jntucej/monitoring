/**
 * lib/kernel/timetable-linter.ts — Zero-hardcoding timetable kernel linter.
 *
 * Every rule is driven by the live template (days + `slots_json` from the DB)
 * plus the caller's allocations/entries. Nothing — day names, period ranges,
 * lunchbreak boundaries, span limits — is hardcoded in this module or in any
 * React component/API route. It is the single source of truth for:
 *   * break-boundary + span integrity (a span must not cross a break slot,
 *     and must not exceed the last configured period)
 *   * cross-section faculty clash (same faculty, same day+period, two sections)
 *   * room/lab clash (same room, same day+period)
 *   * workload quota reconciliation (scheduled vs target periods, span-aware)
 *
 * Severity: errors block publish (409); warnings do not.
 */

import type { TimetableTemplate } from "@/server/services/autonomous/timetable-studio";

export interface Slot {
  period: number;
  label?: string;
  break?: boolean;
}

export interface Allocation {
  id: string;
  sectionId: string;
  facultyIds: string[];
  targetPeriods: number;
  defaultSpan: number;
  defaultRoomCode?: string;
  category?: string;
}

export interface Entry {
  id: string;
  sectionId: string;
  dayOfWeek: string;
  startPeriod: number;
  spanPeriods: number;
  allocationId: string;
  roomCode?: string;
  status?: string;
}

export interface LintDiagnostic {
  code: string;
  severity: "error" | "warning";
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

export interface LintResult {
  valid: boolean;
  diagnostics: LintDiagnostic[];
}

/** Build a set of configured period numbers from slots_json. */
function configuredPeriods(slots: Slot[]): Set<number> {
  return new Set(
    slots
      .map((s) => s.period)
      .filter((p): p is number => typeof p === "number"),
  );
}

/** The set of period numbers flagged as breaks (e.g. lunch). */
function breakPeriods(slots: Slot[]): Set<number> {
  return new Set(slots.filter((s) => s.break === true).map((s) => s.period));
}

/** Max configured period (used for span bounds). */
function maxPeriod(slots: Slot[]): number {
  let m = 0;
  for (const s of slots) {
    if (typeof s.period === "number" && s.period > m) m = s.period;
  }
  return m;
}

/** Returns true if [start, start+span) contains any break period. */
function spanCrossesBreak(
  start: number,
  span: number,
  breaks: Set<number>,
): boolean {
  for (let p = start; p < start + span; p++) {
    if (breaks.has(p)) return true;
  }
  return false;
}

export function lintTimetable({
  template,
  allocations,
  entries,
}: {
  template: TimetableTemplate | null;
  allocations: Allocation[];
  entries: Entry[];
}): LintResult {
  const diagnostics: LintDiagnostic[] = [];

  if (!template) {
    diagnostics.push({
      code: "missing_template",
      severity: "error",
      message: "No timetable template found for tenant",
    });
    return { valid: false, diagnostics };
  }

  const workingDays = Array.isArray(template.workingDays)
    ? template.workingDays.map((d) => String(d))
    : [];
  const slots: Slot[] = Array.isArray(template.slots)
    ? (template.slots as Slot[])
    : [];
  const periods = configuredPeriods(slots);
  const breaks = breakPeriods(slots);
  const maxP = maxPeriod(slots);

  const allocById = new Map<string, Allocation>();
  for (const a of allocations) allocById.set(a.id, a);

  // ── Per-entry structural checks (break/span integrity) ──────────────
  for (const entry of entries) {
    const dayOk =
      workingDays.length === 0 || workingDays.includes(entry.dayOfWeek);
    if (!dayOk) {
      diagnostics.push({
        code: "not_working_day",
        severity: "error",
        message: `Day "${entry.dayOfWeek}" is not a configured working day`,
        entryId: entry.id,
        dayOfWeek: entry.dayOfWeek,
      });
    }

    const startOk = periods.has(entry.startPeriod);
    if (!startOk) {
      diagnostics.push({
        code: "invalid_start_period",
        severity: "error",
        message: `Start period P${entry.startPeriod} is not a configured slot`,
        entryId: entry.id,
        period: entry.startPeriod,
      });
    }

    if (entry.spanPeriods < 1) {
      diagnostics.push({
        code: "invalid_span",
        severity: "error",
        message: `Span must be >= 1 (got ${entry.spanPeriods})`,
        entryId: entry.id,
      });
    } else if (entry.startPeriod + entry.spanPeriods - 1 > maxP) {
      diagnostics.push({
        code: "span_exceeds_max",
        severity: "error",
        message: `Span P${entry.startPeriod}..P${entry.startPeriod + entry.spanPeriods - 1} exceeds the last configured period P${maxP}`,
        entryId: entry.id,
        period: entry.startPeriod,
      });
    } else if (spanCrossesBreak(entry.startPeriod, entry.spanPeriods, breaks)) {
      diagnostics.push({
        code: "span_crosses_break",
        severity: "error",
        message: `Span P${entry.startPeriod}..P${entry.startPeriod + entry.spanPeriods - 1} crosses a break (lunch) slot`,
        entryId: entry.id,
        period: entry.startPeriod,
      });
    }

    if (!allocById.has(entry.allocationId)) {
      diagnostics.push({
        code: "missing_allocation",
        severity: "error",
        message: `Allocation ${entry.allocationId} referenced by entry ${entry.id} not found`,
        entryId: entry.id,
        allocationId: entry.allocationId,
      });
    }
  }

  // ── Cross-section clashes (faculty + room) ──────────────────────────
  // Key: day + period slot index. An entry occupies every period in its span.
  const facultyOccupancy = new Map<
    string,
    { entryId: string; sectionId: string }[]
  >();
  const roomOccupancy = new Map<
    string,
    { entryId: string; sectionId: string }[]
  >();

  for (const entry of entries) {
    const alloc = allocById.get(entry.allocationId);
    if (!alloc) continue;

    for (const facultyId of alloc.facultyIds) {
      for (
        let p = entry.startPeriod;
        p < entry.startPeriod + entry.spanPeriods;
        p++
      ) {
        const key = `${entry.dayOfWeek}|P${p}`;
        const bucket = facultyOccupancy.get(key) ?? [];
        bucket.push({ entryId: entry.id, sectionId: entry.sectionId });
        facultyOccupancy.set(key, bucket);
      }
    }

    if (entry.roomCode) {
      for (
        let p = entry.startPeriod;
        p < entry.startPeriod + entry.spanPeriods;
        p++
      ) {
        const key = `${entry.dayOfWeek}|P${p}|${entry.roomCode}`;
        const bucket = roomOccupancy.get(key) ?? [];
        bucket.push({ entryId: entry.id, sectionId: entry.sectionId });
        roomOccupancy.set(key, bucket);
      }
    }
  }

  // Faculty clash: same faculty, same day+period, but DIFFERENT sections.
  for (const [key, occ] of facultyOccupancy) {
    const bySection = new Map<string, string[]>();
    for (const o of occ) {
      const list = bySection.get(o.sectionId) ?? [];
      list.push(o.entryId);
      bySection.set(o.sectionId, list);
    }
    if (bySection.size > 1) {
      // Every involved entry gets a diagnostic.
      for (const o of occ) {
        diagnostics.push({
          code: "faculty_clash",
          severity: "error",
          message: `Faculty double-booked ${key.replace("|", " ")} across sections`,
          entryId: o.entryId,
          sectionId: o.sectionId,
          dayOfWeek: entryDayOfWeek(key),
          period: Number(key.split("P")[1]),
        });
      }
    }
  }

  // Room clash: same room, same day+period, different sections.
  for (const [key, occ] of roomOccupancy) {
    const bySection = new Map<string, string[]>();
    for (const o of occ) {
      const list = bySection.get(o.sectionId) ?? [];
      list.push(o.entryId);
      bySection.set(o.sectionId, list);
    }
    if (bySection.size > 1) {
      for (const o of occ) {
        const [, periodPart, roomCode] = key.split("|");
        diagnostics.push({
          code: "room_clash",
          severity: "error",
          message: `Room ${roomCode} double-booked ${key.replace("|", " ")} across sections`,
          entryId: o.entryId,
          sectionId: o.sectionId,
          dayOfWeek: entryDayOfWeek(key),
          period: Number(periodPart!.replace("P", "")),
          roomCode,
        });
      }
    }
  }

  // ── Workload reconciliation (span-aware) ────────────────────────────
  const scheduledByAlloc = new Map<string, number>();
  for (const entry of entries) {
    const alloc = allocById.get(entry.allocationId);
    if (!alloc) continue;
    const prev = scheduledByAlloc.get(alloc.id) ?? 0;
    scheduledByAlloc.set(alloc.id, prev + entry.spanPeriods);
  }

  for (const alloc of allocations) {
    const scheduled = scheduledByAlloc.get(alloc.id) ?? 0;
    const target = alloc.targetPeriods ?? 0;
    if (scheduled < target) {
      diagnostics.push({
        code: "workload_deficit",
        severity: "warning",
        message: `Allocation ${alloc.id} has ${scheduled} scheduled period(s) against ${target} target`,
        allocationId: alloc.id,
        sectionId: alloc.sectionId,
        scheduled,
        target,
      });
    } else if (scheduled > target) {
      diagnostics.push({
        code: "workload_surplus",
        severity: "warning",
        message: `Allocation ${alloc.id} has ${scheduled} scheduled period(s) against ${target} target`,
        allocationId: alloc.id,
        sectionId: alloc.sectionId,
        scheduled,
        target,
      });
    }
  }

  const errors = diagnostics.filter((d) => d.severity === "error");
  return { valid: errors.length === 0, diagnostics };
}

/** Extract day-of-week from an occupancy key "Monday|P3". */
function entryDayOfWeek(key: string): string {
  return key.split("|")[0];
}
