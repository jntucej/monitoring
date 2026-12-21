import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();

vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/server/services/autonomous/timetable-studio", () => ({
  resolveStudentSectionIds: vi.fn(async () => []),
}));

import {
  buildFeedSlots,
  evaluateSlotExclusions,
  expandFeedEntry,
  flexibleBlockCoversPeriod,
  loadFeedExclusions,
  loadPublishedEntries,
  loadPublishedSlots,
  type FeedEntryRow,
  type FeedExclusions,
  type FeedSlot,
} from "@/lib/timetable-feed";

const slotsJson = [
  { period: 1, label: "09:00–10:00" },
  { period: 2, label: "10:00–11:00" },
  { period: 3, label: "11:00–12:00" },
  { period: 4, label: "12:00–13:00", break: true },
  { period: 5, label: "13:00–14:00" },
  { period: 6, label: "14:00–15:00" },
];

function entry(overrides: Partial<FeedEntryRow> = {}): FeedEntryRow {
  return {
    id: "entry-1",
    templateId: "tpl-1",
    sectionId: "sec-cs-1",
    sectionCode: "CS-1",
    departmentId: "CSE",
    dayOfWeek: "Monday",
    startPeriod: 1,
    spanPeriods: 1,
    roomCode: "R101",
    allocationId: "alloc-1",
    courseCode: "CS201",
    subjectName: "Data Structures",
    shortForm: "DS",
    category: "THEORY",
    facultyIds: ["f1", "f2"],
    policyVersion: "policy-v3",
    status: "PUBLISHED",
    classId: "class-1",
    className: "CSE-2-A",
    classSection: "A",
    classYear: 2,
    slotsJson,
    workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    templateCode: "TST-2026",
    ...overrides,
  };
}

function baseExclusions(): FeedExclusions {
  return { holidays: [], flexibleBlocks: [] };
}

describe("timetable published feed — slots + spans", () => {
  it("expands a 2-period lab merge into two consecutive period slots with template times", () => {
    const lab = entry({
      startPeriod: 5,
      spanPeriods: 2,
      category: "LAB",
      roomCode: "LAB1",
    });
    const expanded = expandFeedEntry(lab);

    expect(expanded).toHaveLength(2);
    expect(expanded.map((s) => s.periodNo)).toEqual([5, 6]);
    expect(expanded[0]).toMatchObject({
      start: "13:00",
      end: "14:00",
      room: "LAB1",
      subjectCode: "CS201",
      spanPeriods: 2,
      spanOffset: 0,
      weekdayIso: 1,
      dayOfWeek: "Monday",
    });
    expect(expanded[1]).toMatchObject({
      start: "14:00",
      end: "15:00",
      periodNo: 6,
      spanOffset: 1,
    });
  });

  it("scopes the slot faculty to the requested co-instructor when allocated", () => {
    const row = entry({ facultyIds: ["f1", "f2"] });
    expect(expandFeedEntry(row, { facultyId: "f2" })[0].facultyId).toBe("f2");
    // Non-allocated caller is not assigned as the slot faculty.
    expect(expandFeedEntry(row, { facultyId: "f9" })[0].facultyId).toBe("f1");
  });

  it("buildFeedSlots sorts by weekday, start time and period, with day filter", () => {
    const rows = [
      entry({ id: "e-wed", dayOfWeek: "Wednesday", startPeriod: 1 }),
      entry({ id: "e-mon-2", dayOfWeek: "Monday", startPeriod: 5 }),
      entry({ id: "e-mon-1", dayOfWeek: "Monday", startPeriod: 1 }),
    ];
    const all = buildFeedSlots(rows);
    expect(all.map((s) => s.entryId)).toEqual(["e-mon-1", "e-mon-2", "e-wed"]);

    const mondayOnly = buildFeedSlots(rows, { dayNames: ["Mon"] });
    expect(mondayOnly.map((s) => s.entryId)).toEqual(["e-mon-1", "e-mon-2"]);
  });
});

