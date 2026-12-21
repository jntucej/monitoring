import { describe, it, expect } from "vitest";
import { lintTimetable } from "@/lib/kernel/timetable-linter";

const slots = [
  { period: 1, label: "09:00–10:00" },
  { period: 2, label: "10:00–11:00" },
  { period: 3, label: "11:00–12:00" },
  { period: 4, label: "12:00–01:00", break: true }, // lunch break
  { period: 5, label: "01:00–02:00" },
  { period: 6, label: "02:00–03:00" },
];

const workingDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

const baseTemplate = {
  id: "tpl-1",
  workingDays,
  slots,
};

const allocA = {
  id: "alloc-a",
  sectionId: "sec-cs",
  facultyIds: ["f1"],
  targetPeriods: 5,
  defaultSpan: 1,
  defaultRoomCode: "R101",
  category: "THEORY",
};
// Same faculty f1, different section -> cross-section clash candidate.
const allocB = {
  id: "alloc-b",
  sectionId: "sec-ec",
  facultyIds: ["f1"],
  targetPeriods: 3,
  defaultSpan: 1,
  defaultRoomCode: "R102",
  category: "LAB",
};
const allocC = {
  id: "alloc-c",
  sectionId: "sec-cs",
  facultyIds: ["f2"],
  targetPeriods: 2,
  defaultSpan: 2, // 2-period lab
  defaultRoomCode: "LAB1",
  category: "LAB",
};

function entry({
  id = "e-1",
  sectionId = "sec-cs",
  dayOfWeek = "Monday",
  startPeriod = 1,
  spanPeriods = 1,
  allocationId = "alloc-a",
  roomCode = "R101",
  status = "DRAFT",
}: Partial<{
  id: string;
  sectionId: string;
  dayOfWeek: string;
  startPeriod: number;
  spanPeriods: number;
  allocationId: string;
  roomCode: string;
  status: string;
}> = {}) {
  return {
    id,
    sectionId,
    dayOfWeek,
    startPeriod,
    spanPeriods,
    allocationId,
    roomCode,
    status,
  };
}

