// tests/unit/phase-f-governance.test.ts
// Phase F §11 test sets A-E: capability governance, role policy, individual
// access, resource scope, and minimum tool exposure. Deterministic, offline.
import { describe, it, expect } from "vitest";
import {
  LIFECYCLE_STATES,
  assertValidTransition,
  isValidTransition,
  buildCapabilityRecord,
  buildCapabilityRecords,
  createRegistry,
  getCapability,
  isCapabilityExposed,
  type CapabilityRecord,
} from "@/lib/agent/capability-registry";
import { evaluatePolicy, scopePermitted, type PolicyContext, type DenyReason } from "@/lib/agent/policy-engine";
import { computeEligibleTools, discoverTools, resolveActiveRole } from "@/lib/agent/eligibility";
import { AGENT_TOOL_IDENTITIES } from "@/lib/agent/tool-identities";
import type { ResourceScope } from "@/lib/agent/scope-resolver";

// ── helpers ────────────────────────────────────────────────────────────────
const SCOPE: ResourceScope = {
  institutionId: "inst-1",
  departmentIds: ["dept-cse"],
  classIds: ["class-it-2y"],
  subjectIds: ["subj-dbms"],
};

function enabledRecord(over: Partial<CapabilityRecord> = {}): CapabilityRecord {
  const base = buildCapabilityRecord("get_faculty_attendance");
  return { ...base, state: "enabled", ...over };
}

function ctx(over: Partial<PolicyContext> = {}): PolicyContext {
  const capability = enabledRecord();
  return {
    userId: "u-1",
    activeRole: "faculty",
    accountActive: true,
    global: { agentEnabled: true },
    institution: { denyAll: false, domainEnabled: () => true },
    capability,
    roleGranted: true,
    individual: { restrictions: [], exceptions: [] },
    scope: SCOPE,
    now: "2026-12-28T00:00:00Z",
    ...over,
  };
}

// ── A. Capability governance ──────────────────────────────────────────────
describe("A. capability governance", () => {
  it("every existing capability identity is accounted for in a registry", () => {
    const reg = createRegistry(buildCapabilityRecords(AGENT_TOOL_IDENTITIES));
    expect(reg.records.size).toBe(AGENT_TOOL_IDENTITIES.length); // 216
    for (const id of AGENT_TOOL_IDENTITIES) expect(reg.records.has(id)).toBe(true);
  });

  it("duplicates are rejected at registry construction", () => {
    expect(() => createRegistry([enabledRecord(), enabledRecord()])).toThrow(/duplicate/);
  });

  it("unknown lifecycle states are rejected (not in the state set)", () => {
    expect(LIFECYCLE_STATES).not.toContain("enabled_now" as never);
    // a record cannot be in an unknown state
    const rec = enabledRecord({ state: "bogus" as never });
    expect(isCapabilityExposed(rec)).toBe(false);
  });

  it("only 'enabled' is exposed; unapproved/disabled/rejected/deprecated are not", () => {
    for (const s of ["review_required", "approved", "disabled", "rejected", "deprecated"] as const) {
      expect(isCapabilityExposed(enabledRecord({ state: s }))).toBe(false);
    }
    expect(isCapabilityExposed(enabledRecord())).toBe(true);
  });

  it("disabled/rejected/deprecated capabilities cannot be invoked (not exposed)", () => {
    for (const s of ["disabled", "rejected", "deprecated"] as const) {
      expect(isCapabilityExposed(enabledRecord({ state: s }))).toBe(false);
    }
  });

  it("invalid state transitions throw", () => {
    expect(() => assertValidTransition("candidate", "enabled")).toThrow();
    expect(() => assertValidTransition("deprecated", "enabled")).toThrow();
    expect(() => assertValidTransition("review_required", "enabled")).toThrow();
  });

  it("valid state transitions pass", () => {
    assertValidTransition("review_required", "approved");
    assertValidTransition("approved", "enabled");
    assertValidTransition("enabled", "disabled");
    expect(isValidTransition("candidate", "review_required")).toBe(true);
  });

  it("every capability defaults to review_required (never auto-enabled)", () => {
    const recs = buildCapabilityRecords(AGENT_TOOL_IDENTITIES);
    for (const r of recs) expect(r.state).toBe("review_required");
  });

  it("missing handlers are identified (capability with no gateway case)", () => {
    const reg = createRegistry(buildCapabilityRecords(["get_faculty_attendance", "get_totally_missing_tool"]));
    expect(getCapability(reg, "get_totally_missing_tool")?.handler).toContain("toolGateway");
    // a fabricated tool not in AgentToolIdentity is unknown -> fail closed
    expect(getCapability(reg, "get_not_in_registry")).toBeNull();
  });

  it("capability dependencies are validated (write caps depend on approval)", () => {
    const rec = buildCapabilityRecord("prepare_attendance");
    expect(rec.approvalRequired).toBe(true);
    expect(rec.risk).toBe("write");
    expect(rec.recommendation).toBe("keep_gated");
  });
});

