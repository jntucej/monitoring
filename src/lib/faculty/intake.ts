// src/lib/faculty/intake.ts
// Faculty AI intake: merges faculty-provided attendance statuses and marks
// scores into a prepared change-set, producing a new immutable version.
//
// The merge logic is pure (no DB) so it can be unit-tested in isolation; the
// API routes own database access, row locks, and transaction handling.
//
// Trust boundary: personId/studentId values are validated against the class
// roster (attendance) or the confirmed change-set roster (marks) BEFORE any
// value can reach an execute path that writes authoritative tables.

export const ATTENDANCE_STATUSES = ["present", "absent", "late", "excused"] as const;
export type AttendanceStatusValue = (typeof ATTENDANCE_STATUSES)[number];

export interface IntakeAttendanceEntry {
  personId: string;
  status: AttendanceStatusValue;
}

export interface IntakeMarkEntry {
  studentId: string;
  score: number;
}

export interface IntakeAttendanceSession {
  classId: string;
  sessionDate: string;
  records: IntakeAttendanceEntry[];
}

export interface IntakeMarkSubject {
  classId: string;
  subjectCode: string;
  examType: string;
  academicYear: number;
  term: string | null;
  roster: Array<{ studentId: string; score: number | null }>;
}

export type IntakeResult<T> =
  | { ok: true; changes: T }
  | { ok: false; reason: string };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/** Merge faculty attendance statuses into prepared sessions.
 *
 * @param sessions  Prepared sessions from the change-set (classId, sessionDate,
 *                  roster metadata). Mutated copy only.
 * @param entries   Faculty-provided statuses. Each personId must exist in the
 *                  roster of at least one session; unknown ids are rejected.
 * @param rosterByClassId  classId -> Set of enrolled personIds (from DB).
 */
export function mergeAttendanceStatuses(
  sessions: Array<Record<string, unknown>>,
  entries: IntakeAttendanceEntry[],
  rosterByClassId: Map<string, Set<string>>,
): IntakeResult<Array<Record<string, unknown>>> {
  if (!Array.isArray(sessions) || sessions.length === 0) {
    return { ok: false, reason: "NO_SESSIONS" };
  }
  if (!Array.isArray(entries) || entries.length === 0) {
    return { ok: false, reason: "NO_ENTRIES" };
  }

  // Validate every entry up front; fail closed before touching any session.
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") {
      return { ok: false, reason: "INVALID_ENTRY" };
    }
    if (!isUuid(entry.personId)) {
      return { ok: false, reason: "INVALID_PERSON_ID" };
    }
    if (!ATTENDANCE_STATUSES.includes(entry.status)) {
      return { ok: false, reason: "INVALID_STATUS" };
    }
    const dedupe = `${entry.personId}:${entry.status}`;
    if (seen.has(dedupe)) {
      return { ok: false, reason: "DUPLICATE_ENTRY" };
    }
    seen.add(dedupe);
  }

  const merged: Array<Record<string, unknown>> = [];
  for (const session of sessions) {
    const classId = typeof session.class_id === "string"
      ? session.class_id
      : typeof session.classId === "string" ? session.classId : null;
    const sessionDate = typeof session.session_date === "string"
      ? session.session_date
      : typeof session.sessionDate === "string" ? session.sessionDate : null;
    if (!classId || !sessionDate) {
      return { ok: false, reason: "SESSION_MISSING_IDENTITY" };
    }

    const roster = rosterByClassId.get(classId);
    if (!roster) {
      return { ok: false, reason: `ROSTER_NOT_FOUND:${classId}` };
    }

    // Attach only entries for students enrolled in THIS session's class.
    const records: IntakeAttendanceEntry[] = [];
    for (const entry of entries) {
      if (!roster.has(entry.personId)) continue;
      records.push({ personId: entry.personId, status: entry.status });
    }
    if (records.length === 0) {
      return { ok: false, reason: `NO_MATCHING_STUDENTS:${classId}` };
    }

    merged.push({ ...session, class_id: classId, session_date: sessionDate, records });
  }

  // Every entry must have landed in at least one session, or the faculty
  // provided data for students outside any prepared session.
  const landed = new Set(merged.flatMap((s) =>
    (s.records as IntakeAttendanceEntry[]).map((r) => r.personId),
  ));
  for (const entry of entries) {
    if (!landed.has(entry.personId)) {
      return { ok: false, reason: `STUDENT_NOT_IN_ANY_SESSION:${entry.personId}` };
    }
  }

  return { ok: true, changes: merged };
}