describe("timetable published feed — holiday + SKIP_PERIODS / CANCEL_ALL exclusions", () => {
  const slotAt = (periodNo: number): FeedSlot =>
    expandFeedEntry(entry({ startPeriod: periodNo, spanPeriods: 1 }))[0];

  it("blocks a slot on a campus holiday with the holiday reason", () => {
    const exclusions: FeedExclusions = {
      holidays: [
        {
          targetType: "campus",
          targetId: "CAMPUS",
          date: "2026-12-21",
          reason: "Founders Day",
        },
      ],
      flexibleBlocks: [],
    };
    const res = evaluateSlotExclusions(slotAt(1), "2026-12-21", exclusions);
    expect(res).toMatchObject({
      isHoliday: true,
      holidayReason: "Founders Day",
      isSkipped: false,
      isCancelled: false,
    });
  });

  it("blocks only the class-targeted holiday and ignores other dates", () => {
    const exclusions: FeedExclusions = {
      holidays: [
        {
          targetType: "class",
          targetId: "class-1",
          date: "2026-12-21",
          reason: "Class event",
        },
      ],
      flexibleBlocks: [],
    };
    expect(
      evaluateSlotExclusions(slotAt(1), "2026-12-21", exclusions).isHoliday,
    ).toBe(true);
    expect(
      evaluateSlotExclusions(slotAt(1), "2026-12-22", exclusions).isHoliday,
    ).toBe(false);
  });

  it("SKIP_PERIODS skips only the listed periods for that class/date", () => {
    const exclusions: FeedExclusions = {
      holidays: [],
      flexibleBlocks: [
        {
          classId: "class-1",
          date: "2026-12-21",
          type: "reschedule",
          note: "SKIP_PERIODS 2,3",
          periodNo: null,
        },
      ],
    };
    expect(
      evaluateSlotExclusions(slotAt(1), "2026-12-21", exclusions).isSkipped,
    ).toBe(false);
    expect(
      evaluateSlotExclusions(slotAt(2), "2026-12-21", exclusions),
    ).toMatchObject({
      isSkipped: true,
      isCancelled: false,
    });
    expect(
      evaluateSlotExclusions(slotAt(3), "2026-12-21", exclusions).isSkipped,
    ).toBe(true);
    expect(
      evaluateSlotExclusions(slotAt(5), "2026-12-21", exclusions).isSkipped,
    ).toBe(false);
    // Other class / date unaffected.
    expect(
      evaluateSlotExclusions(
        { ...slotAt(2), classId: "class-2" },
        "2026-12-21",
        exclusions,
      ).isSkipped,
    ).toBe(false);
    expect(
      evaluateSlotExclusions(slotAt(2), "2026-12-22", exclusions).isSkipped,
    ).toBe(false);
  });

  it("CANCEL_ALL cancels every period that day", () => {
    const exclusions: FeedExclusions = {
      holidays: [],
      flexibleBlocks: [
        {
          classId: "class-1",
          date: "2026-12-21",
          type: "reschedule",
          note: "CANCEL_ALL",
          periodNo: null,
        },
      ],
    };
    for (const periodNo of [1, 2, 5, 6]) {
      expect(
        evaluateSlotExclusions(slotAt(periodNo), "2026-12-21", exclusions),
      ).toMatchObject({
        isCancelled: true,
      });
    }
  });

  it("honours period_no for single-period SKIP / CANCEL rows", () => {
    expect(
      flexibleBlockCoversPeriod(
        {
          classId: "class-1",
          date: "2026-12-21",
          type: "reschedule",
          note: "SKIP_PERIODS",
          periodNo: 3,
        },
        3,
      ),
    ).toMatchObject({ blocked: true, skipped: true });
    expect(
      flexibleBlockCoversPeriod(
        {
          classId: "class-1",
          date: "2026-12-21",
          type: "reschedule",
          note: "SKIP_PERIODS",
          periodNo: 3,
        },
        2,
      ).blocked,
    ).toBe(false);
  });
});

