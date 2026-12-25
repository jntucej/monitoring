// Shared in-memory store for live attendance sessions.
//
// Used by BOTH the faculty session route and the student live-attendance route
// so a session opened by faculty is immediately visible to students, and a
// student's confirmation is immediately visible to faculty. In-memory is fine
// for the current dev/demo scope; it does not persist across server restarts.
//
// IMPORTANT: The fictional roster that used to live here has been removed.
// Live sessions must be seeded with the real class roster fetched from
// class_enrollments via /api/faculty/attendance/*. createSession throws when
// no students are supplied so callers cannot silently fall back to demo data.

export type AttendanceStatus =
  | "present_online"
  | "present_offline"
  | "present_counted"
  | "present_verified"
  | "absent"
  | "unconfirmed";

export interface AttendanceRosterEntry {
  studentId: string;
  name: string;
  roll: string;
  status: AttendanceStatus;
  note?: string;
}

export interface AttendanceConfirm {
  studentId: string;
  name: string;
  roll: string;
  confirmedAt: string;
}

export interface AttendanceOffline {
  studentId: string;
  name: string;
  roll: string;
  reason: string;
  addedBy: string;
  addedAt: string;
}

export interface AttendanceSession {
  id: string;
  classId: string;
  classLabel: string;
  subjectCode: string;
  hall: string;
  periodNo: number;
  periodLabel: string;
  facultyId: string;
  openedAt: string;
  status: "open" | "closed";
  physicalCount: number;
  onlinePool: AttendanceConfirm[];
  offlineAdded: AttendanceOffline[];
  roster: AttendanceRosterEntry[];
  /** Students who have already seen the final result of this session. */
  seenBy: string[];
  photo?: string;
  closedAt?: string;
  finalCount?: number;
  notes?: string;
}

export function rosterFor(): AttendanceRosterEntry[] {
  // No fabricated roster. Caller must supply real enrolled students.
  return [];
}

export function createSession(input: {
  classId?: string;
  classLabel?: string;
  subjectCode?: string;
  hall?: string;
  periodNo?: number;
  facultyId?: string;
  students?: { studentId: string; name?: string; roll?: string }[];
}): AttendanceSession {
  const periodNo = Number(input.periodNo ?? 1);
  if (!Array.isArray(input.students) || input.students.length === 0) {
    throw new Error("EMPTY_ROSTER: createSession requires real enrolled students");
  }
  const roster: AttendanceRosterEntry[] = input.students.map((s) => ({
    studentId: s.studentId,
    name: s.name || `Student ${s.studentId}`,
    roll: s.roll || "",
    status: "unconfirmed" as AttendanceStatus,
  }));
  const id = `sess-${Date.now()}`;
  const session: AttendanceSession = {
    id,
    classId: String(input.classId ?? ""),
    classLabel: String(input.classLabel ?? "Class"),
    subjectCode: String(input.subjectCode ?? ""),
    hall: String(input.hall ?? ""),
    periodNo,
    periodLabel: `Period ${periodNo}`,
    facultyId: String(input.facultyId ?? "u-faculty"),
    openedAt: new Date().toISOString(),
    status: "open",
    physicalCount: 0,
    onlinePool: [],
    offlineAdded: [],
    roster,
    seenBy: [],
  };
  store.set(id, session);
  return session;
}

const store = new Map<string, AttendanceSession>();

export function getSession(id: string): AttendanceSession | undefined {
  return store.get(id);
}

export function listSessions(): AttendanceSession[] {
  return [...store.values()];
}

export function confirmStudent(
  sessionId: string,
  student: { studentId: string; name?: string; roll?: string }
): { onlinePool: AttendanceConfirm[]; total: number } | null {
  const s = store.get(sessionId);
  if (!s || s.status !== "open") return null;
  const already = s.onlinePool.some((c) => c.studentId === student.studentId);
  if (!already) {
    s.onlinePool.push({
      studentId: student.studentId,
      name: String(student.name ?? `Student ${student.studentId}`),
      roll: String(student.roll ?? ""),
      confirmedAt: new Date().toISOString(),
    });
  }
  const entry = s.roster.find((r) => r.studentId === student.studentId);
  if (entry) entry.status = "present_online";
  return { onlinePool: s.onlinePool, total: s.onlinePool.length };
}

