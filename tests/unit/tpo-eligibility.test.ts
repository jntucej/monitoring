import { describe, it, expect } from "vitest";
import { evaluateStudent } from "../../src/lib/tpo/eligibility";

const base = {
  user_id: "u1", roll: "R1", name: "Test Student", department: "CSE", branch: "CSE",
  graduation_year: 2027, cgpa: 8.0, active_backlogs: 0, cleared_backlogs: 1,
  lifecycle_status: "CURRENT", academic_status: null as any,
};

const rules = {
  eligible_batches: [2027], eligible_departments: ["CSE"], eligible_branches: ["CSE"],
  min_cgpa: 7.0, active_backlogs_allowed: false, historical_backlogs_allowed: true, education_gap_allowed: true,
};

describe("TPO eligibility engine", () => {
  it("ELIGIBLE when all pass", () => {
    const r = evaluateStudent(base as any, rules);
    expect(r.status).toBe("ELIGIBLE");
  });
  it("NOT_ELIGIBLE wrong batch", () => {
    const r = evaluateStudent({ ...base, graduation_year: 2026 } as any, rules);
    expect(r.status).toBe("NOT_ELIGIBLE");
  });
  it("NOT_ELIGIBLE active backlog", () => {
    const r = evaluateStudent({ ...base, active_backlogs: 2 } as any, rules);
    expect(r.status).toBe("NOT_ELIGIBLE");
  });
  it("ELIGIBLE cleared backlog when historical allowed", () => {
    const r = evaluateStudent({ ...base, cleared_backlogs: 3 } as any, rules);
    expect(r.status).toBe("ELIGIBLE");
  });
  it("NOT_ELIGIBLE cleared backlog when historical disallowed", () => {
    const r = evaluateStudent({ ...base, cleared_backlogs: 3 } as any, { ...rules, historical_backlogs_allowed: false });
    expect(r.status).toBe("NOT_ELIGIBLE");
  });
  it("DATA_UNAVAILABLE missing cgpa", () => {
    const r = evaluateStudent({ ...base, cgpa: null } as any, rules);
    expect(r.status).toBe("DATA_UNAVAILABLE");
  });
  it("DATA_UNAVAILABLE missing graduation_year", () => {
    const r = evaluateStudent({ ...base, graduation_year: null } as any, rules);
    expect(r.status).toBe("DATA_UNAVAILABLE");
  });
  it("REVIEW_REQUIRED for suspended academic status", () => {
    const r = evaluateStudent({ ...base, academic_status: "SUSPENDED" } as any, rules);
    expect(r.status).toBe("REVIEW_REQUIRED");
  });
  it("NOT_ELIGIBLE low cgpa", () => {
    const r = evaluateStudent({ ...base, cgpa: 6.0 } as any, rules);
    expect(r.status).toBe("NOT_ELIGIBLE");
  });
  it("NOT_ELIGIBLE wrong branch", () => {
    const r = evaluateStudent({ ...base, branch: "ME" } as any, rules);
    expect(r.status).toBe("NOT_ELIGIBLE");
  });
});
