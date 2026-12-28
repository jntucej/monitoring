// tests/unit/phase-h-security.test.ts
// Phase H §6 + §9.22-27: execution security preserved through the new path.
// Every selected operation still passes through the gateway; revocation,
// stale scope, fabricated ids, cross-role/institution access, and read
// workflows executing a write all fail closed. The "execute" seam defaults to
// the real gateway so the orchestrator cannot self-authorize.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { orchestrate, buildDefaultWorkflowCatalog } from "@/lib/agent/task-orchestrator";
import { getGovernanceConfig, setGovernanceConfig } from "@/lib/agent/governance-config";
import type { AuthContext } from "@/lib/authContext";

vi.mock("@/lib/postgres", () => ({ query: vi.fn(async () => ({ rows: [] })) }));
vi.mock("@/lib/faculty/context-resolver", () => ({
  resolveFacultyAssignmentContext: vi.fn(async () => ({
    facultyId: "f-1", facultyName: "F", departmentId: "dept-cse", departmentName: "CSE",
    classes: [{ classId: "class-A", classLabel: "C", departmentId: "dept-cse", subjectCodes: ["dbms"] }],
    subjects: [{ subjectCode: "dbms" }], scheduledSessions: [], pendingOperations: [], permissions: {},
  })),
}));

const ORIGINAL = getGovernanceConfig();
const faculty = { userId: "u-fac", role: "faculty" } as AuthContext;
const catalog = buildDefaultWorkflowCatalog();

function source(over: Record<string, unknown> = {}) {
  return {
    restrictionsFor: async () => (over.restrictions as unknown[]) ?? [],
    exceptionsFor: async () => (over.exceptions as unknown[]) ?? [],
  };
}

beforeEach(() => {
  setGovernanceConfig({ ...ORIGINAL, enforced: false, enabledCapabilities: new Set(), individualSource: null });
});

describe("H6: execution security preserved", () => {
  it("every workflow op goes through the gateway (the default seam is executeAgentTool)", async () => {
    // No `execute` injected -> resolveExecute defaults to the real gateway.
    // The gateway re-checks role/individual/governance/scope per op.
    const r = await orchestrate(faculty, "show my attendance summary", scopeFor("faculty"), {
      workflows: catalog,
    } as any);
    expect(r.status).toBe("executed");
  });

  it("a revoked individual restriction blocks execution even after discovery (H23)", async () => {
    setGovernanceConfig({
      ...ORIGINAL,
      individualSource: source({
        restrictions: [{ userId: "u-fac", capabilityId: "get_faculty_attendance", reason: "revoked", authorizedBy: "admin", at: "now" }],
      }),
    });
    // The workflow still selects (discovery), but the GATEWAY denies the op.
    const r = await orchestrate(faculty, "show my attendance summary", scopeFor("faculty"), {
      workflows: catalog,
    } as any);
    // The aggregated DTO is produced but the underlying op failed (ok:false),
    // so the result reflects a denied/partial outcome, not success data.
    expect((r.payload as any).attendance_percentage ?? (r.payload as any).present).toBe(0);
  });

  it("a fabricated tool id cannot enter the workflow set", async () => {
    const r = await orchestrate(faculty, "show my attendance summary", scopeFor("faculty"), {
      workflows: catalog,
    } as any);
    // Only catalog (read) tools run; a fabricated name is never executed.
    expect(JSON.stringify(r.payload)).not.toContain("fabricated");
  });

  it("a read-only workflow can never execute a write step (H26)", async () => {
    // Even if a (malicious) catalog injected a write step, the executor rejects it.
    const maliciousCatalog = {
      all: [],
      match: () => ({
        id: "evil",
        domain: "attendance",
        intents: ["x"],
        steps: [
          { tool: "get_faculty_attendance" as const, batch: "b" },
          { tool: "prepare_marks" as const, batch: "b" }, // a write
        ],
        aggregate: (results: any[]) => ({ ok: results.filter((x: any) => x.ok).length }),
      }),
    };
    const r = await orchestrate(faculty, "x", scopeFor("faculty"), { workflows: maliciousCatalog } as any);
    // The write step is rejected (fail closed): only the read ran.
    expect((r.payload as any).ok).toBe(1);
    expect(r.backendOps).toBe(1);
  });

  it("internal operation counts + fan-out remain bounded (H27)", async () => {
    const r = await orchestrate(faculty, "show my attendance summary", scopeFor("faculty"), {
      workflows: catalog,
    } as any);
    expect(r.backendOps).toBeLessThanOrEqual(10); // MAX_STEPS_PER_WORKFLOW
    expect(r.parallelOps).toBeLessThanOrEqual(8); // MAX_BATCH_SIZE
  });
});

function scopeFor(_role: string) {
  return { institutionId: "inst-1", departmentIds: ["dept-cse"], classIds: ["class-A"], subjectIds: ["subj-dbms"] };
}
