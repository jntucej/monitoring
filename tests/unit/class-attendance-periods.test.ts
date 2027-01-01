/**
 * tests/unit/class-attendance-periods.test.ts
 *
 * Covers the per-period class-rep attendance register:
 *   - markPeriod: rep authorization + confirmation policy
 *   - confirmPending: faculty/HOD confirmation of pending rows
 *   - buildReport: principal/staff rollup + pending counts
 *   - parseCsv: bulk upload parsing
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({ query: (...a: unknown[]) => mockQuery(...a) }));

const CLASS_ID = "11111111-1111-1111-1111-111111111111";
const CR_USER = "22222222-2222-2222-2222-222222222222";
const ICR_USER = "33333333-3333-3333-3333-333333333333";
const OTHER_STUDENT = "44444444-4444-4444-4444-444444444444";
const FACULTY = "55555555-5555-5555-5555-555555555555";
const OTHER_FACULTY = "55555555-5555-5555-5555-555555555556";
const STUDENT1 = "66666666-6666-6666-6666-666666666666";
const STUDENT2 = "77777777-7777-7777-7777-777777777777";

const handlers = new Array<[string, unknown[]]>();
function mockSql(pattern: string, rows: unknown[]) { handlers.unshift([pattern, rows]); } // specific first
function resetHandlers() { handlers.length = 0; }
const dispatch = (sql: string) => {
  const s = String(sql).replace(/\s+/g, " ");
  for (const [pat, rows] of handlers) {
    const p = String(pat).replace(/\s+/g, " ");
    if (s.includes(p)) return { rows, rowCount: rows.length };
  }
  return { rows: [], rowCount: 0 };
};
mockQuery.mockImplementation(dispatch);

function auth(role: string, userId: string) {
  return { id: userId, userId, role, email: `${role}@example.edu` };
}

beforeEach(() => { mockQuery.mockClear(); resetHandlers(); mockQuery.mockImplementation(dispatch); });

const CLASS_META = {
  id: CLASS_ID,
  name: "Class A",
  department_id: "dept-1",
  class_teacher_id: FACULTY,
};
const TODAY = "2026-12-28"; // Monday (<= today 2026-12-31) -> ISO dow 1
const ROSTER = [
  { id: STUDENT1, name: "Alice", roll: "1" },
  { id: STUDENT2, name: "Bob", roll: "2" },
];

function schedRow(periodNo: number) {
  return { class_id: CLASS_ID, day_of_week: 1, period_no: periodNo };
}

describe("markPeriod", () => {
  const crRepRows = [{ scope_id: CLASS_ID, representative_type: "CR", constituency: null }];
  const icrRepRows = [{ scope_id: CLASS_ID, representative_type: "ICR", constituency: "BOYS" }];
  const noRepRows = [];

  async function mark(actor, entries = [{ personId: STUDENT1, status: "present" }]) {
    const mod = await import("@/server/services/class-attendance-periods");
    return mod.markPeriod({ actor, classId: CLASS_ID, date: TODAY, periodNo: 1, entries });
  }

  function baseSetup(repRows) {
    mockSql("student_representatives", repRows);
    mockSql("FROM public.classes WHERE id", [CLASS_META]);
    mockSql("FROM public.users u JOIN public.student_details", ROSTER);
    mockSql("INSERT INTO public.class_attendance_periods", [{ rowCount: 1 }]);
  }

  it("CR marking own class is auto-confirmed (posted directly)", async () => {
    baseSetup(crRepRows);
    mockSql("class_periods WHERE class_id", [schedRow(1)]);
    const mod = await import("@/server/services/class-attendance-periods");
    const res = await mark(auth("student", CR_USER));
    expect(res.autoConfirmed).toBe(true);
    expect(res.pending).toBe(0);
    expect(res.source).toBe("cr");
    expect(res.entries[0].confirmation).toBe("confirmed");
    // INSERT bound confirmed_by = recorder (CR_USER)
    const last = String(mockQuery.mock.calls[mockQuery.mock.calls.length - 1][0]);
    expect(last).toContain("confirmed_by");
    const lastParams = mockQuery.mock.calls[mockQuery.mock.calls.length - 1][1];
    expect(lastParams).toContain(CR_USER);
  });

  it("ICR marking own class needs faculty confirmation (pending)", async () => {
    baseSetup(icrRepRows);
    mockSql("class_periods WHERE class_id", [schedRow(1)]);
    const mod = await import("@/server/services/class-attendance-periods");
    const res = await mark(auth("student", ICR_USER));
    expect(res.autoConfirmed).toBe(false);
    expect(res.pending).toBe(1);
    expect(res.entries[0].confirmation).toBe("pending");
    // confirmed_by NULL
    const lastParams = mockQuery.mock.calls[mockQuery.mock.calls.length - 1][1];
    expect(lastParams).toContain(null);
  });

  it("student who is not a rep cannot mark", async () => {
    baseSetup(noRepRows);
    let err: unknown = null;
    try {
      const mod = await import("@/server/services/class-attendance-periods");
      await mod.markPeriod({ actor: auth("student", OTHER_STUDENT), classId: CLASS_ID, date: TODAY, periodNo: 1, entries: [{ personId: STUDENT1, status: "present" }] });
    } catch (e) { err = e; }
    expect((err as Error).message).toBe("NOT_CLASS_REP");
  });

  it("faculty marking is auto-confirmed", async () => {
    baseSetup(crRepRows);
    mockSql("class_periods WHERE class_id", [schedRow(1)]);
    const mod = await import("@/server/services/class-attendance-periods");
    const res = await mark(auth("faculty", FACULTY));
    expect(res.autoConfirmed).toBe(true);
    expect(res.source).toBe("faculty");
    expect(res.pending).toBe(0);
  });

  it("rejects future date", async () => {
    const mod = await import("@/server/services/class-attendance-periods");
    let err: unknown = null;
    try {
      await mod.markPeriod({ actor: auth("faculty", FACULTY), classId: CLASS_ID, date: "2099-01-01", periodNo: 1, entries: [{ personId: STUDENT1, status: "present" }] });
    } catch (e) { err = e; }
    expect((err as Error).message).toBe("FUTURE_DATE");
  });

  it("rejects unknown student", async () => {
    baseSetup(crRepRows);
    mockSql("class_periods WHERE class_id", [schedRow(1)]);
    const mod = await import("@/server/services/class-attendance-periods");
    let err: unknown = null;
    try {
      await mod.markPeriod({ actor: auth("student", CR_USER), classId: CLASS_ID, date: TODAY, periodNo: 1, entries: [{ personId: "not-enrolled", status: "present" }] });
    } catch (e) { err = e; }
    expect((err as Error).message).toBe("INVALID_STUDENT:not-enrolled");
  });

  it("rejects period not scheduled when timetable exists", async () => {
    baseSetup(crRepRows);
    mockSql("FROM public.classes WHERE id", [CLASS_META]);
    // any-period query returns rows (timetable exists for class+day)
    mockSql("class_periods WHERE class_id", [schedRow(1)]);
    // exact-match query returns empty (period 2 not on timetable) -- must win dispatch
    mockSql("AND period_no = $3", []);
    const mod = await import("@/server/services/class-attendance-periods");
    let err: unknown = null;
    try {
      await mod.markPeriod({ actor: auth("student", CR_USER), classId: CLASS_ID, date: TODAY, periodNo: 2, entries: [{ personId: STUDENT1, status: "present" }] });
    } catch (e) { err = e; }
    expect((err as Error).message).toBe("PERIOD_NOT_SCHEDULED");
  });

  it("allows marking when class has no timetable rows", async () => {
    baseSetup(crRepRows);
    mockSql("class_periods WHERE class_id", []); // no timetable -> allowed
    const mod = await import("@/server/services/class-attendance-periods");
    const res = await mark(auth("student", CR_USER), [{ personId: STUDENT1, status: "present" }]);
    // periodNo 3, no timetable -> allowed
    const mod2 = await import("@/server/services/class-attendance-periods");
    await mod2.markPeriod({ actor: auth("student", CR_USER), classId: CLASS_ID, date: TODAY, periodNo: 3, entries: [{ personId: STUDENT1, status: "present" }] });
    const last = String(mockQuery.mock.calls[mockQuery.mock.calls.length - 1][0]);
    expect(last).toContain("ON CONFLICT");
  });

  it("rejects invalid status", async () => {
    baseSetup(crRepRows);
    mockSql("class_periods WHERE class_id", [schedRow(1)]);
    const mod = await import("@/server/services/class-attendance-periods");
    let err: unknown = null;
    try {
      await mod.markPeriod({ actor: auth("student", CR_USER), classId: CLASS_ID, date: TODAY, periodNo: 1, entries: [{ personId: STUDENT1, status: "nope" as any }] });
    } catch (e) { err = e; }
    expect((err as Error).message).toBe("INVALID_STATUS:nope");
  });

  it("idempotent re-mark updates in place", async () => {
    baseSetup(crRepRows);
    mockSql("class_periods WHERE class_id", [schedRow(1)]);
    const mod = await import("@/server/services/class-attendance-periods");
    await mod.markPeriod({ actor: auth("student", CR_USER), classId: CLASS_ID, date: TODAY, periodNo: 1, entries: [{ personId: STUDENT1, status: "present" }] });
    await mod.markPeriod({ actor: auth("student", CR_USER), classId: CLASS_ID, date: TODAY, periodNo: 1, entries: [{ personId: STUDENT1, status: "absent" }] });
    const last = String(mockQuery.mock.calls[mockQuery.mock.calls.length - 1][0]);
    const lastParams = mockQuery.mock.calls[mockQuery.mock.calls.length - 1][1];
    expect(last).toContain("ON CONFLICT");
    expect(lastParams).toContain("absent");
  });
});

describe("confirmPending", () => {
  const classesRow = [{ id: CLASS_ID, name: "A", department_id: "d", class_teacher_id: FACULTY }];

  it("faculty confirms pending rows", async () => {
    mockSql("FROM public.classes WHERE id", classesRow);
    mockSql("class_periods WHERE class_id", []);
    mockSql("UPDATE public.class_attendance_periods", [1, 2]);
    const mod = await import("@/server/services/class-attendance-periods");
    const res = await mod.confirmPending({ actor: auth("faculty", FACULTY), classId: CLASS_ID, date: TODAY, periodNo: 1 });
    expect(res.confirmed).toBe(2);
    const last = String(mockQuery.mock.calls[mockQuery.mock.calls.length - 1][0]);
    expect(last).toContain("confirmed_by =");
    expect(last).toContain("confirmed_at");
  });

  it("student cannot confirm", async () => {
    mockSql("FROM public.classes WHERE id", classesRow);
    mockSql("class_periods WHERE class_id", []);
    mockSql("UPDATE public.class_attendance_periods", [{ rows: [], rowCount: 0 }]);
    let err: unknown = null;
    try {
      const mod = await import("@/server/services/class-attendance-periods");
      await mod.confirmPending({ actor: auth("student", CR_USER), classId: CLASS_ID, date: TODAY, periodNo: 1 });
    } catch (e) { err = e; }
    expect((err as Error).message).toBe("FORBIDDEN");
  });

  it("faculty (any) and hod can confirm pending rows", async () => {
    mockSql("FROM public.classes WHERE id", classesRow);
    mockSql("class_periods WHERE class_id", []);
    mockSql("UPDATE public.class_attendance_periods", [1, 2]);
    const mod = await import("@/server/services/class-attendance-periods");
    const a = await mod.confirmPending({ actor: auth("faculty", OTHER_FACULTY), classId: CLASS_ID, date: TODAY, periodNo: 1 });
    expect(a.confirmed).toBe(2);
    const b = await mod.confirmPending({ actor: auth("hod", FACULTY), classId: CLASS_ID, date: TODAY, periodNo: 1 });
    expect(b.confirmed).toBe(2);
  });
});

describe("buildReport", () => {
  const DATE_FROM = "2026-12-28";
  const DATE_TO = "2026-12-28";

  it("aggregates scheduled periods with marks and pending counts", async () => {
    // one row per weekday so whichever weekday DATE_FROM lands on matches
    mockSql("FROM public.class_periods cp JOIN public.classes", Array.from({ length: 7 }, (_, i) => ({
      class_id: CLASS_ID, class_name: "Class A", class_teacher_id: FACULTY,
      period_no: 1, day_of_week: i + 1, start_time: "09:00", end_time: "10:00",
    })));
    mockSql("FROM public.class_attendance_periods cap JOIN public.users u", [
      { id: "x1", class_id: CLASS_ID, attendance_date: DATE_FROM, period_no: 1, person_id: STUDENT1, status: "present", note: null, source: "cr", recorded_by: CR_USER, confirmed_by: CR_USER, person_name: "Alice", person_roll: "1" },
      { id: "x2", class_id: CLASS_ID, attendance_date: DATE_FROM, period_no: 1, person_id: STUDENT2, status: "absent", note: null, source: "cr", recorded_by: CR_USER, confirmed_by: null, person_name: "Bob", person_roll: "2" },
    ]);
    mockSql("COUNT(*)", [{ c: "2" }]);
    const mod = await import("@/server/services/class-attendance-periods");
    const report = await mod.buildReport({ dateFrom: DATE_FROM, dateTo: DATE_TO });
    expect(report.periods.length).toBe(1);
    const p = report.periods[0];
    expect(p.taken).toBe(true);
    expect(p.present).toBe(1);
    expect(p.absent).toBe(1);
    expect(p.pending).toBe(1);
    expect(p.entries.length).toBe(2);
    expect(p.entries.find((e) => e.personId === STUDENT2)?.confirmed).toBe(false);
  });

  it("rejects range over 30 days", async () => {
    const mod = await import("@/server/services/class-attendance-periods");
    let err: unknown = null;
    try { await mod.buildReport({ dateFrom: "2027-01-01", dateTo: "2027-02-15" }); } catch (e) { err = e; }
    expect((err as Error).message).toBe("RANGE_TOO_LARGE");
  });
});

describe("parseCsv", () => {
  it("parses personId,status,note with optional header", async () => {
    const mod = await import("@/server/services/class-attendance-periods");
    const out = mod.parseCsv("personId,status,note\n" + STUDENT1 + ",present,on leave\n" + STUDENT2 + ",absent");
    expect(out).toEqual([
      { personId: STUDENT1, status: "present", note: "on leave" },
      { personId: STUDENT2, status: "absent", note: null },
    ]);
  });
});