describe("timetable-linter (kernel, zero-hardcoded)", () => {
  it("reports no diagnostics for a clean timetable", () => {
    // allocA targetPeriods=5; schedule exactly 5 one-period entries -> no
    // workload warning, no structural errors.
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocA],
      entries: [
        entry({ id: "e1", startPeriod: 1 }),
        entry({ id: "e2", startPeriod: 2 }),
        entry({ id: "e3", startPeriod: 3 }),
        entry({ id: "e4", startPeriod: 5 }),
        entry({ id: "e5", startPeriod: 6 }),
      ],
    });
    expect(res.valid).toBe(true);
    expect(res.diagnostics).toEqual([]);
  });

  it("flags an entry on a non-working day", () => {
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocA],
      entries: [entry({ dayOfWeek: "Saturday", startPeriod: 1 })],
    });
    expect(res.valid).toBe(false);
    expect(res.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "not_working_day",
        severity: "error",
        entryId: "e-1",
      }),
    );
  });

  it("flags a start period that is not a configured slot", () => {
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocA],
      entries: [entry({ startPeriod: 9 })],
    });
    expect(res.valid).toBe(false);
    expect(res.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "invalid_start_period",
        severity: "error",
        entryId: "e-1",
      }),
    );
  });

  it("flags a span that would exceed the last configured period", () => {
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocA],
      entries: [entry({ startPeriod: 6, spanPeriods: 2 })], // P6+P7 exceeds max P6
    });
    expect(res.valid).toBe(false);
    expect(res.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "span_exceeds_max",
        severity: "error",
        entryId: "e-1",
      }),
    );
  });

  it("flags a span that crosses a break (lunch) slot", () => {
    // P3..P4 where P4 is the lunch break -> span crosses break.
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocC],
      entries: [entry({ allocationId: "alloc-c", startPeriod: 3, spanPeriods: 2, roomCode: "LAB1" })],
    });
    expect(res.valid).toBe(false);
    expect(res.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "span_crosses_break",
        severity: "error",
        entryId: "e-1",
      }),
    );
  });

  it("allows a 2-period lab that stays within non-break slots", () => {
    // P1..P2 are both non-break -> fine.
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocC],
      entries: [entry({ allocationId: "alloc-c", startPeriod: 1, spanPeriods: 2, roomCode: "LAB1" })],
    });
    const spanCrosses = res.diagnostics.filter((d) => d.code === "span_crosses_break");
    expect(spanCrosses).toEqual([]);
  });

  it("flags an entry referencing an unknown allocation", () => {
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocA],
      entries: [entry({ allocationId: "alloc-missing" })],
    });
    expect(res.valid).toBe(false);
    expect(res.diagnostics).toContainEqual(
      expect.objectContaining({ code: "missing_allocation", severity: "error" }),
    );
  });

  it("detects cross-section faculty clash on the same day+period", () => {
    // f1 teaches sec-cs at P1 and sec-ec at P1 on Monday -> clash.
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocA, allocB],
      entries: [
        entry({ id: "e-a", allocationId: "alloc-a", startPeriod: 1 }),
        entry({ id: "e-b", sectionId: "sec-ec", allocationId: "alloc-b", startPeriod: 1 }),
      ],
    });
    expect(res.valid).toBe(false);
    const clashes = res.diagnostics.filter((d) => d.code === "faculty_clash");
    expect(clashes.length).toBeGreaterThan(0);
    expect(clashes.some((d) => d.entryId === "e-a")).toBe(true);
    expect(clashes.some((d) => d.entryId === "e-b")).toBe(true);
  });

  it("does NOT flag same faculty in different periods as a clash", () => {
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocA, allocB],
      entries: [
        entry({ id: "e-a", allocationId: "alloc-a", startPeriod: 1 }),
        entry({ id: "e-b", sectionId: "sec-ec", allocationId: "alloc-b", startPeriod: 2 }),
      ],
    });
    expect(res.diagnostics.filter((d) => d.code === "faculty_clash")).toEqual([]);
  });

  it("detects room clash on the same day+period", () => {
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocA, allocB],
      entries: [
        entry({ id: "e-a", allocationId: "alloc-a", startPeriod: 1, roomCode: "R101" }),
        entry({ id: "e-b", sectionId: "sec-ec", allocationId: "alloc-b", startPeriod: 1, roomCode: "R101" }),
      ],
    });
    const clashes = res.diagnostics.filter((d) => d.code === "room_clash");
    expect(clashes.length).toBeGreaterThan(0);
  });

  it("does NOT flag same room in different periods", () => {
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocA, allocB],
      entries: [
        entry({ id: "e-a", allocationId: "alloc-a", startPeriod: 1, roomCode: "R101" }),
        entry({ id: "e-b", sectionId: "sec-ec", allocationId: "alloc-b", startPeriod: 2, roomCode: "R101" }),
      ],
    });
    expect(res.diagnostics.filter((d) => d.code === "room_clash")).toEqual([]);
  });

  it("reports workload deficit when scheduled periods < target", () => {
    // allocA target 5, only 1 scheduled -> deficit.
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocA],
      entries: [entry({ startPeriod: 1 })],
    });
    const deficits = res.diagnostics.filter((d) => d.code === "workload_deficit");
    expect(deficits.length).toBe(1);
    expect(deficits[0].allocationId).toBe("alloc-a");
    expect(deficits[0].severity).toBe("warning");
  });

  it("reports workload surplus when scheduled periods > target", () => {
    // allocB target 3, schedule 4 entries -> surplus.
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocB],
      entries: [
        entry({ id: "e1", allocationId: "alloc-b", startPeriod: 1 }),
        entry({ id: "e2", allocationId: "alloc-b", startPeriod: 2 }),
        entry({ id: "e3", allocationId: "alloc-b", startPeriod: 3 }),
        entry({ id: "e4", allocationId: "alloc-b", startPeriod: 5 }),
      ],
    });
    const surpluses = res.diagnostics.filter((d) => d.code === "workload_surplus");
    expect(surpluses.length).toBe(1);
    expect(surpluses[0].allocationId).toBe("alloc-b");
  });

  it("reports no workload issue when scheduled periods == target", () => {
    // allocC target 2, schedule one 2-period lab = 2 periods -> exact.
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocC],
      entries: [entry({ id: "e1", allocationId: "alloc-c", startPeriod: 1, spanPeriods: 2 })],
    });
    const issues = res.diagnostics.filter(
      (d) => d.code === "workload_deficit" || d.code === "workload_surplus",
    );
    expect(issues).toEqual([]);
  });

  it("counts span periods toward workload (a 2-period lab = 2 periods)", () => {
    // allocC target 2, one 2-period lab -> exact, no deficit.
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocC],
      entries: [entry({ id: "e1", allocationId: "alloc-c", startPeriod: 1, spanPeriods: 2 })],
    });
    expect(res.diagnostics.filter((d) => d.code === "workload_deficit")).toEqual([]);
  });

  it("ignores DRAFT-only distinction: all entries count for workload", () => {
    // published vs draft should not change workload math.
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocA],
      entries: [
        entry({ id: "e1", allocationId: "alloc-a", startPeriod: 1, status: "DRAFT" }),
        entry({ id: "e2", allocationId: "alloc-a", startPeriod: 2, status: "PUBLISHED" }),
      ],
    });
    // 2 periods scheduled vs target 5 -> still a deficit.
    expect(res.diagnostics.filter((d) => d.code === "workload_deficit").length).toBe(1);
  });

  it("returns valid=false when any error severity diagnostic exists", () => {
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocA],
      entries: [entry({ dayOfWeek: "Saturday" })],
    });
    expect(res.valid).toBe(false);
  });

  it("returns valid=true when only warnings exist", () => {
    const res = lintTimetable({
      template: baseTemplate,
      allocations: [allocA],
      entries: [entry({ startPeriod: 1 })], // 1 of 5 -> warning only
    });
    expect(res.valid).toBe(true);
    expect(res.diagnostics.length).toBeGreaterThan(0);
  });

  it("handles null template gracefully", () => {
    const res = lintTimetable({
      template: null,
      allocations: [],
      entries: [],
    });
    expect(res.valid).toBe(false);
    expect(res.diagnostics.some((d) => d.code === "missing_template")).toBe(true);
  });
});
