// tests/unit/phase-f-gateway-individual.test.ts
// Phase F §10 (H1/H2 repairs): the individual-policy layer is enforced at the
// GATEWAY execution boundary, not only at discovery.
//  - a valid individual exception is a legitimate execution basis (H1).
//  - an individual restriction denies even a role-granted capability (H2).
//  - an unresolvable individual policy fails closed.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { getGovernanceConfig, setGovernanceConfig } from "@/lib/agent/governance-config";
import type { IndividualPolicySource } from "@/lib/agent/individual-policy";

vi.mock("@/lib/agent/scope-resolver", async () => {
  const actual = await vi.importActual<object>("@/lib/agent/scope-resolver");
  return {
    ...actual,
    resolveResourceScope: vi.fn(async () => ({
      institutionId: "inst-1",
      departmentIds: ["dept-cse"],
      classIds: ["class-it-2y"],
      subjectIds: ["subj-dbms"],
    })),
  };
});

vi.mock("@/lib/postgres", () => ({ query: vi.fn(async () => ({ rows: [] })) }));
vi.mock("@/lib/faculty/context-resolver", () => ({
  resolveFacultyAssignmentContext: vi.fn(async () => ({
    facultyId: "f-1", facultyName: "F", departmentId: "dept-cse", departmentName: "CSE",
    classes: [{ classId: "class-it-2y", classLabel: "IT 2Y", departmentId: "dept-cse", subjectCodes: ["dbms"] }],
    subjects: [{ subjectCode: "dbms" }], scheduledSessions: [], pendingOperations: [], permissions: {},
  })),
}));

import { executeAgentTool } from "@/lib/agent/toolGateway";
import type { AuthContext } from "@/lib/authContext";

const ORIGINAL = getGovernanceConfig();
const student = { userId: "u-stu", role: "student" } as AuthContext;

function source(over: Partial<IndividualPolicySource> = {}): IndividualPolicySource {
  return {
    restrictionsFor: async () => over.restrictions ?? [],
    exceptionsFor: async () => over.exceptions ?? [],
  } as unknown as IndividualPolicySource;
}

beforeEach(() => {
  setGovernanceConfig({ ...ORIGINAL, enforced: false, enabledCapabilities: new Set(), individualSource: null });
});

describe("gateway individual-policy enforcement (H1/H2)", () => {
  it("H1: a valid individual exception enables execution of a role-ungranted tool", async () => {
    const ex = { userId: "u-stu", capabilityId: "get_faculty_timetable", until: "2027-01-01T00:00:00Z", authorizedBy: "principal", reason: "temp" };
    setGovernanceConfig({ ...ORIGINAL, individualSource: source({ exceptions: [ex] }) });
    // get_faculty_timetable is NOT a student role grant, but the exception is.
    const result = await executeAgentTool(student, "get_faculty_timetable", {});
    expect(result.ok).toBe(true);
  });

  it("an expired exception does NOT enable execution (role gate still denies)", async () => {
    const ex = { userId: "u-stu", capabilityId: "get_faculty_timetable", until: "2020-01-01T00:00:00Z", authorizedBy: "principal", reason: "old" };
    setGovernanceConfig({ ...ORIGINAL, individualSource: source({ exceptions: [ex] }) });
    const result = await executeAgentTool(student, "get_faculty_timetable", {});
    expect(result.ok).toBe(false);
    expect(result.data).toMatchObject({ error: "FORBIDDEN" });
  });

  it("H2: an individual restriction denies a ROLE-GRANTED capability", async () => {
    const restriction = { userId: "u-stu", capabilityId: "get_student_attendance", reason: "suspended", authorizedBy: "admin", at: "now" };
    setGovernanceConfig({ ...ORIGINAL, individualSource: source({ restrictions: [restriction] }) });
    const result = await executeAgentTool(student, "get_student_attendance", {});
    expect(result.ok).toBe(false);
    expect(result.data).toMatchObject({ error: "INDIVIDUAL_DENIED" });
  });

  it("a global individual restriction (no capabilityId) denies all tools", async () => {
    const restriction = { userId: "u-stu", capabilityId: undefined, reason: "account suspended", authorizedBy: "admin", at: "now" };
    setGovernanceConfig({ ...ORIGINAL, individualSource: source({ restrictions: [restriction] }) });
    const result = await executeAgentTool(student, "get_student_attendance", {});
    expect(result.data).toMatchObject({ error: "INDIVIDUAL_DENIED" });
  });

  it("an unresolvable individual policy fails closed (deny)", async () => {
    const broken: IndividualPolicySource = {
      restrictionsFor: async () => { throw new Error("db down"); },
      exceptionsFor: async () => [],
    };
    setGovernanceConfig({ ...ORIGINAL, individualSource: broken });
    // A role-granted tool that would normally pass — must now be denied.
    const result = await executeAgentTool({ userId: "u-faculty", role: "faculty" } as AuthContext, "get_faculty_attendance", {});
    expect(result.ok).toBe(false);
    expect(result.data).toMatchObject({ error: "FORBIDDEN" });
  });

  it("when no individual source is configured, Phase E behavior is unchanged (role gate only)", async () => {
    setGovernanceConfig({ ...ORIGINAL, individualSource: null });
    const result = await executeAgentTool(student, "get_student_attendance", {});
    // student is granted get_student_attendance; no individual layer -> passes.
    expect(result.ok).toBe(true);
  });
});
