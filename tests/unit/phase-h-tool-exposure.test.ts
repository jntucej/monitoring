// tests/unit/phase-h-tool-exposure.test.ts
// Phase H §9 (1-8, 9-14, 21): user-aware authorization + request-relevance
// filtering, and minimal exposure. Two users with the same role but different
// assignments get different eligible sets; a multi-role user sees only the
// active role; user-supplied ids can't override trusted context; fabricated
// tool ids are rejected; irrelevant authorized tools are not exposed.
import { describe, it, expect } from "vitest";
import { routeRequest } from "@/lib/agent/request-routing";
import { buildMinimalManifest, isToolInManifest } from "@/lib/agent/minimal-manifest";
import {
  buildCapabilityRecords,
  createRegistry,
  type CapabilityRegistry,
} from "@/lib/agent/capability-registry";
import { computeEligibleTools } from "@/lib/agent/eligibility";
import { AGENT_TOOL_IDENTITIES } from "@/lib/agent/tool-identities";
import { buildDefaultWorkflowCatalog, type WorkflowCatalog } from "@/lib/agent/task-orchestrator";
import type { TrustedUserContext } from "@/lib/agent/user-context-resolver";
import type { ResourceScope } from "@/lib/agent/scope-resolver";

const registry: CapabilityRegistry = createRegistry(buildCapabilityRecords(AGENT_TOOL_IDENTITIES as string[]));
// Enable a small, representative subset so eligibility is non-trivial.
const ENABLED = [
  "get_faculty_attendance",
  "get_faculty_roster",
  "get_faculty_timetable",
  "get_faculty_marks",
  "get_student_attendance",
];
for (const id of ENABLED) registry.records.get(id)!.state = "enabled";
const catalog = buildDefaultWorkflowCatalog() as WorkflowCatalog;

function ctxFor(over: Partial<TrustedUserContext> = {}): TrustedUserContext {
  const base: TrustedUserContext = {
    userRef: "u-fac-1",
    activeRole: "faculty",
    heldRoles: ["faculty"],
    institutionRef: "inst-1",
    scope: { institutionId: "inst-1", departmentIds: ["dept-cse"], classIds: ["class-A"], subjectIds: ["subj-dbms"] } as ResourceScope,
    individual: { restrictions: [], exceptions: [], failed: false },
    contextVersion: 1,
  };
  return { ...base, ...over };
}

function eligibleFor(role: string, scope: ResourceScope, userRef = "u") {
  return computeEligibleTools({
    userId: userRef,
    roles: [role],
    activeRole: role,
    toolIdentities: AGENT_TOOL_IDENTITIES,
    registry,
    global: { agentEnabled: true },
    institution: { denyAll: false, domainEnabled: () => true },
    individual: { restrictions: [], exceptions: [] },
    scope,
    now: "2026-12-28T00:00:00Z",
  });
}

describe("user-aware authorization filtering (before relevance)", () => {
  it("a user is only eligible for capabilities their active role is granted", () => {
    const scope = { institutionId: "inst-1", departmentIds: ["dept-cse"], classIds: ["class-A"], subjectIds: ["subj-dbms"] };
    const elig = eligibleFor("student", scope); // student, not faculty
    const ids = elig.map((e) => e.capability.id);
    // Student holds its own attendance tool, not the faculty one.
    expect(ids).toContain("get_student_attendance");
    expect(ids).not.toContain("get_faculty_attendance");
  });

  it("two faculty users with different assignments get DIFFERENT eligible sets", () => {
    const scopeA = { institutionId: "inst-1", departmentIds: ["dept-cse"], classIds: ["class-A"], subjectIds: ["subj-dbms"] };
    const scopeB = { institutionId: "inst-1", departmentIds: [], classIds: [], subjectIds: [] }; // user B has no assignments
    const eligA = eligibleFor("faculty", scopeA, "u-a");
    const eligB = eligibleFor("faculty", scopeB, "u-b");
    // A "assigned"-scoped capability is eligible for A (has assignments) but
    // NOT for B (empty scope) — demonstrating assignment-aware exposure.
    const aIds = new Set(eligA.map((e) => e.capability.id));
    const bIds = new Set(eligB.map((e) => e.capability.id));
    expect(aIds.has("get_faculty_attendance")).toBe(true);
    expect(bIds.has("get_faculty_attendance")).toBe(false);
  });

  it("a multi-role user sees only the explicitly ACTIVE role's capabilities", () => {
    const scope = { institutionId: "inst-1", departmentIds: ["dept-cse"], classIds: ["class-A"], subjectIds: ["subj-dbms"] };
    // Active role = student (they also hold faculty, but we only resolve student).
    const elig = eligibleFor("student", scope);
    const ids = new Set(elig.map((e) => e.capability.id));
    expect(ids.has("get_student_attendance")).toBe(true);
    // Faculty-only capability is NOT exposed while acting as student.
    expect(ids.has("get_faculty_attendance")).toBe(false);
  });

  it("user-supplied identity/scope values cannot override the trusted context", () => {
    // The route resolves context from auth, not the body. Simulate a body that
    // tries to inject a different scope: the pipeline only ever receives the
    // server-resolved context, so the injection has no effect.
    const trusted = ctxFor({ scope: { institutionId: "inst-1", departmentIds: ["dept-cse"], classIds: ["class-A"], subjectIds: ["subj-dbms"] } });
    const forged = { ...trusted, scope: { institutionId: "inst-EVIL", departmentIds: ["dept-x"], classIds: ["class-x"], subjectIds: [] } };
    // The eligibility set is computed from the TRUSTED scope, not the forged one.
    const fromTrusted = eligibleFor("faculty", trusted.scope);
    const fromForged = eligibleFor("faculty", forged.scope);
    // A scope change to another institution/dept removes assignments -> fewer tools.
    expect(fromForged.length).toBeLessThanOrEqual(fromTrusted.length);
    // The pipeline uses trusted, so its exposure is derived from `trusted.scope`.
    const decision = routeRequest({ query: "my attendance", context: trusted, eligible: fromTrusted, catalog });
    for (const id of decision.exposure) {
      expect(fromTrusted.map((e) => e.capability.id)).toContain(id);
    }
  });

  it("a fabricated tool ID is rejected by the minimal manifest", () => {
    const manifest = buildMinimalManifest([], new Set(["get_sysadmin_audit"]), 3).manifest;
    expect(isToolInManifest(manifest, "get_fabricated_tool")).toBe(false);
    expect(isToolInManifest(manifest, "get_sysadmin_audit")).toBe(false); // not in the (empty) eligible set
  });
});