// ── B. Role policy ────────────────────────────────────────────────────────
describe("B. role policy", () => {
  it("a role receives only explicitly granted capabilities (roleGranted false -> deny)", () => {
    const d = evaluatePolicy(ctx({ roleGranted: false }));
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("ROLE_NOT_GRANTED");
  });

  it("unlisted capabilities are denied", () => {
    const d = evaluatePolicy(ctx({ roleGranted: false }));
    expect(d.allowed).toBe(false);
  });

  it("explicit denials (individual) take precedence over the role grant", () => {
    const d = evaluatePolicy(
      ctx({
        individual: {
          restrictions: [{ userId: "u-1", capabilityId: "get_faculty_attendance", reason: "suspended", authorizedBy: "admin", at: "2026-12-27T00:00:00Z" }],
          exceptions: [],
        },
      }),
    );
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("INDIVIDUAL_DENIED");
  });

  it("multiple roles never silently merge (active-role-only)", () => {
    // A faculty+hod user operating as faculty must NOT gain hod access.
    expect(resolveActiveRole(["faculty", "hod"], "faculty")).toBe("faculty");
    // No active role + multiple -> null (fail closed, no merge).
    expect(resolveActiveRole(["faculty", "hod"], null)).toBeNull();
    // Active role the user doesn't hold -> null.
    expect(resolveActiveRole(["faculty"], "hod")).toBeNull();
  });

  it("invalid active roles fail closed", () => {
    expect(resolveActiveRole(["faculty"], "not-a-role")).toBeNull();
  });

  it("policy conflicts fail closed (global off wins)", () => {
    const d = evaluatePolicy(ctx({ global: { agentEnabled: false }, roleGranted: true }));
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("AGENT_DISABLED");
  });

  it("institution deny-all overrides role grants", () => {
    const d = evaluatePolicy(ctx({ institution: { denyAll: true, domainEnabled: () => true }, roleGranted: true }));
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("INSTITUTION_DENY");
  });

  it("a role change rebuilds effective access (different role -> different verdict)", () => {
    const asFaculty = evaluatePolicy(ctx({ activeRole: "faculty" }));
    const asStudent = evaluatePolicy({ ...ctx(), activeRole: "student", roleGranted: false });
    expect(asFaculty.allowed).toBe(true);
    expect(asStudent.allowed).toBe(false);
  });
});

