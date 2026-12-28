// tests/unit/agent-scope.test.ts
// Phase E follow-up: assignment-scope enforcement. The scope resolver is the
// ONLY source of resource-scope truth; the model never supplies authorization
// facts. These tests pin the resolver's contract + the enforcement logic with
// an injected (mock) data reader — no DB, no services.
import { describe, it, expect } from "vitest";
import {
  resolveResourceScope,
  assertScopeAllows,
  claimsFromArgs,
  ARGUMENT_SCOPE_CLAIM_KEYS,
  type ResourceScope,
  type ScopeReader,
  type ScopeClaim,
} from "@/lib/agent/scope-resolver";

// A fake authoritative reader: institution/department/assignment membership.
function reader(over: Partial<Record<string, unknown>> = {}): ScopeReader {
  const base = {
    institutionOf: async (userId: string) => (userId === "u-faculty" ? "inst-1" : null),
    departmentsOf: async (userId: string) =>
      userId === "u-faculty" ? ["dept-cse"] : userId === "u-hod" ? ["dept-cse", "dept-ece"] : [],
    assignedClassesOf: async (userId: string) =>
      userId === "u-faculty" ? ["class-it-2y", "class-cse-3y"] : [],
    assignedSubjectsOf: async (userId: string) => (userId === "u-faculty" ? ["subj-dbms"] : []),
    ...over,
  };
  return base as ScopeReader;
}

const facultyAuth = { userId: "u-faculty", role: "faculty" };

describe("resolveResourceScope (trusted, server-side)", () => {
  it("resolves institution + departments + classes + subjects from authoritative data", async () => {
    const scope = await resolveResourceScope(facultyAuth, reader());
    expect(scope.institutionId).toBe("inst-1");
    expect(scope.departmentIds).toEqual(["dept-cse"]);
    expect(scope.classIds).toEqual(["class-it-2y", "class-cse-3y"]);
    expect(scope.subjectIds).toEqual(["subj-dbms"]);
  });

  it("FAILS CLOSED when the reader throws (scope resolver failure = deny)", async () => {
    const badReader: ScopeReader = {
      institutionOf: async () => {
        throw new Error("db down");
      },
      departmentsOf: async () => [],
      assignedClassesOf: async () => [],
      assignedSubjectsOf: async () => [],
    };
    await expect(resolveResourceScope(facultyAuth, badReader)).rejects.toThrow();
  });

  it("returns an EMPTY scope (not a partial one) when the user holds no departments", async () => {
    const scope = await resolveResourceScope({ userId: "u-student", role: "student" }, reader());
    expect(scope.departmentIds).toEqual([]);
    expect(scope.classIds).toEqual([]);
  });

  it("multi-department HOD gets all chaired departments, never merged with another role", async () => {
    const scope = await resolveResourceScope({ userId: "u-hod", role: "hod" }, reader());
    expect(scope.departmentIds.sort()).toEqual(["dept-cse", "dept-ece"]);
  });
});

describe("assertScopeAllows (execution-time enforcement)", () => {
  const scope: ResourceScope = {
    institutionId: "inst-1",
    departmentIds: ["dept-cse"],
    classIds: ["class-it-2y", "class-cse-3y"],
    subjectIds: ["subj-dbms"],
  };

  it("allows a resource within the resolved scope", () => {
    const claim: ScopeClaim = { kind: "class", id: "class-it-2y" };
    expect(assertScopeAllows(scope, claim).allowed).toBe(true);
  });

  it("DENIES a resource outside the scope (another faculty's class)", () => {
    const claim: ScopeClaim = { kind: "class", id: "class-other-faculty" };
    const result = assertScopeAllows(scope, claim);
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("OUT_OF_SCOPE");
  });

  it("DENIES a fabricated department ID", () => {
    const claim: ScopeClaim = { kind: "department", id: "dept-fabricated" };
    expect(assertScopeAllows(scope, claim).allowed).toBe(false);
  });

  it("DENIES a resource from another institution", () => {
    const claim: ScopeClaim = { kind: "class", id: "class-it-2y", institutionId: "inst-2" };
    expect(assertScopeAllows(scope, claim).allowed).toBe(false);
  });

  it("DENIES when the claim's institution does not match the resolved institution", () => {
    const claim: ScopeClaim = { kind: "department", id: "dept-cse", institutionId: "inst-999" };
    expect(assertScopeAllows(scope, claim).allowed).toBe(false);
  });

  it("DENIES an empty/unknown scope (fail closed)", () => {
    const empty: ResourceScope = { institutionId: null, departmentIds: [], classIds: [], subjectIds: [] };
    const claim: ScopeClaim = { kind: "class", id: "class-it-2y" };
    expect(assertScopeAllows(empty, claim).allowed).toBe(false);
  });

  it("allows a subject within scope", () => {
    expect(assertScopeAllows(scope, { kind: "subject", id: "subj-dbms" }).allowed).toBe(true);
  });

  it("denies a subject outside scope", () => {
    expect(assertScopeAllows(scope, { kind: "subject", id: "subj-other" }).allowed).toBe(false);
  });
});

describe("scope is never model-supplied (contract)", () => {
  it("assertScopeAllows takes ONLY server-resolved scope + a claim; no role/user input", () => {
    // The signature itself is the guarantee: the caller cannot pass a role or
    // userId to widen scope. Only the resolved scope + the specific claim.
    expect(assertScopeAllows.length).toBe(2);
    expect(resolveResourceScope.length).toBe(2);
  });
});

describe("M3: per-argument scope-claim mapping is explicit + complete", () => {
  it("maps every documented resource key to exactly one scope dimension", () => {
    const map = { ...ARGUMENT_SCOPE_CLAIM_KEYS };
    expect(map.classId).toBe("class");
    expect(map.class_id).toBe("class");
    expect(map.department).toBe("department"); // singular HOD key
    expect(map.departmentId).toBe("department");
    expect(map.department_id).toBe("department");
    expect(map.subjectCode).toBe("subject"); // camelCase marks-tool key
    expect(map.subject_code).toBe("subject");
    expect(map.institutionId).toBe("institution");
  });

  it("a non-claim resource key (target_ref) produces no claim — tool backstop owns it", () => {
    const claims = claimsFromArgs({ target_ref: "circ-123", studentId: "s-9" });
    // Neither target_ref nor studentId is a scope-claim key.
    expect(claims).toEqual([]);
  });

  it("a mixed arg set yields only the claim-key subset", () => {
    const claims = claimsFromArgs({ classId: "c-1", department: "d-1", status: "active", limit: 5 });
    const kinds = claims.map((c) => c.kind).sort();
    expect(kinds).toEqual(["class", "department"]);
  });
});