export function addOfflineStudent(
  sessionId: string,
  input: {
    studentId: string;
    name?: string;
    roll?: string;
    reason?: string;
    addedBy?: string;
  }
): { offlineAdded: AttendanceOffline[]; total: number } | null {
  const s = store.get(sessionId);
  if (!s || s.status !== "open") return null;
  if (!s.offlineAdded.some((o) => o.studentId === input.studentId)) {
    s.offlineAdded.push({
      studentId: input.studentId,
      name: String(input.name ?? "Offline student"),
      roll: String(input.roll ?? ""),
      reason: String(input.reason ?? "Unable to join online"),
      addedBy: String(input.addedBy ?? "faculty"),
      addedAt: new Date().toISOString(),
    });
  }
  const entry = s.roster.find((r) => r.studentId === input.studentId);
  if (entry) entry.status = "present_offline";
  return { offlineAdded: s.offlineAdded, total: s.onlinePool.length + s.offlineAdded.length };
}

export function setPhysicalCount(
  sessionId: string,
  count: number
): { physicalCount: number } | null {
  const s = store.get(sessionId);
  if (!s || s.status !== "open") return null;
  s.physicalCount = Math.max(0, Number(count) || 0);
  return { physicalCount: s.physicalCount };
}

export function removeOfflineStudent(
  sessionId: string,
  studentId: string
): { offlineAdded: AttendanceOffline[]; roster: AttendanceRosterEntry[] } | null {
  const s = store.get(sessionId);
  if (!s || s.status !== "open") return null;
  s.offlineAdded = s.offlineAdded.filter((o) => o.studentId !== studentId);
  const entry = s.roster.find((r) => r.studentId === studentId);
  if (entry) {
    entry.status = s.onlinePool.some((c) => c.studentId === studentId)
      ? "present_online"
      : "unconfirmed";
  }
  return { offlineAdded: s.offlineAdded, roster: s.roster };
}

export function markRemaining(
  sessionId: string,
  status: "present_counted" | "absent"
): { roster: AttendanceRosterEntry[]; updated: number } | null {
  const s = store.get(sessionId);
  if (!s || s.status !== "open") return null;
  let updated = 0;
  for (const entry of s.roster) {
    if (entry.status === "unconfirmed") {
      entry.status = status;
      updated += 1;
    }
  }
  return { roster: s.roster, updated };
}

export function markStudent(
  sessionId: string,
  studentId: string,
  status: AttendanceStatus,
  note?: string
): { roster: AttendanceRosterEntry[] } | null {
  const s = store.get(sessionId);
  if (!s) return null;
  const entry = s.roster.find((r) => r.studentId === studentId);
  if (entry) {
    entry.status = status;
    if (note) entry.note = note;
  }
  return { roster: s.roster };
}

export function setPhoto(sessionId: string, photo: string): { hasPhoto: boolean } | null {
  const s = store.get(sessionId);
  if (!s) return null;
  s.photo = photo || undefined;
  return { hasPhoto: !!s.photo };
}

export function closeSession(
  sessionId: string,
  notes?: string,
): { session: AttendanceSession; unconfirmed: number } {
  const s = store.get(sessionId);
  if (!s) throw new Error("SESSION_NOT_FOUND");
  s.status = "closed";
  s.closedAt = new Date().toISOString();
  s.roster.forEach((r) => {
    if (r.status === "unconfirmed") r.status = "absent";
  });
  s.finalCount = s.roster.filter((r) => r.status.startsWith("present_")).length;
  if (notes) s.notes = notes;
  const summary = rosterSummary(s);
  return { session: s, unconfirmed: summary.unconfirmed };
}

export function acknowledgeResult(sessionId: string, studentId: string): boolean {
  const s = store.get(sessionId);
  if (!s) return false;
  if (!s.seenBy.includes(studentId)) s.seenBy.push(studentId);
  return true;
}