describe("timetable published feed — loader fallback contract", () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it("returns null (fallback to class_periods) when the published schema is unavailable", async () => {
    mockQuery.mockRejectedValue(new Error("relation does not exist"));
    await expect(
      loadPublishedEntries({ tenantId: "JNTUHCEJ", sectionIds: ["sec-1"] }),
    ).resolves.toBeNull();
    await expect(
      loadPublishedSlots({ tenantId: "JNTUHCEJ", sectionIds: ["sec-1"] }),
    ).resolves.toBeNull();
    await expect(loadFeedExclusions(["2026-12-21"])).resolves.toEqual({
      holidays: [],
      flexibleBlocks: [],
    });
  });

  it("returns null when there are no PUBLISHED rows in scope", async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await expect(
      loadPublishedEntries({ tenantId: "JNTUHCEJ", sectionIds: ["sec-1"] }),
    ).resolves.toBeNull();
  });

  it("loads published rows and returns expanded slots with day filter", async () => {
    mockQuery.mockResolvedValue({
      rows: [
        {
          id: "entry-1",
          template_id: "tpl-1",
          section_id: "sec-cs-1",
          department_id: "CSE",
          day_of_week: "Monday",
          start_period: 1,
          span_periods: 2,
          room_code: "LAB1",
          allocation_id: "alloc-1",
          status: "PUBLISHED",
          policy_version: "policy-v3",
          course_code: "CS201",
          subject_name: "Data Structures",
          short_form: "DS",
          category: "LAB",
          faculty_ids: ["f1", "f2"],
          slots_json: slotsJson,
          working_days: ["Monday"],
          template_code: "TST-2026",
          section_code: "CS-1",
          section_department_id: "CSE",
          year_of_study: 2,
          class_id: "class-1",
          class_name: "CSE-2-A",
          class_section: "A",
          class_year: 2,
        },
        {
          id: "entry-2",
          template_id: "tpl-1",
          section_id: "sec-cs-1",
          department_id: "CSE",
          day_of_week: "Tuesday",
          start_period: 1,
          span_periods: 1,
          room_code: "R101",
          allocation_id: "alloc-1",
          status: "PUBLISHED",
          policy_version: "policy-v3",
          course_code: "CS201",
          subject_name: "Data Structures",
          short_form: "DS",
          category: "THEORY",
          faculty_ids: ["f1"],
          slots_json: slotsJson,
          working_days: ["Monday", "Tuesday"],
          template_code: "TST-2026",
          section_code: "CS-1",
          section_department_id: "CSE",
          year_of_study: 2,
          class_id: "class-1",
          class_name: "CSE-2-A",
          class_section: "A",
          class_year: 2,
        },
      ],
    });

    const slots = await loadPublishedSlots({
      tenantId: "JNTUHCEJ",
      sectionIds: ["sec-cs-1"],
      dayNames: ["Monday"],
    });
    expect(slots).not.toBeNull();
    expect(
      slots!.map((s) => [s.dayOfWeek, s.periodNo, s.start, s.end]),
    ).toEqual([
      ["Monday", 1, "09:00", "10:00"],
      ["Monday", 2, "10:00", "11:00"],
    ]);
  });

  it("returns an empty (non-null) list when published rows exist but none match the day", async () => {
    mockQuery.mockResolvedValue({
      rows: [
        {
          id: "entry-1",
          template_id: "tpl-1",
          section_id: "sec-cs-1",
          department_id: "CSE",
          day_of_week: "Monday",
          start_period: 1,
          span_periods: 1,
          room_code: "R101",
          allocation_id: "alloc-1",
          status: "PUBLISHED",
          policy_version: "policy-v3",
          course_code: "CS201",
          subject_name: "Data Structures",
          short_form: "DS",
          category: "THEORY",
          faculty_ids: ["f1"],
          slots_json: slotsJson,
          working_days: ["Monday"],
          template_code: "TST-2026",
          section_code: "CS-1",
          section_department_id: "CSE",
          year_of_study: 2,
          class_id: "class-1",
          class_name: "CSE-2-A",
          class_section: "A",
          class_year: 2,
        },
      ],
    });
    const slots = await loadPublishedSlots({
      tenantId: "JNTUHCEJ",
      sectionIds: ["sec-cs-1"],
      dayNames: ["Tuesday"],
    });
    expect(slots).toEqual([]);
  });
});
