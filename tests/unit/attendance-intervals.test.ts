// tests/unit/attendance-intervals.test.ts
//
// Phase C — Interval-based attendance over movement events.
//
// Pure, DB-free tests for computeDayIntervals / computePersonAttendance.
// Verifies the spec's core rule: every IN/OUT preserved independently —
// NEVER first-IN/last-OUT shortcuts, no collapsing paired events.
import { describe, it, expect } from "vitest";
import {
  computeDayIntervals,
  computePersonAttendance,
  type MovementRow,
} from "@/lib/attendance-intervals";

const DAY = "2026-12-21"; // a Monday
const mkRow = (overrides: Partial<MovementRow> = {}): MovementRow => ({
  id: crypto.randomUUID(),
  user_id: "u1",
  direction: "IN",
  timestamp: "2026-12-21T08:55:00+05:30",
  reason: null,
  location_name: null,
  operator_name: null,
  ...overrides,
});

function ts(hhmm: string, date = DAY): string {
  return `${date}T${hhmm}+05:30`;
}

describe("computeDayIntervals", () => {
  it("pairs a normal IN→OUT into one present interval", () => {
    const rows = [
      mkRow({ direction: "IN", timestamp: ts("09:00:00") }),
      mkRow({ direction: "OUT", timestamp: ts("17:00:00") }),
    ];
    const day = computeDayIntervals("u1", DAY, rows);
    expect(day.status).toBe("PRESENT");
    expect(day.movement_count).toBe(2);
    expect(day.intervals).toHaveLength(1);
    expect(day.intervals[0].paired).toBe(true);
    expect(day.intervals[0].duration_minutes).toBe(480);
    expect(day.open_interval).toBe(false);
    expect(day.present_minutes).toBe(480);
  });

  it("IN without OUT = open interval, still PRESENT", () => {
    const rows = [mkRow({ direction: "IN", timestamp: ts("09:00:00") })];
    const day = computeDayIntervals("u1", DAY, rows);
    expect(day.status).toBe("PRESENT");
    expect(day.open_interval).toBe(true);
    expect(day.intervals).toHaveLength(1);
    expect(day.intervals[0].out_at).toBeNull();
    expect(day.intervals[0].paired).toBe(false);
    expect(day.present_minutes).toBe(0);
  });

  it("OUT without IN = orphaned OUT preserved, not paired, PARTIAL", () => {
    const rows = [mkRow({ direction: "OUT", timestamp: ts("17:00:00") })];
    const day = computeDayIntervals("u1", DAY, rows);
    expect(day.status).toBe("PARTIAL");
    expect(day.movement_count).toBe(1);
    expect(day.intervals).toHaveLength(1);
    expect(day.intervals[0].in_at).toBeNull();
    expect(day.intervals[0].paired).toBe(false);
    expect(day.open_interval).toBe(false);
  });

  it("no movements = ABSENT", () => {
    const day = computeDayIntervals("u1", DAY, []);
    expect(day.status).toBe("ABSENT");
    expect(day.movement_count).toBe(0);
    expect(day.intervals).toHaveLength(0);
  });

  it("IN, IN (two INs without OUT) = both preserved, first NOT dropped", () => {
    const rows = [
      mkRow({ direction: "IN", timestamp: ts("09:00:00") }),
      mkRow({ direction: "IN", timestamp: ts("09:30:00") }),
    ];
    const day = computeDayIntervals("u1", DAY, rows);
    expect(day.status).toBe("PRESENT");
    expect(day.movement_count).toBe(2);
    expect(day.intervals).toHaveLength(2);
    // First IN closed as unpaired (still present), second IN open.
    expect(day.intervals[0].paired).toBe(false);
    expect(day.intervals[0].out_at).toBeNull();
    expect(day.intervals[1].paired).toBe(false);
    expect(day.open_interval).toBe(true);
  });

  it("IN, OUT, IN (no final OUT) = one paired interval + one open", () => {
    const rows = [
      mkRow({ direction: "IN", timestamp: ts("09:00:00") }),
      mkRow({ direction: "OUT", timestamp: ts("13:00:00") }),
      mkRow({ direction: "IN", timestamp: ts("14:00:00") }),
    ];
    const day = computeDayIntervals("u1", DAY, rows);
    expect(day.status).toBe("PRESENT");
    expect(day.intervals).toHaveLength(2);
    expect(day.intervals[0].paired).toBe(true);
    expect(day.intervals[0].duration_minutes).toBe(240);
    expect(day.intervals[1].paired).toBe(false);
    expect(day.intervals[1].out_at).toBeNull();
    expect(day.open_interval).toBe(true);
    // present_minutes only counts the paired interval (240), not the open one.
    expect(day.present_minutes).toBe(240);
  });

  it("filters by user_id and date only", () => {
    const rows = [
      mkRow({ user_id: "u1", direction: "IN", timestamp: ts("09:00:00") }),
      mkRow({ user_id: "u2", direction: "IN", timestamp: ts("09:00:00") }),
      mkRow({ user_id: "u1", direction: "IN", timestamp: ts("09:00:00", "2026-12-22") }),
    ];
    const day = computeDayIntervals("u1", DAY, rows);
    expect(day.movement_count).toBe(1);
    expect(day.status).toBe("PRESENT");
  });
});

describe("computePersonAttendance", () => {
  it("aggregates present/absent/partial across a date range", () => {
    const rows: MovementRow[] = [
      // 12-20: present (IN+OUT)
      mkRow({ user_id: "u1", direction: "IN", timestamp: ts("09:00:00", "2026-12-20") }),
      mkRow({ user_id: "u1", direction: "OUT", timestamp: ts("17:00:00", "2026-12-20") }),
      // 12-21: absent (no rows)
      // 12-22: partial (orphaned OUT only)
      mkRow({ user_id: "u1", direction: "OUT", timestamp: ts("17:00:00", "2026-12-22") }),
    ];
    const person = computePersonAttendance(
      "u1",
      "Alice",
      "E1",
      "Admin",
      "Clerk",
      ["2026-12-20", "2026-12-21", "2026-12-22"],
      rows,
    );
    expect(person.presentDays).toBe(1);
    expect(person.absentDays).toBe(1);
    expect(person.partialDays).toBe(1);
    expect(person.totalMinutes).toBe(480);
    expect(person.overallStatus).toBe("PRESENT");
    expect(person.days).toHaveLength(3);
  });
});
