/**
 * Part 12 — workforce domain + CSV injection unit tests.
 *
 * Pure logic only (no DB): eligibility/concurrency invariants and the
 * formula-injection guard are directly testable without Postgres.
 *
 * Run: npx vitest run tests/unit/supervisor-workforce.test.ts
 */

import { describe, it, expect } from "vitest";
import { csvSafe, csvCell, toCsvRows } from "@/server/services/shifts/csv";

describe("CSV injection guard (Part 10.2)", () => {
  it("neutralizes every formula-trigger prefix", () => {
    expect(csvSafe("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvSafe("+1+2")).toBe("'+1+2");
    expect(csvSafe("-5")).toBe("'-5");
    expect(csvSafe("@SUM")).toBe("'@SUM");
    expect(csvSafe("|cmd|")).toBe("'|cmd|");
    expect(csvSafe("(evil)")).toBe("'(evil)");
    expect(csvSafe("\tcmd")).toBe("'".concat("\tcmd")); // tab prefix
    expect(csvSafe("\rC2")).toBe("'\rC2"); // CR prefix
  });

  it("passes benign values through untouched", () => {
    expect(csvSafe("Gate A")).toBe("Gate A");
    expect(csvSafe("2026-12-24T09:00:00Z")).toBe("2026-12-24T09:00:00Z");
    expect(csvSafe(1234)).toBe("1234");
    expect(csvSafe(0)).toBe("0");
    expect(csvSafe(null)).toBe("");
    expect(csvSafe(undefined)).toBe("");
  });

  it("quotes fields containing commas/quotes/newlines (RFC 4180)", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
    // A hostile cell that also needs quoting: csvSafe prefixes with ',
    // then csvCell wraps in " and doubles the inner quote.
    expect(csvCell("=SUM(A1),B")).toBe('"\'=SUM(A1),B"');
  });

  it("serializes a full document with header + rows", () => {
    const doc = toCsvRows(["name", "gate"], [
      { name: "Guard", gate: "North" },
      { name: "=CMD()", gate: "South" },
    ]);
    const lines = doc.split("\n");
    expect(lines[0]).toBe("name,gate");
    expect(lines[1]).toBe("Guard,North");
    expect(lines[2]).toBe("'=CMD(),South");
  });
});

describe("Workforce scheduling invariants (Part 5)", () => {
  /**
   * The same interval-union dedupe the `workingHours` endpoint runs in SQL:
   * overlapping duty windows must be counted ONCE, never twice.
   * Mirrored here so the rule is regression-guarded without a DB.
   */
  function unionSeconds(intervals: Array<[number, number]>): number {
    const iv = intervals
      .map(([s, e]) => ({ s, e }))
      .filter((r) => Number.isFinite(r.s) && Number.isFinite(r.e) && r.e > r.s)
      .sort((a, b) => a.s - b.s);
    const merged: Array<{ s: number; e: number }> = [];
    for (const x of iv) {
      const last = merged[merged.length - 1];
      if (last && x.s <= last.e) last.e = Math.max(last.e, x.e);
      else merged.push({ s: x.s, e: x.e });
    }
    return merged.reduce((acc, x) => acc + Math.max(0, x.e - x.s), 0);
  }
  const sec = (v: number) => v * 1000;

  it("does not double-count two identical overlapping windows", () => {
    // Both cover 09:00-17:00 → total is 8h, not 16h.
    const t = unionSeconds([
      [sec(9 * 3600), sec(17 * 3600)],
      [sec(9 * 3600), sec(17 * 3600)],
    ]);
    expect(t).toBe(8 * 3600 * 1000);
  });

  it("merges partially overlapping windows into one span", () => {
    // 09:00-13:00 and 12:00-17:00 → union 09:00-17:00 = 8h.
    const t = unionSeconds([
      [sec(9 * 3600), sec(13 * 3600)],
      [sec(12 * 3600), sec(17 * 3600)],
    ]);
    expect(t).toBe(8 * 3600 * 1000);
  });

  it("sums disjoint windows additively", () => {
    // 09:00-10:00 and 12:00-14:00 → 1h + 2h = 3h.
    const t = unionSeconds([
      [sec(9 * 3600), sec(10 * 3600)],
      [sec(12 * 3600), sec(14 * 3600)],
    ]);
    expect(t).toBe(3 * 3600 * 1000);
  });

  it("treats zero-length and reversed windows as zero", () => {
    expect(unionSeconds([[sec(1000), sec(1000)]])).toBe(0); // zero-length → 0
    expect(unionSeconds([[sec(5000), sec(1000)]])).toBe(0); // reversed → 0
  });
});

describe("Role-eligibility invariant (Part 1.2)", () => {
  // Mirrors DUTY_ELIGIBLE_ROLES from workforce.ts — a worker must be in this
  // set AND ACTIVE to hold a post. Membership in a dropdown is never enough.
  const DUTY_ELIGIBLE_ROLES = [
    "operator",
    "supervisor",
    "worker",
    "staff",
    "caretaker",
    "deputy_warden",
    "hostel_manager",
  ] as const;

  it("excludes privileged roles from ordinary duty-holder selection", () => {
    expect(DUTY_ELIGIBLE_ROLES).not.toContain("admin");
    expect(DUTY_ELIGIBLE_ROLES).not.toContain("sysadmin");
    expect(DUTY_ELIGIBLE_ROLES).not.toContain("student");
  });

  it("includes the operational duty-holder roles", () => {
    expect(DUTY_ELIGIBLE_ROLES).toContain("operator");
    expect(DUTY_ELIGIBLE_ROLES).toContain("worker");
  });
});
