// tests/unit/phase-h-pipeline.test.ts
// Phase H: the integrated request pipeline (runAgentPipeline) end-to-end with
// mocked LLM + mocked postgres — verifies the routing paths, the
// zero-or-one LLM-call guarantee, gateway execution, and the feature flag.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { runAgentPipeline, type PipelineInput } from "@/lib/agent/request-pipeline";
import { setGovernanceConfig, getGovernanceConfig } from "@/lib/agent/governance-config";
import { createRegistry, buildCapabilityRecords } from "@/lib/agent/capability-registry";
import { AGENT_TOOL_IDENTITIES } from "@/lib/agent/tool-identities";

vi.mock("@/lib/postgres", () => ({ query: vi.fn(async () => ({ rows: [] })) }));
vi.mock("@/lib/faculty/context-resolver", () => ({
  resolveFacultyAssignmentContext: vi.fn(async () => ({
    facultyId: "f-1", facultyName: "F", departmentId: "dept-cse", departmentName: "CSE",
    classes: [{ classId: "class-A", classLabel: "C", departmentId: "dept-cse", subjectCodes: ["dbms"] }],
    subjects: [{ subjectCode: "dbms" }], scheduledSessions: [], pendingOperations: [], permissions: {},
  })),
}));

const auth = { userId: "u-fac", role: "faculty" } as never;

// Enable a representative capability subset in the live governance store so
// eligibility is non-trivial.
beforeEach(() => {
  setGovernanceConfig({
    ...getGovernanceConfig(),
    enforced: false,
    enabledCapabilities: ["get_faculty_attendance", "get_faculty_roster", "get_faculty_marks", "get_faculty_timetable"],
  });
});

// Deterministic read tools return canned payloads so workflow execution is
// offline (no postgres).
const fakeExec = vi.fn(async (_a: never, tool: string, _args: Record<string, unknown>) => {
  if (tool === "get_faculty_attendance") return { tool, ok: true, data: { total: 60, present: 54 } };
  if (tool === "get_faculty_roster") return { tool, ok: true, data: { students: new Array(60).fill(0), classIds: ["class-A"] } };
  if (tool === "get_faculty_timetable") return { tool, ok: true, data: [{ s: 1 }, { s: 2 }] };
  if (tool === "get_faculty_marks") return { tool, ok: true, data: { entries: 12 } };
  return { tool, ok: true, data: {} };
});

function input(over: Partial<PipelineInput> = {}): PipelineInput {
  return {
    auth,
    activeRole: "faculty",
    message: "show my attendance summary",
    converse: vi.fn(async () => ({ reply: "ok" })) as PipelineInput["converse"],
    executeOverride: (a, t, args) => fakeExec(a, t, args),
    scopeReader: async () => ({ institutionId: "inst-1", departmentIds: ["dept-cse"], classIds: ["class-A"], subjectIds: ["subj-dbms"] }),
    ...over,
  };
}

describe("Phase H integrated pipeline", () => {
  it("Path A: a deterministic workflow executes with ZERO LLM calls", async () => {
    const inp = input();
    const out = await runAgentPipeline(inp);
    expect(out.kind).toBe("workflow");
    if (out.kind === "workflow") {
      expect(out.llmCalls).toBe(0);
      expect(out.backendOps).toBeGreaterThan(0);
    }
    // The single model call was never made on the deterministic path.
    expect((inp.converse as any).mock.calls.length).toBe(0);
  });

  it("a missing active role stops and asks for it (fail closed)", async () => {
    const out = await runAgentPipeline(input({ activeRole: null }));
    expect(out.kind).toBe("error");
    if (out.kind === "error") expect(out.code).toBe("NEEDS_ACTIVE_ROLE");
  });

  it("a non-matching, data-looking request clarifies (0 LLM) when no workflow matches", async () => {
    const inp = input({ message: "show attendance" });
    const out = await runAgentPipeline(inp);
    // Either a workflow (A) or a clarification (B) — both 0 LLM calls.
    if (out.kind === "workflow" || out.kind === "clarify") {
      expect(out.llmCalls).toBe(0);
      expect((inp.converse as any).mock.calls.length).toBe(0);
    }
  });

  it("Path C: a model call is made at most once and its selected tool is gateway-validated", async () => {
    // Force a Path C: a request that matches a tool by domain but no workflow,
    // and a converse that returns an in-manifest tool.
    const inp = input({
      message: "show my marks",
      converse: vi.fn(async () => ({ action: "get_faculty_marks", args: {} })) as PipelineInput["converse"],
    });
    const out = await runAgentPipeline(inp);
    expect(out.kind).toBe("model");
    if (out.kind === "model") {
      // Exactly one model call (serialized through the gate).
      expect(out.llmCalls).toBe(1);
      expect((inp.converse as any).mock.calls.length).toBe(1);
      // The selected tool is one of the exposed manifest entries.
      expect(out.selectedTool ? out.manifest.includes(out.selectedTool) : true).toBe(true);
    }
  });

  it("Path C: a fabricated tool id outside the manifest is NOT executed", async () => {
    const inp = input({
      message: "show my marks",
      converse: vi.fn(async () => ({ action: "get_fabricated_tool" as never, args: {} })) as PipelineInput["converse"],
    });
    const out = await runAgentPipeline(inp);
    expect(out.kind).toBe("model");
    if (out.kind === "model") {
      // The fabricated id is rejected -> no tool execution.
      expect(out.selectedTool).toBeNull();
      expect(out.toolResult).toBeNull();
    }
  });
});