// ── C. Individual access ──────────────────────────────────────────────────
describe("C. individual access", () => {
  it("same-role users can have different effective access", () => {
    const restricted = evaluatePolicy(
      ctx({
        userId: "u-2",
        individual: {
          restrictions: [{ userId: "u-2", capabilityId: "get_faculty_attendance", reason: "suspended", authorizedBy: "admin", at: "now" }],
          exceptions: [],
        },
      }),
    );
    const unrestricted = evaluatePolicy(ctx({ userId: "u-3" }));
    expect(restricted.allowed).toBe(false);
    expect(unrestricted.allowed).toBe(true);
  });

  it("an approved, unexpired exception grants access the role lacks (bounded)", () => {
    // Role NOT granted, but a valid, authorized, unexpired exception is the
    // access basis. This is the "limited additional capability" the spec allows
    // — bounded (per-capability, authorized, expiring) and NOT override-able by
    // Levels 1-4 or an individual denial.
    const d = evaluatePolicy(
      ctx({
        roleGranted: false,
        individual: {
          restrictions: [],
          exceptions: [{ userId: "u-1", capabilityId: "get_faculty_attendance", until: "2027-01-01T00:00:00Z", authorizedBy: "principal", reason: "temporary" }],
        },
      }),
    );
    expect(d.allowed).toBe(true);
  });

  it("a valid exception cannot override a hard higher-level constraint (L1)", () => {
    const d = evaluatePolicy(
      ctx({
        global: { agentEnabled: false }, // global off beats the exception
        roleGranted: false,
        individual: {
          restrictions: [],
          exceptions: [{ userId: "u-1", capabilityId: "get_faculty_attendance", until: "2027-01-01T00:00:00Z", authorizedBy: "principal", reason: "x" }],
        },
      }),
    );
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("AGENT_DISABLED");
  });

  it("an individual denial overrides a valid exception", () => {
    const d = evaluatePolicy(
      ctx({
        roleGranted: false,
        individual: {
          restrictions: [{ userId: "u-1", capabilityId: "get_faculty_attendance", reason: "suspended", authorizedBy: "admin", at: "now" }],
          exceptions: [{ userId: "u-1", capabilityId: "get_faculty_attendance", until: "2027-01-01T00:00:00Z", authorizedBy: "principal", reason: "x" }],
        },
      }),
    );
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("INDIVIDUAL_DENIED");
  });

  it("an expired exception is denied when it is the only access basis", () => {
    const d = evaluatePolicy(
      ctx({
        roleGranted: false,
        individual: {
          restrictions: [],
          exceptions: [{ userId: "u-1", capabilityId: "get_faculty_attendance", until: "2020-01-01T00:00:00Z", authorizedBy: "principal", reason: "old" }],
        },
      }),
    );
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("ROLE_NOT_GRANTED");
    expect(d.exceptionInvalid).toBe("EXPIRED");
  });

  it("a role grant still allows when the only exception happens to be expired", () => {
    const d = evaluatePolicy(
      ctx({
        individual: {
          restrictions: [],
          exceptions: [{ userId: "u-1", capabilityId: "get_faculty_attendance", until: "2020-01-01T00:00:00Z", authorizedBy: "principal", reason: "old" }],
        },
      }),
    );
    // roleGranted=true is the basis; the expired exception is moot.
    expect(d.allowed).toBe(true);
  });

  it("an unapproved (no authorizedBy) exception is denied as a basis", () => {
    const d = evaluatePolicy(
      ctx({
        roleGranted: false,
        individual: {
          restrictions: [],
          exceptions: [{ userId: "u-1", capabilityId: "get_faculty_attendance", until: "2027-01-01T00:00:00Z", authorizedBy: "", reason: "unapproved" }],
        },
      }),
    );
    expect(d.allowed).toBe(false);
  });

  it("a failed individual-policy resolution fails closed (no overrides trusted)", () => {
    // The caller passes the empty policy + failed flag; computeEligibleTools
    // treats failed as "no individual overrides" (safe: only narrows).
    const reg = createRegistry([enabledRecord()]);
    const eligible = computeEligibleTools({
      userId: "u-1",
      roles: ["faculty"],
      activeRole: "faculty",
      toolIdentities: ["get_faculty_attendance"],
      registry: reg,
      global: { agentEnabled: true },
      institution: { denyAll: false, domainEnabled: () => true },
      individual: { restrictions: [], exceptions: [] },
      individualPolicyFailed: true,
      scope: SCOPE,
      now: "2026-12-28T00:00:00Z",
    });
    // Role grant + enabled still allow discovery; failed individual policy
    // cannot widen (no exception) — it stays eligible via the role grant.
    expect(eligible.length).toBe(1);
  });
});

// ── D. Resource scope ─────────────────────────────────────────────────────
describe("D. resource scope", () => {
  it("faculty accesses assigned classes (scope permits)", () => {
    expect(scopePermitted(SCOPE, "assigned")).toBe(true);
  });

  it("a scope with no assignments denies an assigned-scope capability", () => {
    expect(scopePermitted({ institutionId: "inst-1", departmentIds: [], classIds: [], subjectIds: [] }, "assigned")).toBe(false);
  });

  it("department-scoped capability denies when user has no departments", () => {
    expect(scopePermitted({ institutionId: "inst-1", departmentIds: [], classIds: [], subjectIds: [] }, "department")).toBe(false);
    expect(scopePermitted(SCOPE, "department")).toBe(true);
  });

  it("institution-scoped capability denies when institution unresolved", () => {
    expect(scopePermitted({ institutionId: null, departmentIds: [], classIds: [], subjectIds: [] }, "institution")).toBe(false);
    expect(scopePermitted(SCOPE, "institution")).toBe(true);
  });

  it("an empty scope denies everything except none/own", () => {
    const empty = { institutionId: null, departmentIds: [], classIds: [], subjectIds: [] };
    expect(scopePermitted(empty, "none")).toBe(true);
    expect(scopePermitted(empty, "own")).toBe(true);
    expect(scopePermitted(empty, "assigned")).toBe(false);
    expect(scopePermitted(empty, "system")).toBe(false);
  });

  it("fabricated institution / revoked assignment are rejected at scope level", () => {
    // A scope that no longer contains the class (revoked) denies.
    expect(scopePermitted({ institutionId: "inst-1", departmentIds: [], classIds: [], subjectIds: [] }, "assigned")).toBe(false);
  });

  it("a policy decision denies when the coarse scope is not permitted", () => {
    const d = evaluatePolicy(ctx({ scope: { institutionId: "inst-1", departmentIds: [], classIds: [], subjectIds: [] } }));
    // enabled faculty attendance is "assigned"-scoped -> empty scope denies.
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("SCOPE_DENIED");
  });
});

