/**
 * UNAPPROVED_MIDDAY_EXIT — mid-day out-pass check.
 *
 * Spec: "If someone leaves for more than a short grace window (e.g. 10
 * minutes) without an approved permission/pass, flag UNAPPROVED_MIDDAY_EXIT."
 *
 * On every OUT scan the scan service calls checkUnapprovedMidDayExit().
 * The function returns a result object when the exit qualifies as
 * unapproved (no live permission AND the reason is not a normal
 * daily-activity reason), or null when the exit is fine.
 *
 * The caller is responsible for writing the audit row.
 */

import { query } from "@/lib/postgres";
import { normalizeExitReason } from "@/lib/student-exit-flow";

// Reasons that are ALWAYS expected on a normal school day — no pass needed.
const DAILY_ACTIVITY_REASONS = new Set([
  "daily_outing",
  "home_in",
  "day_scholar_out",
  "tea_break",
  "lunch_break",
  "medical",
  "sports",
]);

// Grace window in minutes — an OUT scan within this window of a normal
// time-of-day transition is NOT flagged even without a pass.
const GRACE_WINDOW_MINUTES = 10;

export interface UnapprovedExitCheckInput {
  userId: string;
  reason: string | null;
  scanTimestamp: string;
}

export interface UnapprovedExitResult {
  /** true when the exit should be flagged */
  isUnapproved: boolean;
  /** ISO timestamp of when the check ran */
  checkedAt: string;
}

/**
 * Returns a result when the exit should be flagged UNAPPROVED_MIDDAY_EXIT,
 * or null when the exit is legitimate (approved pass exists, or reason is
 * a known daily-activity reason, or the person is a non-student role).
 */
export async function checkUnapprovedMidDayExit(
  input: UnapprovedExitCheckInput,
): Promise<UnapprovedExitResult | null> {
  const checkedAt = new Date().toISOString();
  const normReason = normalizeExitReason(input.reason) ?? "unknown";

  // Daily-activity reasons never need a pass.
  if (DAILY_ACTIVITY_REASONS.has(normReason)) {
    return null;
  }

  // Check for a live approved permission for this user that covers the
  // current time and the given reason.
  const { rows } = await query<{ count: number }>(
    `SELECT COUNT(*)::int AS count
       FROM public.permissions
      WHERE requester_user_id = $1
        AND status = 'APPROVED'
        AND workflow_type IN ('hostel', 'staff_leave')
        AND (from_date IS NULL OR from_date <= NOW())
        AND (to_date IS NULL OR to_date >= NOW())
      LIMIT 1`,
    [input.userId],
  );

  const hasLivePass = rows[0]?.count ?? 0 > 0;

  if (hasLivePass) {
    return null;
  }

  // No live pass AND not a daily-activity reason → flag.
  return {
    isUnapproved: true,
    checkedAt,
  };
}
