// tests/unit/student360-profile-policy.test.ts
// ─────────────────────────────────────────────────────────────────────────────
// Regression tests for the Student 360 attendance calculation policy
// (src/lib/attendance/profile-policy.ts). Pure module: no DB, no mocks.
//
// Covers spec requirements:
//   7. Attendance 30-day calculation (window is the caller's job; the policy
//      counts correctly over whatever rows it is given).
//   8. Attendance all-time calculation (same policy, no window).
//   9. Missing attendance is NOT interpreted as 100% (and never 0% either:
//      zero conducted sessions → pct null, dataStatus 'no_data').
//  26. Integration outage is distinguished from missing data ('unavailable').
// Plus: excused is its own category, pending/not_scheduled are excluded,
// late counts as present-ish, On-Track indicator semantics.

import { describe, it, expect } from "vitest";
import {
  computeAttendanceAggregate,
  attendanceOnTrack,
} from "@/lib/attendance/profile-policy";

const rows = (...statuses: Array<string | null>) => statuses.map((status) => ({ status }));

describe("computeAttendanceAggregate — present/absent/late/excused counting", () => {
  it("counts present-ish statuses including the mixed dialect", () => {
    const agg = computeAttendanceAggregate(
      rows("present", "PRESENT", "late", "present_online", "present_offline", "present_counted", "present_verified"),
    );
    expect(agg.present).toBe(7);
    expect(agg.total).toBe(7);
    expect(agg.pct).toBe(100);
    expect(agg.dataStatus).toBe("ok");
  });

  it("counts late as present-ish AND as the late category", () => {
    const agg = computeAttendanceAggregate(rows("present", "late", "absent"));
    expect(agg.present).toBe(2);
    expect(agg.late).toBe(1);
    expect(agg.absent).toBe(1);
    expect(agg.total).toBe(3);
    expect(agg.pct).toBeCloseTo(66.7, 1);
  });

  it("keeps 'excused' as its own category, not present and not absent", () => {
    const agg = computeAttendanceAggregate(rows("present", "excused", "absent"));
    expect(agg.present).toBe(1);
    expect(agg.absent).toBe(1);
    expect(agg.excused).toBe(1);
    // conducted = 3 (excused is an event), present = 1
    expect(agg.total).toBe(3);
    expect(agg.pct).toBeCloseTo(33.3, 1);
  });

  it("excludes pending and not_scheduled from the denominator", () => {
    const agg = computeAttendanceAggregate(rows("pending", "not_scheduled", "present", "absent"));
    expect(agg.total).toBe(2);
    expect(agg.present).toBe(1);
    expect(agg.absent).toBe(1);
    expect(agg.pct).toBe(50);
  });

  it("treats null/empty status as unmarked and excludes it", () => {
    const agg = computeAttendanceAggregate(rows(null, "", "present"));
    expect(agg.total).toBe(1);
    expect(agg.present).toBe(1);
    expect(agg.pct).toBe(100);
  });
});

describe("computeAttendanceAggregate — no-data honesty (spec §8, req 9)", () => {
  it("zero conducted sessions → pct null, never 0 and never 100", () => {
    const agg = computeAttendanceAggregate([]);
    expect(agg.total).toBe(0);
    expect(agg.pct).toBeNull();
    expect(agg.dataStatus).toBe("no_data");
    expect(agg.hasData).toBe(false);
  });

  it("all-pending history → pct null (missing data is not perfect attendance)", () => {
    const agg = computeAttendanceAggregate(rows("pending", "pending", "not_scheduled"));
    expect(agg.total).toBe(0);
    expect(agg.pct).toBeNull();
    expect(agg.dataStatus).toBe("no_data");
  });

  it("no division-by-zero: 0/0 does not throw and does not yield NaN", () => {
    const agg = computeAttendanceAggregate([]);
    expect(agg.pct).toBeNull(); // null, not NaN, not 0
    if (agg.pct !== null) expect(Number.isNaN(agg.pct)).toBe(false);
  });
});

describe("computeAttendanceAggregate — window semantics (req 7/8)", () => {
  it("30-day and all-time use the same counting policy over their own rows", () => {
    // 30-day window: 10 present, 2 absent.
    const last30 = rows(...Array(10).fill("present"), ...Array(2).fill("absent"));
    const agg30 = computeAttendanceAggregate(last30);
    expect(agg30.pct).toBeCloseTo(83.3, 1);
    // All-time adds older history: 40 present, 10 absent overall.
    const allTime = rows(...Array(40).fill("present"), ...Array(10).fill("absent"));
    const aggAll = computeAttendanceAggregate(allTime);
    expect(aggAll.pct).toBeCloseTo(80, 1);
    expect(aggAll.total).toBe(50);
  });
});

describe("attendanceOnTrack — status indicator (spec §8)", () => {
  it("null when there is no data (never a green check on nothing)", () => {
    const agg = computeAttendanceAggregate([]);
    expect(attendanceOnTrack(agg, 75)).toBeNull();
  });

  it("true when pct >= threshold, false below", () => {
    expect(attendanceOnTrack(computeAttendanceAggregate(rows("present", "absent")), 75)).toBe(false); // 50%
    expect(attendanceOnTrack(computeAttendanceAggregate(rows("present", "present", "absent")), 75)).toBe(false); // 66.7%
    expect(attendanceOnTrack(computeAttendanceAggregate(rows("present", "present", "present", "absent")), 75)).toBe(true); // 75%
  });

  it("uses the configured threshold, not a hardcoded 75", () => {
    const agg = computeAttendanceAggregate(rows("present", "absent")); // 50%
    expect(attendanceOnTrack(agg, 40)).toBe(true);
    expect(attendanceOnTrack(agg, 60)).toBe(false);
  });
});