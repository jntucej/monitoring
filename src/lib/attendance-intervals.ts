// src/lib/attendance-intervals.ts
//
// Phase C — Interval-based attendance over movement events.
//
// Attendance/presence is a DERIVED result computed over movement intervals
// (paired IN→OUT sequences). Every IN/OUT movement is preserved independently
// — NEVER first-IN/last-OUT shortcuts, never collapsing paired events into a
// single row.
//
// Paired logic:
//   - An IN without a following OUT = "open interval" (still present, no
//     end time yet; counts as present for the day until an OUT arrives).
//   - An OUT without a preceding IN = orphaned OUT; counted as an exit but
//     not paired with an entry (still preserved as its own movement row).
//   - A sequence IN, IN (two INs without an OUT between) = both preserved;
//     attendance counts the most recent IN as the effective entry (the first
//     IN is not silently dropped — it remains in movement_logs).
//
// Types mirror NormalizedMovementEvent directions ("IN" | "OUT").
//
// All functions are pure where possible (operate on in-memory movement rows)
// so they are unit-testable without a live DB. A DB-backed helper
// `fetchDailyAttendance` loads raw rows from movement_logs for a date range.

import { z } from "zod";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";

export type Direction = "IN" | "OUT";
export type DayStatus = "PRESENT" | "ABSENT" | "PARTIAL";
export type AttendanceStatus = "PRESENT" | "ABSENT" | "ON_LEAVE" | "HOLIDAY";

// ── Raw movement row as stored in movement_logs ──────────────────────────────

export interface MovementRow {
  id: string;
  user_id: string;
  direction: Direction;
  reason: string | null;
  timestamp: string | Date;   // ISO string or Date
  location_name: string | null;
  operator_name: string | null;
}

// ── Daily interval result per person ──────────────────────────────────────────

export interface DayInterval {
  date: string;                 // YYYY-MM-DD (local tz)
  user_id: string;
  status: DayStatus;            // PRESENT / ABSENT / PARTIAL
  intervals: Interval[];        // chronological paired/unpaired intervals
  first_in_at: string | null;   // first IN timestamp (kept for reference only)
  last_out_at: string | null;   // last OUT timestamp (kept for reference only)
  present_minutes: number;      // total minutes within paired intervals
  open_interval: boolean;       // true if last movement is an unmatched IN
  movement_count: number;       // total movements that day (preserved count)
}

export interface Interval {
  id: string;                   // id of the IN movement that opens this interval
  in_at: string;                // IN timestamp
  out_at: string | null;        // OUT timestamp (null if still open)
  duration_minutes: number;     // 0 when open
  reason: string | null;        // reason from the IN movement
  location_name: string | null;
  paired: boolean;              // true if an OUT was found for this IN
}

// ── Validation ────────────────────────────────────────────────────────────────

const MovementRowSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  direction: z.enum(["IN", "OUT"]),
  timestamp: z.coerce.date(),
  location_name: z.string().nullable(),
  operator_name: z.string().nullable(),
});

function normalize(rows: MovementRow[]): { id: string; user_id: string; direction: Direction; ts: Date; reason: string | null; location_name: string | null }[] {
  return rows.map((r) => ({
    id: r.id,
    user_id: r.user_id,
    direction: r.direction,
    ts: r.timestamp instanceof Date ? r.timestamp : new Date(r.timestamp),
    reason: r.reason ?? null,
    location_name: r.location_name ?? null,
  }));
}

// ── Core pure calculation: intervals for one person, one day ─────────────────

/**
 * Compute daily attendance intervals for a single person on a single local
 * date. Movements are sorted by timestamp; IN opens an interval, the next OUT
 * closes it. Unmatched INs stay open; orphaned OUTs are recorded but not
 * paired (they still count toward movement_count).
 *
 * NOTE: first-IN/last-OUT is NOT used for status. Status derives from whether
 * any interval was opened (presence) — matching the spec's interval rule.
 */
