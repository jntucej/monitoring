// src/lib/timetable-slots.ts
//
// Pure, dependency-free timetable slot/day parsing helpers shared by the
// published-timetable feed (server) and any UI/test that needs to reason about
// template `slots_json` / `working_days` without touching the DB. No calendar
// or period list is hardcoded here: day names come from Intl, slot windows
// come from the template payload itself.

export interface FeedSlotTime {
  period: number;
  label: string;
  start: string;
  end: string;
  isBreak: boolean;
}

function parseJsonArray(raw: unknown): unknown[] {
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

/** Normalize "9:00" / "09:00:00" / "9.00" → "09:00". Null when unparseable. */
export function normalizeClockTime(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = /^(\d{1,2})[:.](\d{2})(?::\d{2})?$/.exec(raw.trim());
  if (!m) return null;
  const hours = Number(m[1]);
  const minutes = Number(m[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function extractRange(text: string): {
  start: string | null;
  end: string | null;
} {
  const range =
    /(\d{1,2}[:.]\d{2})\s*(?:[-–—−]|\bto\b)\s*(\d{1,2}[:.]\d{2})/i.exec(text);
  if (range) {
    return {
      start: normalizeClockTime(range[1]),
      end: normalizeClockTime(range[2]),
    };
  }
  const single = /(\d{1,2}[:.]\d{2})/.exec(text);
  return { start: single ? normalizeClockTime(single[1]) : null, end: null };
}

function slotPeriod(obj: Record<string, unknown>, index: number): number {
  const raw = obj.period ?? obj.period_no ?? obj.periodNo ?? obj.slot;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : index + 1;
}

function slotLabel(obj: Record<string, unknown>): string {
  if (typeof obj.label === "string" && obj.label.trim())
    return obj.label.trim();
  const start =
    typeof obj.start === "string"
      ? obj.start
      : typeof obj.start_time === "string"
        ? obj.start_time
        : "";
  const end =
    typeof obj.end === "string"
      ? obj.end
      : typeof obj.end_time === "string"
        ? obj.end_time
        : "";
  if (start || end) return [start, end].filter(Boolean).join("–");
  if (typeof obj.time === "string") return obj.time.trim();
  return "";
}

function slotIsBreak(obj: Record<string, unknown>, label: string): boolean {
  if (obj.break === true || obj.is_break === true || obj.isBreak === true)
    return true;
  if (typeof obj.kind === "string" && /break/i.test(obj.kind)) return true;
  return /\b(lunch|break|recess)\b/i.test(label);
}

/**
 * Parse a template `slots_json` payload into sorted slot windows. Supports
 * objects `{period, label, start?, end?, break?}` and plain label strings.
 * Missing start/end are derived from the slot label or adjacent slots.
 */
export function parseSlotTimes(raw: unknown): FeedSlotTime[] {
  const rows = parseJsonArray(raw);
  const slots: FeedSlotTime[] = [];

  rows.forEach((item, index) => {
    if (typeof item === "string") {
      const label = item.trim();
      const { start, end } = extractRange(label);
      slots.push({
        period: index + 1,
        label,
        start: start ?? "",
        end: end ?? "",
        isBreak: /\b(lunch|break|recess)\b/i.test(label),
      });
      return;
    }
    if (!item || typeof item !== "object") return;
    const obj = item as Record<string, unknown>;
    const label = slotLabel(obj);
    const fromLabel = extractRange(label);
    const explicitStart = normalizeClockTime(
      obj.start ?? obj.start_time ?? obj.startTime ?? obj.from,
    );
    const explicitEnd = normalizeClockTime(
      obj.end ?? obj.end_time ?? obj.endTime ?? obj.to,
    );
    slots.push({
      period: slotPeriod(obj, index),
      label,
      start: explicitStart ?? fromLabel.start ?? "",
      end: explicitEnd ?? fromLabel.end ?? "",
      isBreak: slotIsBreak(obj, label),
    });
  });

  slots.sort((a, b) => a.period - b.period);

  // Derive missing boundaries from neighbours (e.g. a "LUNCH BREAK" slot with
  // no explicit times sits between the slots around it).
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (!slot.start && i > 0 && slots[i - 1].end) slot.start = slots[i - 1].end;
    if (!slot.end && i < slots.length - 1 && slots[i + 1].start)
      slot.end = slots[i + 1].start;
  }
  return slots;
}

/** Collapse parsed slots into a period → {start,end} lookup. */
export function slotTimesMap(
  rawSlots: unknown,
): Record<number, { start: string; end: string }> {
  const map: Record<number, { start: string; end: string }> = {};
  for (const slot of parseSlotTimes(rawSlots)) {
    map[slot.period] = { start: slot.start, end: slot.end };
  }
  return map;
}

/** Working-day names from template `working_days` (strings or `{day|name}`). */
export function parseWorkingDayNames(raw: unknown): string[] {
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

export function normalizeDayKey(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/\.+$/, "");
}

/** Add N days to a YYYY-MM-DD calendar date (UTC arithmetic, no drift). */
export function addDaysIST(dateIST: string, days: number): string {
  const d = new Date(`${dateIST}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** ISO weekday number, 1=Mon..7=Sun, for a YYYY-MM-DD date. */
export function istWeekdayNumber(dateIST: string): number {
  const gdc = new Date(`${dateIST}T00:00:00Z`).getUTCDay();
  return ((gdc + 6) % 7) + 1;
}

/** Full week-day name ("Monday") for a YYYY-MM-DD date, locale-derived. */
export function dayNameForDate(dateIST: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      timeZone: "UTC",
    }).format(new Date(`${dateIST}T00:00:00Z`));
  } catch {
    return "";
  }
}

/** Short week-day label ("Mon") for a YYYY-MM-DD date, locale-derived. */
export function shortDayLabel(dateIST: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      timeZone: "UTC",
    }).format(new Date(`${dateIST}T00:00:00Z`));
  } catch {
    return "";
  }
}

// 2024-01-01 was a Monday — reference anchor for weekday-number → name.
const WEEKDAY_ANCHOR_MONDAY = "2024-01-01";

/** Full weekday name for ISO weekday number 1=Mon..7=Sun. */
export function dayNameForWeekdayNumber(dow: number): string {
  const n = Number.isFinite(dow) ? Math.round(dow) : 1;
  const clamped = Math.min(7, Math.max(1, n));
  return dayNameForDate(addDaysIST(WEEKDAY_ANCHOR_MONDAY, clamped - 1));
}

/** ISO weekday number (1..7) for a day name ("Monday" / "Mon"); 0 if unknown. */
export function weekdayNumberForDayName(name: string): number {
  const key = normalizeDayKey(name);
  if (!key) return 0;
  for (let dow = 1; dow <= 7; dow++) {
    const canonical = normalizeDayKey(dayNameForWeekdayNumber(dow));
    if (canonical === key) return dow;
    if (key.length >= 3 && canonical.startsWith(key)) return dow;
    if (canonical.length >= 3 && key.startsWith(canonical)) return dow;
  }
  return 0;
}

/** Monday date of the week containing the anchor date. */
export function mondayOfWeek(dateIST: string): string {
  return addDaysIST(dateIST, -(istWeekdayNumber(dateIST) - 1));
}

/** Seven dates (Mon..Sun) of the week containing the anchor date. */
export function weekDatesMondayFirst(dateIST: string): string[] {
  const monday = mondayOfWeek(dateIST);
  return Array.from({ length: 7 }, (_, i) => addDaysIST(monday, i));
}

/** "HH:MM" → minutes from midnight; null when invalid. */
export function clockMinutes(time: string | null | undefined): number | null {
  const normalized = normalizeClockTime(time);
  if (!normalized) return null;
  const [h, m] = normalized.split(":").map(Number);
  return h * 60 + m;
}
