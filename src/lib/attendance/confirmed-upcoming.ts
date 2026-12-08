// src/lib/attendance/confirmed-upcoming.ts
//
// Strict "Confirmed Upcoming" predicate for the faculty/staff attendance
// surfaces. A session may appear in the *Confirmed Upcoming* strip/banner
// ONLY when it is simultaneously:
//
//   1. scheduled on the active calendar (a real timetable slot exists and it
//      is not blocked by a holiday or a cancelled/skipped period), and
//   2. upcoming in time (its start is still in the future), and
//   3. confirmed by faculty (or the required confirmation gate is satisfied).
//
// Everything else — PENDING, CANCELLED/NO, SKIPPED, HOLIDAY, PAST,
// UNSCHEDULED — is classified separately so it can be routed to its own
// status badge / history view instead of masquerading as an upcoming class.
//
// Pure + dependency-free: the API and the client both import this, and the
// unit tests pin the boundary behaviour.

export interface ConfirmedUpcomingInput {
  isScheduled: boolean;
  startMinutesFromMidnight: number;
  nowMinutesFromMidnight: number;
  confirmedByFaculty: boolean;
  isHoliday: boolean;
  isCancelledOrSkipped: boolean;
}

/**
 * The canonical filter. True only when the session is scheduled, not on a
 * holiday, not cancelled/skipped, confirmed by faculty, and starts strictly
 * in the future. A session starting exactly now is NOT "upcoming".
 */
export function isConfirmedUpcomingClass(item: ConfirmedUpcomingInput): boolean {
  return (
    item.isScheduled &&
    !item.isHoliday &&
    !item.isCancelledOrSkipped &&
    item.confirmedByFaculty &&
    item.startMinutesFromMidnight > item.nowMinutesFromMidnight
  );
}

/** Why a session is or is not part of the confirmed upcoming list. */
export type SessionGate =
  | "CONFIRMED_UPCOMING"
  | "PENDING"
  | "CANCELLED"
  | "SKIPPED"
  | "HOLIDAY"
  | "PAST"
  | "UNSCHEDULED";

export interface UpcomingCandidate extends ConfirmedUpcomingInput {
  sessionId: string;
  /** Optional refinement: the block is a skipped period, not a cancellation. */
  isSkipped?: boolean;
}

export interface ClassifiedSession<T extends UpcomingCandidate = UpcomingCandidate> {
  candidate: T;
  status: SessionGate;
  /** Short, human-readable reason suitable for a badge tooltip. */
  reason: string;
  isConfirmedUpcoming: boolean;
}

/**
 * Classify a single candidate. Precedence matters: a confirmed session on a
 * holiday or a cancelled slot must never surface as upcoming.
 */
export function classifyUpcomingSession<T extends UpcomingCandidate>(
  candidate: T,
): ClassifiedSession<T> {
  const base = { candidate };
  if (candidate.isHoliday) {
    return { ...base, status: "HOLIDAY", reason: "Holiday — no classes scheduled", isConfirmedUpcoming: false };
  }
  if (candidate.isCancelledOrSkipped) {
    // Distinguish a skipped period from a full cancellation when the caller
    // can tell us; both are excluded from the confirmed list either way.
    const skipped = candidate.isSkipped === true;
    return {
      ...base,
      status: skipped ? "SKIPPED" : "CANCELLED",
      reason: skipped ? "Period skipped by a class event" : "Cancelled by faculty or administration",
      isConfirmedUpcoming: false,
    };
  }
  if (!candidate.isScheduled) {
    return { ...base, status: "UNSCHEDULED", reason: "No timetable slot for this period", isConfirmedUpcoming: false };
  }
  if (candidate.startMinutesFromMidnight <= candidate.nowMinutesFromMidnight) {
    return { ...base, status: "PAST", reason: "Already started or completed", isConfirmedUpcoming: false };
  }
  if (!candidate.confirmedByFaculty) {
    return { ...base, status: "PENDING", reason: "Awaiting faculty confirmation", isConfirmedUpcoming: false };
  }
  return {
    ...base,
    status: "CONFIRMED_UPCOMING",
    reason: "Confirmed and scheduled",
    isConfirmedUpcoming: true,
  };
}

export interface SplitResult<T extends UpcomingCandidate> {
  confirmed: Array<ClassifiedSession<T>>;
  excluded: Array<ClassifiedSession<T>>;
  counts: Record<SessionGate, number>;
}

/** Split candidates into the confirmed-upcoming list and the excluded rest. */
export function splitConfirmedUpcoming<T extends UpcomingCandidate>(
  candidates: T[],
): SplitResult<T> {
  const confirmed: Array<ClassifiedSession<T>> = [];
  const excluded: Array<ClassifiedSession<T>> = [];
  const counts: Record<SessionGate, number> = {
    CONFIRMED_UPCOMING: 0,
    PENDING: 0,
    CANCELLED: 0,
    SKIPPED: 0,
    HOLIDAY: 0,
    PAST: 0,
    UNSCHEDULED: 0,
  };

  for (const candidate of candidates) {
    const classified = classifyUpcomingSession(candidate);
    counts[classified.status] += 1;
    if (classified.isConfirmedUpcoming) confirmed.push(classified);
    else excluded.push(classified);
  }

  confirmed.sort(
    (a, b) => a.candidate.startMinutesFromMidnight - b.candidate.startMinutesFromMidnight,
  );

  return { confirmed, excluded, counts };
}

/** Parse "HH:MM" / "HH:MM:SS" into minutes from midnight. Null when invalid. */
export function minutesFromMidnight(time: string | null | undefined): number | null {
  if (!time) return null;
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time.trim());
  if (!m) return null;
  const hours = Number(m[1]);
  const minutes = Number(m[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** Current local time as minutes from midnight. */
export function nowMinutesFromMidnight(now: Date = new Date()): number {
  return now.getHours() * 60 + now.getMinutes();
}