export function computeDayIntervals(
  userId: string,
  localDate: string, // YYYY-MM-DD
  rows: MovementRow[],
): DayInterval {
  const dayStart = new Date(`${localDate}T00:00:00`);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000 - 1);

  // Filter to this user's movements within the local day, sorted asc.
  const dayRows = rows
    .filter((r) => r.user_id === userId)
    .filter((r) => {
      const t = r.timestamp instanceof Date ? r.timestamp : new Date(r.timestamp);
      return t >= dayStart && t <= dayEnd;
    })
    .sort((a, b) => {
      const ta = a.timestamp instanceof Date ? a.timestamp : new Date(a.timestamp);
      const tb = b.timestamp instanceof Date ? b.timestamp : new Date(b.timestamp);
      return ta.getTime() - tb.getTime() || (a.id < b.id ? -1 : 1);
    });

  const intervals: Interval[] = [];
  let openIn: { id: string; ts: Date; reason: string | null; location_name: string | null } | null = null;
  let presentMinutes = 0;
  let firstInAt: string | null = null;
  let lastOutAt: string | null = null;

  for (const r of dayRows) {
    const ts = r.timestamp instanceof Date ? r.timestamp : new Date(r.timestamp);
    if (r.direction === "IN") {
      if (openIn) {
        // Consecutive IN without intervening OUT: close the prior interval as
        // unpaired (still preserved) and open a new one. First IN is NOT
        // dropped — it remains as its own interval record.
        intervals.push({
          id: openIn.id,
          in_at: openIn.ts.toISOString(),
          out_at: null,
          duration_minutes: 0,
          reason: openIn.reason,
          location_name: openIn.location_name,
          paired: false,
        });
      }
      openIn = { id: r.id, ts, reason: r.reason, location_name: r.location_name };
      if (!firstInAt) firstInAt = ts.toISOString();
    } else {
      // OUT
      lastOutAt = ts.toISOString();
      if (openIn) {
        const duration = Math.max(0, Math.round((ts.getTime() - openIn.ts.getTime()) / 60000));
        presentMinutes += duration;
        intervals.push({
          id: openIn.id,
          in_at: openIn.ts.toISOString(),
          out_at: ts.toISOString(),
          duration_minutes: duration,
          reason: openIn.reason,
          location_name: openIn.location_name,
          paired: true,
        });
        openIn = null;
      } else {
        // Orphaned OUT: no preceding IN. Preserve as its own marker (no
        // interval to close) — movement_count still reflects it.
        intervals.push({
          id: r.id,
          in_at: null,
          out_at: ts.toISOString(),
          duration_minutes: 0,
          reason: r.reason,
          location_name: r.location_name,
          paired: false,
        });
      }
    }
  }

  // If the day ends with an open IN, close it as unpaired (still present).
  const openInterval = openIn !== null;
  if (openIn) {
    intervals.push({
      id: openIn.id,
      in_at: openIn.ts.toISOString(),
      out_at: null,
      duration_minutes: 0,
      reason: openIn.reason,
      location_name: openIn.location_name,
      paired: false,
    });
  }

  const status: DayStatus =
    dayRows.length === 0
      ? "ABSENT"
      : openInterval || intervals.some((i) => i.paired)
        ? "PRESENT"
        : "PARTIAL";

  return {
    date: localDate,
    user_id: userId,
    status,
    intervals,
    first_in_at: firstInAt,
    last_out_at: lastOutAt,
    present_minutes: presentMinutes,
    open_interval: openInterval,
    movement_count: dayRows.length,
  };
}

// ── Aggregate: one person across a date range ─────────────────────────────────

export interface PersonAttendance {
  user_id: string;
  name: string | null;
  employee_id: string | null;
  department: string | null;
  designation: string | null;
  days: DayInterval[];
  presentDays: number;
  absentDays: number;
  partialDays: number;
  totalMinutes: number;
  avgDailyMinutes: number;
  overallStatus: AttendanceStatus;
}

export function computePersonAttendance(
  userId: string,
  name: string | null,
  employee_id: string | null,
  department: string | null,
  designation: string | null,
  dates: string[],
  rows: MovementRow[],
): PersonAttendance {
  const days = dates.map((d) => computeDayIntervals(userId, d, rows));
  const presentDays = days.filter((d) => d.status === "PRESENT").length;
  const absentDays = days.filter((d) => d.status === "ABSENT").length;
  const partialDays = days.filter((d) => d.status === "PARTIAL").length;
  const totalMinutes = days.reduce((s, d) => s + d.present_minutes, 0);
  const avgDailyMinutes = days.length > 0 ? Math.round(totalMinutes / days.length) : 0;

  return {
    user_id: userId,
    name,
    employee_id,
    department,
    designation,
    days,
    presentDays,
    absentDays,
    partialDays,
    totalMinutes,
    avgDailyMinutes,
    overallStatus: presentDays > 0 ? "PRESENT" : "ABSENT",
  };
}

// ── DB-backed helper: fetch raw movement rows for a user/date range ───────────

const MovementRowDbSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  direction: z.enum(["IN", "OUT"]),
  timestamp: z.string(),
  location_name: z.string().nullable(),
  operator_name: z.string().nullable(),
  reason: z.string().nullable(),
});

export async function fetchMovementRowsForRange(
  userIds: string[],
  fromDate: string, // YYYY-MM-DD
  toDate: string,   // YYYY-MM-DD (inclusive)
): Promise<MovementRow[]> {
  if (userIds.length === 0) return [];

  const { rows } = await query<MovementRow>(
    `SELECT id, user_id, direction, timestamp, location_name, operator_name, reason
       FROM movement_logs
      WHERE user_id = ANY($1::uuid[])
        AND timestamp >= $2::timestamptz
        AND timestamp <= ($3::date + interval '1 day')::timestamptz
      ORDER BY user_id, timestamp ASC, id ASC`,
    [userIds, `${fromDate}T00:00:00.000Z`, toDate]
  );

  // Validate + coerce.
  const out: MovementRow[] = [];
  for (const r of rows) {
    const parsed = MovementRowDbSchema.safeParse(r);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

// ── Audit ─────────────────────────────────────────────────────────────────────

export async function auditAttendanceRead(
  actorId: string,
  userId: string,
  fromDate: string,
  toDate: string,
): Promise<void> {
  await addAudit({
    action: "ATTENDANCE_READ",
    userId: actorId,
    details: { target_user_id: userId, from_date: fromDate, to_date: toDate },
    requestId: undefined,
  });
}

export type { MovementRow, DayInterval, Interval, PersonAttendance };