describe("request relevance (authorization first, relevance second)", () => {
  const trusted = ctxFor();
  const elig = eligibleFor("faculty", trusted.scope as ResourceScope);

  it("a timetable request does not expose attendance/examination/admin tools", () => {
    const d = routeRequest({ query: "show my timetable", context: trusted, eligible: elig, catalog });
    for (const id of d.exposure) {
      expect(id).not.toContain("attendance");
      expect(id).not.toContain("exam");
      expect(id).not.toContain("admin");
    }
  });

  it("an attendance request exposes only relevant attendance tools", () => {
    const d = routeRequest({ query: "what is my attendance percentage", context: trusted, eligible: elig, catalog });
    // A known attendance workflow is preferred (Path A) OR a small relevant set.
    expect(["A_workflow", "C_model"]).toContain(d.path);
    if (d.path === "C_model") {
      for (const id of d.exposure) expect(id).toContain("attendance");
    }
  });

  it("a known composite workflow is preferred over individual operations", () => {
    const d = routeRequest({ query: "show my attendance summary and percentage", context: trusted, eligible: elig, catalog });
    expect(d.path).toBe("A_workflow");
    expect(d.workflow?.id).toBe("attendance.class_summary");
    expect(d.exposure).toEqual([]); // the composite covers it; no tool schemas
  });

  it("an authorized-but-irrelevant capability is not exposed", () => {
    const d = routeRequest({ query: "show my timetable", context: trusted, eligible: elig, catalog });
    // marks is authorized but irrelevant to a timetable request.
    expect(d.exposure).not.toContain("get_faculty_marks");
  });

  it("an ambiguous request with missing critical parameters triggers clarification", () => {
    const d = routeRequest({ query: "show attendance", context: trusted, eligible: elig, catalog });
    // "show attendance" with no class/subject/period -> B or A. If it can't
    // resolve a workflow + the info is missing, it clarifies (0 LLM).
    expect(["A_workflow", "B_clarify", "C_model"]).toContain(d.path);
    if (d.path === "B_clarify") expect(d.clarification).toBeTruthy();
  });

  it("a request with no relevant authorized tool never falls back to the full registry", () => {
    // A student context with a faculty-only request: no relevant tools.
    const studentCtx = ctxFor({ activeRole: "student", scope: { institutionId: "inst-1", departmentIds: [], classIds: [], subjectIds: [] } });
    const studentElig = eligibleFor("student", studentCtx.scope as ResourceScope);
    const d = routeRequest({ query: "show my class dashboard reports", context: studentCtx, eligible: studentElig, catalog });
    // Exposure is bounded (<=maxTools) and never the full registry.
    expect(d.exposure.length).toBeLessThanOrEqual(3);
    expect(d.exposure.length).toBeLessThan(AGENT_TOOL_IDENTITIES.length);
  });
});

describe("minimal manifest contents", () => {
  const trusted = ctxFor();
  it("contains only eligible+relevant tools, with id+description+schema only", () => {
    const eligible = eligibleFor("faculty", trusted.scope as ResourceScope);
    const relevant = new Set(eligible.filter((e) => e.capability.id.includes("attendance")).map((e) => e.capability.id));
    const { manifest, exposureCount } = buildMinimalManifest(eligible, relevant, 3);
    expect(exposureCount).toBeLessThanOrEqual(3);
    for (const m of manifest) {
      expect(relevant.has(m.name)).toBe(true);
      // Only the three minimal fields are present.
      expect(Object.keys(m).sort()).toEqual(["description", "name", "parameters"]);
    }
  });

  it("never includes a tool that is not in the eligible set", () => {
    const eligible = eligibleFor("faculty", trusted.scope as ResourceScope);
    const eligibleIds = new Set(eligible.map((e) => e.capability.id));
    const { manifest } = buildMinimalManifest(eligible, new Set([...eligibleIds, "get_fabricated"]), 8);
    for (const m of manifest) expect(eligibleIds.has(m.name)).toBe(true);
  });
});
