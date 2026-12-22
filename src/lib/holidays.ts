// src/lib/holidays.ts
// ─────────────────────────────────────────────────────────────────────────────
// Single source of truth for holidays. A holiday is a row in
// public.schedule_exceptions with override_mode = 'holiday'.
//
//   target_type = 'campus' (target_id 'all') — whole campus
//               = 'gate'   (target_id gate id) — one gate
//               = 'class'  (target_id class id) — one class
//
// Every consumer (timetables, attendance calendars, gate status) calls these
// helpers so a holiday declared once in /admin/holidays takes effect
// everywhere. Pure reads; no writes here.
// ─────────────────────────────────────────────────────────────────────────────
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

export interface Holiday {
  id: string;
  target_type: string; // campus | gate | class
  target_id: string;
  exception_date: string; // YYYY-MM-DD
  reason: string;
}

/**
 * All holidays whose date falls in [from, to] (inclusive, YYYY-MM-DD).
 * Optional `scope` filters by target_type (campus|gate|class).
 */
export async function getHolidays(
  from: string,
  to: string,
  scope?: string,
): Promise<Holiday[]> {
  const params: unknown[] = [from, to];
  let scopeClause = "";
  if (scope && ["campus", "gate", "class"].includes(scope)) {
    params.push(scope);
    scopeClause = `AND target_type = $${params.length}`;
  }
  const { rows } = await query<Holiday>(
    `SELECT id, target_type, target_id,
            to_char(exception_date, 'YYYY-MM-DD') AS exception_date, reason
       FROM public.schedule_exceptions
      WHERE override_mode = 'holiday'
        AND exception_date >= $1::date
        AND exception_date <= $2::date
        ${scopeClause}
      ORDER BY exception_date ASC`,
    params,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Holiday[] }; });
  return rows ?? [];
}

/**
 * Holidays that affect a specific class on a date: campus-wide holidays plus
 * class-scoped holidays for that class. Gate holidays do NOT cancel classes.
 */
export function holidaysAffectingClass(
  all: Holiday[],
  classId: string,
  date?: string,
): Holiday[] {
  return all.filter(
    (h) =>
      (h.target_type === "campus" || (h.target_type === "class" && h.target_id === classId)) &&
      (!date || h.exception_date === date),
  );
}

/** True if the given date is a holiday for the scope (campus or specific id). */
export function isHoliday(
  all: Holiday[],
  date: string,
  scope: "campus" | "gate" | "class",
  targetId?: string,
): boolean {
  return all.some(
    (h) =>
      h.exception_date === date &&
      (h.target_type === "campus" ||
        (h.target_type === scope && (!targetId || h.target_id === targetId))),
  );
}

/** Compact map date -> reason for a class (campus + class scope), for calendars. */
export function holidayDateMap(all: Holiday[], classId: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const h of all) {
    if (h.target_type === "campus" || (h.target_type === "class" && h.target_id === classId)) {
      map.set(h.exception_date, h.reason);
    }
  }
  return map;
}