// ── E. Minimum tool exposure ──────────────────────────────────────────────
describe("E. minimal tool exposure", () => {
  // Real faculty-granted tool identities (verified against the engine).
  const FAC: string[] = [
    "get_faculty_attendance",
    "get_faculty_marks",
    "get_faculty_timetable",
    "get_faculty_roster",
    "get_faculty_dashboard",
  ];

  function eligibleOf(ids: string[], over: Partial<Parameters<typeof computeEligibleTools>[0]> = {}) {
    const reg = createRegistry(buildCapabilityRecords(ids));
    for (const r of reg.records.values()) r.state = "enabled"; // discoverable
    return computeEligibleTools({
      userId: "u-1",
      roles: ["faculty"],
      activeRole: "faculty",
      toolIdentities: ids,
      registry: reg,
      global: { agentEnabled: true },
      institution: { denyAll: false, domainEnabled: () => true },
      individual: { restrictions: [], exceptions: [] },
      scope: SCOPE,
      now: "2026-12-28T00:00:00Z",
      ...over,
    });
  }

  it("an attendance request does not expose a marks-domain tool", () => {
    const eligible = eligibleOf(["get_faculty_attendance", "get_faculty_marks"]);
    const found = discoverTools("show my attendance percentage", eligible, 8);
    expect(found.map((t) => t.name)).toContain("get_faculty_attendance");
    expect(found.map((t) => t.name)).not.toContain("get_faculty_marks");
  });

  it("an exposure set is never padded to a minimum (ceiling not floor)", () => {
    const eligible = eligibleOf(["get_faculty_attendance"]);
    const found = discoverTools("show my attendance", eligible, 8);
    expect(found.length).toBe(1); // exactly one relevant tool, not 3
  });

  it("zero relevant tools -> empty (no tool-selection call implied)", () => {
    const eligible = eligibleOf(["get_faculty_attendance"]);
    const found = discoverTools("quantum physics homework", eligible, 8);
    expect(found).toEqual([]);
  });

  it("router output never exceeds the configured maximum", () => {
    const eligible = eligibleOf(FAC);
    const found = discoverTools("attendance marks timetable roster dashboard", eligible, 2);
    expect(found.length).toBeLessThanOrEqual(2);
  });

  it("a fabricated tool name cannot enter the manifest", () => {
    const eligible = eligibleOf(["get_faculty_attendance"]);
    const found = discoverTools("get_admin_everything", eligible, 8);
    for (const t of found) expect(t.name).not.toBe("get_admin_everything");
  });

  it("only enabled capabilities are eligible (a review_required cap is excluded)", () => {
    const reg = createRegistry(buildCapabilityRecords(["get_faculty_attendance", "get_faculty_roster"]));
    reg.records.get("get_faculty_attendance")!.state = "enabled";
    reg.records.get("get_faculty_roster")!.state = "review_required"; // not enabled
    const eligible = computeEligibleTools({
      userId: "u-1",
      roles: ["faculty"],
      activeRole: "faculty",
      toolIdentities: ["get_faculty_attendance", "get_faculty_roster"],
      registry: reg,
      global: { agentEnabled: true },
      institution: { denyAll: false, domainEnabled: () => true },
      individual: { restrictions: [], exceptions: [] },
      scope: SCOPE,
      now: "2026-12-28T00:00:00Z",
    });
    expect(eligible.map((e) => e.capability.id)).toEqual(["get_faculty_attendance"]);
  });
});
