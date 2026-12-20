import { describe, it, expect } from "vitest";
import {
  mapStudentGenderToScope,
  mapBuildingGenderToScope,
  scopeAllowsStudent,
  normalizeGenderScope,
  isHostelScopedRole,
  type HostelScope,
  type StudentHostelInfo,
} from "../../src/lib/hostel-scope";

const privileged: HostelScope = {
  isPrivileged: true,
  allowed: true,
  block: null,
  gender: "both",
};

const boysBlockA: HostelScope = {
  isPrivileged: false,
  allowed: true,
  block: "BOYS_A",
  gender: "boys",
};

const girlsBlockB: HostelScope = {
  isPrivileged: false,
  allowed: true,
  block: "GIRLS_B",
  gender: "girls",
};

const unassigned: HostelScope = {
  isPrivileged: false,
  allowed: false,
  block: null,
  gender: "both",
};

describe("hostel scope helpers", () => {
  it("maps student gender to boys/girls", () => {
    expect(mapStudentGenderToScope("male")).toBe("boys");
    expect(mapStudentGenderToScope("MALE")).toBe("boys");
    expect(mapStudentGenderToScope("female")).toBe("girls");
    expect(mapStudentGenderToScope("other")).toBeNull();
    expect(mapStudentGenderToScope(null)).toBeNull();
  });

  it("maps building gender to boys/girls/both", () => {
    expect(mapBuildingGenderToScope("male")).toBe("boys");
    expect(mapBuildingGenderToScope("female")).toBe("girls");
    expect(mapBuildingGenderToScope("mixed")).toBe("both");
    expect(mapBuildingGenderToScope("")).toBeNull();
  });

  it("normalizes explicit hostel_scope values", () => {
    expect(normalizeGenderScope("boys")).toBe("boys");
    expect(normalizeGenderScope("girls")).toBe("girls");
    expect(normalizeGenderScope("both")).toBe("both");
    expect(normalizeGenderScope("male")).toBeNull();
  });

  it("privileged scope allows every student", () => {
    expect(scopeAllowsStudent(privileged, { block: "BOYS_A", gender: "boys" })).toBe(true);
    expect(scopeAllowsStudent(privileged, { block: "GIRLS_B", gender: "girls" })).toBe(true);
    expect(scopeAllowsStudent(privileged, { block: null, gender: null })).toBe(true);
  });

  it("unassigned non-privileged scope allows nothing", () => {
    expect(scopeAllowsStudent(unassigned, { block: "BOYS_A", gender: "boys" })).toBe(false);
  });

  it("block-scoped user sees only their block", () => {
    expect(scopeAllowsStudent(boysBlockA, { block: "BOYS_A", gender: "boys" })).toBe(true);
    expect(scopeAllowsStudent(boysBlockA, { block: "BOYS_B", gender: "boys" })).toBe(false);
    expect(scopeAllowsStudent(boysBlockA, { block: "GIRLS_B", gender: "girls" })).toBe(false);
  });

  it("gender-scoped user cannot see the opposite gender even in same block", () => {
    expect(scopeAllowsStudent(boysBlockA, { block: "BOYS_A", gender: "girls" })).toBe(false);
  });

  it("fails closed when student gender is unknown for gender-scoped callers", () => {
    expect(scopeAllowsStudent(boysBlockA, { block: "BOYS_A", gender: null })).toBe(false);
  });

  it("mixed/gender-both scope ignores gender but still enforces block", () => {
    const mixedScope: HostelScope = {
      isPrivileged: false,
      allowed: true,
      block: "MIXED_A",
      gender: "both",
    };
    const male: StudentHostelInfo = { block: "MIXED_A", gender: "boys" };
    const female: StudentHostelInfo = { block: "MIXED_A", gender: "girls" };
    expect(scopeAllowsStudent(mixedScope, male)).toBe(true);
    expect(scopeAllowsStudent(mixedScope, female)).toBe(true);
    expect(scopeAllowsStudent(mixedScope, { block: "GIRLS_B", gender: "girls" })).toBe(false);
  });

  it("classifies hostel-scoped staff roles", () => {
    for (const role of ["caretaker", "deputy_warden", "hostel_manager", "chief_warden"]) {
      expect(isHostelScopedRole(role)).toBe(true);
    }
    for (const role of ["admin", "sysadmin", "principal", "supervisor", "operator", "student", "parent"]) {
      expect(isHostelScopedRole(role)).toBe(false);
    }
  });

  it("block comparison is case-insensitive", () => {
    expect(scopeAllowsStudent(boysBlockA, { block: "boys_a", gender: "boys" })).toBe(true);
  });
});
