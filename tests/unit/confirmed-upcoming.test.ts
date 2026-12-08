import { describe, it, expect } from "vitest";
import {
  classifyUpcomingSession,
  isConfirmedUpcomingClass,
  minutesFromMidnight,
  nowMinutesFromMidnight,
  splitConfirmedUpcoming,
  type ConfirmedUpcomingInput,
  type UpcomingCandidate,
} from "@/lib/attendance/confirmed-upcoming";

const base: ConfirmedUpcomingInput = {
  isScheduled: true,
  startMinutesFromMidnight: 10 * 60,
  nowMinutesFromMidnight: 9 * 60,
  confirmedByFaculty: true,
  isHoliday: false,
  isCancelledOrSkipped: false,
};

function candidate(overrides: Partial<UpcomingCandidate> = {}): UpcomingCandidate {
  return { ...base, sessionId: "s1", ...overrides };
}

describe("isConfirmedUpcomingClass", () => {
  it("accepts a scheduled, confirmed, future session", () => {
    expect(isConfirmedUpcomingClass(base)).toBe(true);
  });

  it("rejects an unconfirmed session", () => {
    expect(isConfirmedUpcomingClass({ ...base, confirmedByFaculty: false })).toBe(false);
  });

  it("rejects a holiday even when confirmed", () => {
    expect(isConfirmedUpcomingClass({ ...base, isHoliday: true })).toBe(false);
  });

  it("rejects a cancelled or skipped session even when confirmed", () => {
    expect(isConfirmedUpcomingClass({ ...base, isCancelledOrSkipped: true })).toBe(false);
  });

  it("rejects an unscheduled session", () => {
    expect(isConfirmedUpcomingClass({ ...base, isScheduled: false })).toBe(false);
  });

  it("rejects a session starting exactly now (not upcoming)", () => {
    expect(
      isConfirmedUpcomingClass({
        ...base,
        startMinutesFromMidnight: base.nowMinutesFromMidnight,
      }),
    ).toBe(false);
  });

  it("accepts a session one minute in the future", () => {
    expect(
      isConfirmedUpcomingClass({
        ...base,
        startMinutesFromMidnight: base.nowMinutesFromMidnight + 1,
      }),
    ).toBe(true);
  });
});

describe("classifyUpcomingSession", () => {
  it("labels the happy path CONFIRMED_UPCOMING", () => {
    const r = classifyUpcomingSession(candidate());
    expect(r.status).toBe("CONFIRMED_UPCOMING");
    expect(r.isConfirmedUpcoming).toBe(true);
  });

  it("prioritises holiday over confirmation", () => {
    expect(classifyUpcomingSession(candidate({ isHoliday: true })).status).toBe("HOLIDAY");
  });

  it("prioritises cancellation over confirmation", () => {
    expect(classifyUpcomingSession(candidate({ isCancelledOrSkipped: true })).status).toBe("CANCELLED");
  });

  it("distinguishes skipped periods", () => {
    const r = classifyUpcomingSession(candidate({ isCancelledOrSkipped: true, isSkipped: true }));
    expect(r.status).toBe("SKIPPED");
  });

  it("labels unconfirmed future sessions PENDING", () => {
    expect(classifyUpcomingSession(candidate({ confirmedByFaculty: false })).status).toBe("PENDING");
  });

  it("labels started sessions PAST", () => {
    expect(classifyUpcomingSession(candidate({ startMinutesFromMidnight: 9 * 60 })).status).toBe("PAST");
  });

  it("labels sessions without a slot UNSCHEDULED", () => {
    expect(classifyUpcomingSession(candidate({ isScheduled: false })).status).toBe("UNSCHEDULED");
  });
});

describe("splitConfirmedUpcoming", () => {
  it("splits, counts and sorts confirmed sessions by start time", () => {
    const result = splitConfirmedUpcoming([
      candidate({ sessionId: "late", startMinutesFromMidnight: 15 * 60 }),
      candidate({ sessionId: "pending", confirmedByFaculty: false }),
      candidate({ sessionId: "early", startMinutesFromMidnight: 11 * 60 }),
      candidate({ sessionId: "holiday", isHoliday: true }),
      candidate({ sessionId: "past", startMinutesFromMidnight: 8 * 60 }),
      candidate({ sessionId: "cancelled", isCancelledOrSkipped: true }),
    ]);

    expect(result.confirmed.map((c) => c.candidate.sessionId)).toEqual(["early", "late"]);
    expect(result.excluded.map((c) => c.candidate.sessionId)).toEqual([
      "pending",
      "holiday",
      "past",
      "cancelled",
    ]);
    expect(result.counts).toEqual({
      CONFIRMED_UPCOMING: 2,
      PENDING: 1,
      CANCELLED: 1,
      SKIPPED: 0,
      HOLIDAY: 1,
      PAST: 1,
      UNSCHEDULED: 0,
    });
  });

  it("returns an empty confirmed list when nothing passes", () => {
    const result = splitConfirmedUpcoming([
      candidate({ confirmedByFaculty: false }),
      candidate({ isCancelledOrSkipped: true }),
    ]);
    expect(result.confirmed).toHaveLength(0);
    expect(result.excluded).toHaveLength(2);
  });
});

describe("time helpers", () => {
  it("parses HH:MM and HH:MM:SS", () => {
    expect(minutesFromMidnight("09:00")).toBe(540);
    expect(minutesFromMidnight("09:00:30")).toBe(540);
    expect(minutesFromMidnight("23:59")).toBe(1439);
  });

  it("rejects invalid input", () => {
    expect(minutesFromMidnight(null)).toBeNull();
    expect(minutesFromMidnight("")).toBeNull();
    expect(minutesFromMidnight("9")).toBeNull();
    expect(minutesFromMidnight("24:00")).toBeNull();
    expect(minutesFromMidnight("09:60")).toBeNull();
  });

  it("derives minutes from a Date", () => {
    expect(nowMinutesFromMidnight(new Date(2026, 0, 1, 9, 30))).toBe(570);
  });
});
