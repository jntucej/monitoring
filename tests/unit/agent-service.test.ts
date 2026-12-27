import { describe, it, expect, vi } from "vitest";
import {
  executeAgentRequest,
  type AgentServiceDeps,
  type AgentServiceInput,
} from "@/lib/agent/agent-service";
import type { ToolAction } from "../../model-runtime/schemas/m1";

function deps(over: Partial<AgentServiceDeps> = {}): AgentServiceDeps {
  return {
    runPipeline: vi.fn(async () => ({
      status: "tool_selected" as const,
      tools: [],
      reply: null,
      action: { action: "get_faculty_attendance", parameters: {} } as ToolAction,
    })),
    // Permissive scope for gateway/audit-focused tests; scope enforcement has
    // its own dedicated suite (agent-scope-enforcement.test.ts).
    resolveScope: vi.fn(async () => ({
      institutionId: "inst-1",
      departmentIds: ["dept-cse"],
      classIds: ["class-it-2y"],
      subjectIds: ["subj-dbms"],
    })),
    executeTool: vi.fn(async () => ({ tool: "get_faculty_attendance", ok: true, data: { rows: 3 } })),
    recordTrace: vi.fn(async () => {}),
    ...over,
  };
}

const input: AgentServiceInput = {
  query: "show my attendance",
  roles: ["faculty"],
  activeRole: "faculty",
  userId: "u-1",
  requestId: "req-1",
};

describe("executeAgentRequest", () => {
  it("runs the pipeline then executes the selected tool", async () => {
    const d = deps();
    const result = await executeAgentRequest(input, d);
    expect(d.runPipeline).toHaveBeenCalledOnce();
    expect(d.executeTool).toHaveBeenCalledWith(
      expect.objectContaining({ role: "faculty" }),
      "get_faculty_attendance",
      {},
    );
    expect(result.status).toBe("tool_executed");
  });

  it("records an audit trace for every request (tool lane)", async () => {
    const d = deps();
    await executeAgentRequest(input, d);
    expect(d.recordTrace).toHaveBeenCalledOnce();
    const trace = (d.recordTrace as any).mock.calls[0][0];
    expect(trace.lane).toBe("tool");
    expect(trace.toolName).toBe("get_faculty_attendance");
    expect(trace.toolStatus).toBe("ok");
    expect(trace.actorRole).toBe("faculty");
  });

  it("returns a conversational reply when the pipeline selects no tool", async () => {
    const d = deps({
      runPipeline: vi.fn(async () => ({ status: "replied" as const, tools: [], reply: "Hello!", action: null })),
    });
    const result = await executeAgentRequest(input, d);
    expect(d.executeTool).not.toHaveBeenCalled();
    expect(result.status).toBe("replied");
    expect(result.reply).toBe("Hello!");
  });

  it("fails closed when no active role can be resolved", async () => {
    const d = deps({
      runPipeline: vi.fn(async () => ({ status: "needs_role_selection" as const, tools: [], reply: null, action: null })),
    });
    const result = await executeAgentRequest(
      { ...input, roles: ["faculty", "hod"], activeRole: null },
      d,
    );
    expect(d.executeTool).not.toHaveBeenCalled();
    expect(result.status).toBe("needs_role_selection");
  });

  it("records a DENIED trace when the gateway denies the tool", async () => {
    const d = deps({
      executeTool: vi.fn(async () => ({
        tool: "get_faculty_attendance",
        ok: false,
        data: { error: "FORBIDDEN", message: "denied" },
      })),
    });
    const result = await executeAgentRequest(input, d);
    expect(result.status).toBe("tool_denied");
    const trace = (d.recordTrace as any).mock.calls[0][0];
    expect(trace.toolStatus).toBe("denied");
  });

  it("records an ERROR trace when execution throws", async () => {
    const d = deps({
      executeTool: vi.fn(async () => {
        throw new Error("boom");
      }),
    });
    const result = await executeAgentRequest(input, d);
    expect(result.status).toBe("tool_error");
    const trace = (d.recordTrace as any).mock.calls[0][0];
    expect(trace.toolStatus).toBe("error");
  });

  it("never executes a tool the pipeline did not select", async () => {
    const d = deps({
      runPipeline: vi.fn(async () => ({ status: "replied" as const, tools: [], reply: "hi", action: null })),
    });
    await executeAgentRequest(input, d);
    expect(d.executeTool).not.toHaveBeenCalled();
  });

  it("passes the authenticated user + role into the gateway (server-side context)", async () => {
    const d = deps();
    await executeAgentRequest({ ...input, userId: "u-42" }, d);
    const authArg = (d.executeTool as any).mock.calls[0][0];
    expect(authArg.userId).toBe("u-42");
    expect(authArg.role).toBe("faculty");
  });
});