import { describe, it, expect } from "vitest";
import {
  createSession,
  closeSession,
  markRemaining,
  markStudent,
  rosterFor,
  verifyRoster,
  rosterSummary,
} from "@/lib/attendance/session-store";

const students = [
  { studentId: "11111111-1111-1111-1111-111111111111", name: "Aarav Mehta", roll: "1" },
  { studentId: "22222222-2222-2222-2222-222222222222", name: "Diya Nair", roll: "2" },
];

function makeSession() {
  return createSession({
    classId: "33333333-3333-3333-3333-333333333333",
    classLabel: "CSE 2024-A",
    subjectCode: "CSE101",
    hall: "L1",
    periodNo: 2,
    facultyId: "44444444-4444-4444-4444-444444444444",
    students,
  });
}

describe("session-store no-fabrication guard", () => {
  it("createSession throws when no students are supplied", () => {
    expect(() =>
      createSession({ classId: "c", classLabel: "X", students: [] }),
    ).toThrow(/EMPTY_ROSTER/);
  });

  it("createSession throws when students is not an array", () => {
    expect(() =>
      createSession({ classId: "c", classLabel: "X", students: undefined }),
    ).toThrow(/EMPTY_ROSTER/);
  });

  it("rosterFor() never returns a fabricated default roster", () => {
    expect(rosterFor()).toHaveLength(0);
  });

  it("createSession with empty roster string ids is allowed but ids are caller-supplied", () => {
    // Caller MUST supply real ids; empty ids still pass (defensive: server
    // routes validate enrollment server-side before calling createSession).
    const s = createSession({
      classId: "c",
      students: [{ studentId: "", name: "No Id" }],
    });
    expect(s.roster[0].studentId).toBe("");
  });
});

describe("session-store lifecycle", () => {
  it("mark remaining absent after verify and close produces explicit counts", () => {
    const s = makeSession();
    // One present, one unconfirmed.
    markStudent(s.id, students[0].studentId, "present_verified");
    const sum = rosterSummary(s);
    expect(sum.present).toBe(1);
    expect(sum.unconfirmed).toBe(1);

    const v = verifyRoster(s.id)!;
    expect(v.verified).toBe(1);
    expect(v.absent).toBe(1);

    const closed = closeSession(s.id)!;
    expect(closed.unconfirmed).toBe(0);
    expect(closed.session.finalCount).toBe(1);
  });

  it("verifyRoster is idempotent — second call adds nothing", () => {
    const s = makeSession();
    const v1 = verifyRoster(s.id)!;
    expect(v1.verified + v1.absent).toBe(s.roster.length);
    const v2 = verifyRoster(s.id)!;
    expect(v2.verified).toBe(0);
    expect(v2.absent).toBe(0);
  });

  it("markRemaining counts only unconfirmed", () => {
    const s = makeSession();
    markStudent(s.id, students[0].studentId, "present_counted");
    const r = markRemaining(s.id, "absent")!;
    expect(r.updated).toBe(1);
    expect(r.roster.every((e) => e.status !== "unconfirmed")).toBe(true);
  });

  it("close sets finalCount to present roster entries", () => {
    const s = makeSession();
    markStudent(s.id, students[0].studentId, "present_verified");
    markStudent(s.id, students[1].studentId, "present_counted");
    const closed = closeSession(s.id)!;
    expect(closed.session.finalCount).toBe(2);
  });
});