export function statusLabel(status: string): string {
  switch (status) {
    case "present_online":
      return "Present (confirmed online)";
    case "present_offline":
      return "Present (added by faculty/CR)";
    case "present_counted":
      return "Present (counted in room)";
    case "present_verified":
      return "Present (verified by faculty)";
    case "absent":
      return "Absent";
    default:
      return "Unconfirmed";
  }
}

export function verifyRoster(
  sessionId: string,
): { roster: AttendanceRosterEntry[]; verified: number; absent: number } | null {
  const s = store.get(sessionId);
  if (!s || s.status !== "open") return null;
  let verified = 0;
  let absent = 0;
  for (const entry of s.roster) {
    if (entry.status === "unconfirmed") {
      entry.status = "absent";
      entry.note = "Not confirmed when the session was finalized";
      absent += 1;
    } else if (entry.status.startsWith("present_")) {
      entry.status = "present_verified";
      verified += 1;
    }
  }
  return { roster: s.roster, verified, absent };
}

export function rosterSummary(
  s: AttendanceSession,
): { present: number; absent: number; unconfirmed: number; total: number } {
  const present = s.roster.filter((r) => r.status.startsWith("present_")).length;
  const absent = s.roster.filter((r) => r.status === "absent").length;
  const unconfirmed = s.roster.filter((r) => r.status === "unconfirmed").length;
  return { present, absent, unconfirmed, total: s.roster.length };
}

export interface StudentLiveOpen {
  id: string;
  classLabel: string;
  subjectCode: string;
  hall: string;
  periodNo: number;
  openedAt: string;
  alreadyConfirmed: boolean;
  confirmedAt: string | null;
  totalConfirmed: number;
}

export interface StudentLiveResult {
  id: string;
  classLabel: string;
  subjectCode: string;
  hall: string;
  periodNo: number;
  openedAt: string;
  closedAt: string | null;
  status: AttendanceStatus;
  present: boolean;
  label: string;
  note: string | null;
  acknowledged: boolean;
}

export function getStudentLiveView(studentId: string): {
  studentId: string;
  open: StudentLiveOpen[];
  recent: StudentLiveResult[];
  pendingCount: number;
  unreadResults: number;
} {
  const belongs = (s: AttendanceSession) =>
    s.roster.some((r) => r.studentId === studentId);

  const open = listSessions()
    .filter((s) => s.status === "open" && belongs(s))
    .sort((a, b) => b.openedAt.localeCompare(a.openedAt))
    .map<StudentLiveOpen>((s) => {
      const conf = s.onlinePool.find((c) => c.studentId === studentId);
      return {
        id: s.id,
        classLabel: s.classLabel,
        subjectCode: s.subjectCode,
        hall: s.hall,
        periodNo: s.periodNo,
        openedAt: s.openedAt,
        alreadyConfirmed: !!conf,
        confirmedAt: conf?.confirmedAt ?? null,
        totalConfirmed: s.onlinePool.length,
      };
    });

  const recent = listSessions()
    .filter((s) => s.status === "closed" && belongs(s))
    .sort((a, b) =>
      (b.closedAt ?? b.openedAt).localeCompare(a.closedAt ?? a.openedAt)
    )
    .slice(0, 25)
    .map<StudentLiveResult>((s) => {
      const entry = s.roster.find((r) => r.studentId === studentId);
      const status = (entry?.status ?? "absent") as AttendanceStatus;
      return {
        id: s.id,
        classLabel: s.classLabel,
        subjectCode: s.subjectCode,
        hall: s.hall,
        periodNo: s.periodNo,
        openedAt: s.openedAt,
        closedAt: s.closedAt ?? null,
        status,
        present: status.startsWith("present_"),
        label: statusLabel(status),
        note: entry?.note ?? null,
        acknowledged: s.seenBy.includes(studentId),
      };
    });

  return {
    studentId,
    open,
    recent,
    pendingCount: open.filter((o) => !o.alreadyConfirmed).length,
    unreadResults: recent.filter((r) => !r.acknowledged).length,
  };
}