/** Merge faculty marks scores into prepared subjects.
 *
 * @param subjects  Prepared subjects from the change-set (classId,
 *                  subjectCode, examType, academicYear, term, roster).
 * @param scores    Faculty-provided scores. Each studentId must exist in the
 *                  corresponding subject roster; score must be a finite
 *                  number within [0, maxScore].
 * @param maxScoreBySubject  `${classId}:${subjectCode}` -> max score (from DB
 *                  marks.max_marks default 100 when absent).
 */
export function mergeMarkScores(
  subjects: Array<Record<string, unknown>>,
  scores: IntakeMarkEntry[],
  maxScoreBySubject: Map<string, number>,
): IntakeResult<Array<Record<string, unknown>>> {
  if (!Array.isArray(subjects) || subjects.length === 0) {
    return { ok: false, reason: "NO_SUBJECTS" };
  }
  if (!Array.isArray(scores) || scores.length === 0) {
    return { ok: false, reason: "NO_SCORES" };
  }

  // Validate every score up front; fail closed before touching any subject.
  const seen = new Set<string>();
  for (const entry of scores) {
    if (!entry || typeof entry !== "object") {
      return { ok: false, reason: "INVALID_ENTRY" };
    }
    if (!isUuid(entry.studentId)) {
      return { ok: false, reason: "INVALID_STUDENT_ID" };
    }
    if (typeof entry.score !== "number" || !Number.isFinite(entry.score)) {
      return { ok: false, reason: "INVALID_SCORE" };
    }
    const dedupe = `${entry.studentId}:${entry.score}`;
    if (seen.has(dedupe)) {
      return { ok: false, reason: "DUPLICATE_ENTRY" };
    }
    seen.add(dedupe);
  }

  const merged: Array<Record<string, unknown>> = [];
  for (const subject of subjects) {
    const classId = typeof subject.classId === "string" ? subject.classId : null;
    const subjectCode = typeof subject.subjectCode === "string" ? subject.subjectCode : null;
    if (!classId || !subjectCode) {
      return { ok: false, reason: "SUBJECT_MISSING_IDENTITY" };
    }

    const roster = Array.isArray(subject.roster)
      ? (subject.roster as Array<{ studentId?: string }>)
      : [];
    const rosterIds = new Set(
      roster.map((r) => r.studentId).filter((id): id is string => typeof id === "string"),
    );
    if (rosterIds.size === 0) {
      return { ok: false, reason: `EMPTY_ROSTER:${classId}:${subjectCode}` };
    }

    const maxKey = `${classId}:${subjectCode}`;
    const maxScore = maxScoreBySubject.get(maxKey) ?? 100;

    // Bound-check every score for this subject BEFORE mutating the roster, so
    // an out-of-range value is a clean rejection rather than a mid-loop throw.
    for (const scoreEntry of scores) {
      if (!rosterIds.has(scoreEntry.studentId)) continue;
      if (scoreEntry.score < 0 || scoreEntry.score > maxScore) {
        return {
          ok: false,
          reason: `SCORE_OUT_OF_RANGE:${scoreEntry.studentId}:${scoreEntry.score}>${maxScore}`,
        };
      }
    }

    // Attach only scores for students in THIS subject's roster.
    const updatedRoster = roster.map((student) => {
      const sid = student.studentId;
      if (!sid || !rosterIds.has(sid)) return student;
      const scoreEntry = scores.find((s) => s.studentId === sid);
      if (!scoreEntry) return { ...student, score: null };
      return { ...student, score: scoreEntry.score };
    });

    merged.push({ ...subject, roster: updatedRoster });
  }

  // Every score must have landed in at least one subject, or the faculty
  // provided data for students outside any prepared subject.
  const landed = new Set(merged.flatMap((s) =>
    (s.roster as Array<{ studentId?: string; score?: number | null }>)
      .filter((r) => typeof r.score === "number")
      .map((r) => r.studentId),
  ));
  for (const entry of scores) {
    if (!landed.has(entry.studentId)) {
      return { ok: false, reason: `STUDENT_NOT_IN_ANY_SUBJECT:${entry.studentId}` };
    }
  }

  return { ok: true, changes: merged };
}
