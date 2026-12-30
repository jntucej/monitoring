// src/lib/attendance/profile-policy.ts
// ─────────────────────────────────────────────────────────────────────────────
// Pure (no DB) attendance calculation policy for the Student 360 profile.
//
// Existing business rules being PRESERVED (documented, not invented):
//
//   * "Present-ish" statuses span the mixed dialect in attendance_records:
//     'present','late','present_online','present_offline','present_counted',
//     'present_verified' (and legacy uppercase). Source: the ATT-01 union in
//     src/server/policy/attendance-verdict.ts — the exam-eligibility path.
//   * 'excused' is a real, writer-validated status (faculty CSV import:
//     VALID_STATUS = present|absent|late|excused) but is NOT present-ish in
//     the eligibility denominator. It is reported separately as its own
//     category so it is neither hidden nor silently counted as present.
//   * 'pending' / 'not_scheduled' are NON-events (attendance-unified.ts:
//     "a future day is pending, never absent"). They are excluded from the
//     denominator entirely: an unmarked/incomplete session is NOT absence and
//     NOT attendance. (Documented policy conflict: /api/students/[id]/
//     attendance previously counted every row, including pending, in the
//     denominator. The eligibility verdict is the authoritative aggregate and
//     this module follows it.)
//   * Percentage = present-ish / conducted, where conducted = every
//     non-pending/non-not_scheduled record. Zero conducted records means NO
//     data: pct is null and dataStatus is 'no_data'. It is never 0% and never
//     a fabricated 100% (spec §8: missing data must not read as perfect or
//     failed attendance).
//   * Date boundaries are computed by the caller in the institution timezone
//     (IST_TIMEZONE, src/config/app-constants.ts); this module only counts.

export const PRESENT_STATUSES = [
  "present",
  "late",
  "present_online",
  "present_offline",
  "present_counted",
  "present_verified",
] as const;

export const NON_EVENT_STATUSES = ["pending", "not_scheduled"] as const;

/** One raw attendance row: the columns the profile aggregate reads. */
export interface AttendanceRawRow {
  status: string | null;
}

export interface AttendanceAggregate {
  /** Present-ish records (see PRESENT_STATUSES). */
  present: number;
  absent: number;
  late: number;
  excused: number;
  /** Conducted sessions = everything except pending/not_scheduled/unknown. */
  total: number;
  /** true when at least one conducted session exists. */
  hasData: boolean;
  /**
   * Percentage to one decimal, or null when there is no conducted session.
   * Null (not 0, not 100) is the honest "no data" answer.
   */
  pct: number | null;
  /** Honest data state for the UI (spec §8 status indicator). */
  dataStatus: "ok" | "no_data" | "unavailable";
}

function isPresentish(status: string | null): boolean {
  const s = (status ?? "").trim().toLowerCase();
  return (PRESENT_STATUSES as readonly string[]).includes(s);
}

function isNonEvent(status: string | null): boolean {
  const s = (status ?? "").trim().toLowerCase();
  return (NON_EVENT_STATUSES as readonly string[]).includes(s);
}

/**
 * Aggregate raw rows into the profile attendance numbers. Pure: no DB, no
 * clock. `rows` may contain any mix of statuses; unknown statuses count
 * toward `total` only when they are clearly events (not pending/not_scheduled
 * and not null) — an unknown non-empty status is treated as an event row so
 * a future dialect is not silently dropped from the denominator, matching the
 * eligibility path's COUNT(*)-over-events behaviour.
 */
export function computeAttendanceAggregate(rows: AttendanceRawRow[]): AttendanceAggregate {
  let present = 0;
  let absent = 0;
  let late = 0;
  let excused = 0;
  let total = 0;

  for (const row of rows) {
    const s = (row.status ?? "").trim().toLowerCase();
    if (s === "" || isNonEvent(s)) continue; // unmarked / not a session: excluded
    total++;
    if (isPresentish(s)) {
      present++;
      if (s === "late" || s === "delayed") late++;
    } else if (s === "absent" || s === "out") {
      absent++;
    } else if (s === "excused") {
      excused++;
    }
  }

  const hasData = total > 0;
  const pct = hasData ? Number(((present / total) * 100).toFixed(1)) : null;
  return { present, absent, late, excused, total, hasData, pct, dataStatus: hasData ? "ok" : "no_data" };
}

/**
 * On-Track indicator for the profile. "On Track" requires an actual
 * calculation against the configured eligibility threshold; with no data the
 * honest answer is null (UI shows "No attendance data", never a green check
 * and never a fabricated percentage).
 */
export function attendanceOnTrack(agg: AttendanceAggregate, eligibleMinPct: number): boolean | null {
  if (!agg.hasData || agg.pct === null) return null;
  return agg.pct >= eligibleMinPct;
}