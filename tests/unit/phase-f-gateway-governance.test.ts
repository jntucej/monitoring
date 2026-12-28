// tests/unit/phase-f-gateway-governance.test.ts
// Phase F §10: execution security — governance lifecycle + individual policy
// enforced at the GATEWAY (independent of any manifest). Verifies the
// activation-flag semantics: compat mode preserves Phase E behavior; enforced
// mode blocks non-enabled capabilities on direct gateway calls.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { getGovernanceConfig, setGovernanceConfig } from "@/lib/agent/governance-config";

// Mock scope resolution so the gateway scope check is deterministic offline.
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

vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async () => ({ rows: [] })),
}));

// The tool body resolves faculty context from postgres; give it a valid
// context so "executes" assertions are positive, not "threw on empty data".
vi.mock("@/lib/faculty/context-resolver", () => ({
  resolveFacultyAssignmentContext: vi.fn(async () => ({
    facultyId: "f-1",
    facultyName: "Test Faculty",
    departmentId: "dept-cse",
    departmentName: "CSE",
    classes: [{ classId: "class-it-2y", classLabel: "IT 2Y", departmentId: "dept-cse", subjectCodes: ["dbms"] }],
    subjects: [{ subjectCode: "dbms" }],
    scheduledSessions: [],
    pendingOperations: [],
    permissions: {},
  })),
}));

import { executeAgentTool } from "@/lib/agent/toolGateway";
import type { AuthContext } from "@/lib/authContext";

const faculty = { userId: "u-faculty", role: "faculty" } as AuthContext;

const ORIGINAL = getGovernanceConfig();

beforeEach(() => setGovernanceConfig({ ...ORIGINAL, enforced: false, enabledCapabilities: new Set() }));

describe("F6: gateway governance enforcement", () => {
  it("compat mode (default): review_required capabilities still execute (Phase E behavior preserved)", async () => {
    setGovernanceConfig({ enforced: false, enabledCapabilities: new Set() });
    const result = await executeAgentTool(faculty, "get_faculty_context", {});
    // Not a SCOPE/GOVERNANCE denial.
    expect(result.data).not.toMatchObject({ error: "GOVERNANCE_DENIED" });
    expect(result.data).not.toMatchObject({ error: "SCOPE_DENIED" });
  });

  it("enforced mode: a non-enabled capability is denied on a DIRECT gateway call", async () => {
    setGovernanceConfig({ enforced: true, enabledCapabilities: new Set() });
    const result = await executeAgentTool(faculty, "get_faculty_context", {});
    expect(result.ok).toBe(false);
    expect(result.data).toMatchObject({ error: "GOVERNANCE_DENIED" });
  });

  it("enforced mode: an enabled capability still executes", async () => {
    setGovernanceConfig({
      enforced: true,
      enabledCapabilities: new Set(["get_faculty_context"]),
      individualSource: null,
    });
    const result = await executeAgentTool(faculty, "get_faculty_context", {});
    expect(result.data).not.toMatchObject({ error: "GOVERNANCE_DENIED" });
  });

  it("role gate still precedes governance (a non-granted tool is FORBIDDEN, not governance-denied)", async () => {
    setGovernanceConfig({ enforced: true, enabledCapabilities: new Set(["get_faculty_context"]) });
    const result = await executeAgentTool(faculty, "get_sysadmin_audit", {});
    expect(result.data).toMatchObject({ error: "FORBIDDEN" });
  });

  it("unknown tool names remain fail-closed at the role gate (no new open path)", async () => {
    setGovernanceConfig({ enforced: true, enabledCapabilities: new Set() });
    const result = await executeAgentTool(faculty, "fabricated_tool_xyz" as never, {});
    expect(result.ok).toBe(false);
    expect(result.data).toMatchObject({ error: "FORBIDDEN" });
  });

  it("scope denial still precedes governance for out-of-scope resource claims", async () => {
    setGovernanceConfig({ enforced: true, enabledCapabilities: new Set(["get_faculty_attendance"]) });
    const result = await executeAgentTool(faculty, "get_faculty_attendance", { classId: "class-other" });
    expect(result.data).toMatchObject({ error: "SCOPE_DENIED" });
  });
});
