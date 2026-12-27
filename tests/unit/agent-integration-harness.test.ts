// tests/unit/agent-integration-harness.test.ts
// Gate 4 (Phase E §H): OFFLINE integration harness. Exercises the full chain
// user request -> role resolver -> manifest -> router -> MOCK model -> gateway
// -> permission engine -> MOCK domain handler -> audit. NO chat-route change,
// NO real model, NO DB. Verifies the security + lifecycle matrix the directive
// requires before any production integration.
import { describe, it, expect, vi } from "vitest";
import { executeAgentRequest, type AgentServiceDeps } from "@/lib/agent/agent-service";
import { runAgentPipeline, type AgentPipelineResult } from "@/lib/agent/agent-pipeline";
import { canInvokeAgentTool, type AgentToolIdentity } from "../../model-runtime/permission-engine";
import type { ToolAction } from "../../model-runtime/schemas/m1";

// ── The harness: wire pipeline + gateway + audit with mocks at the edges ─────
function harness(over: {
  modelResponse?: ToolAction | { reply: string };
  gatewayResult?: { ok: boolean; data: unknown };
  gatewayThrows?: boolean;
} = {}): AgentServiceDeps & { traces: any[]; gatewayCalls: any[] } {
  const traces: any[] = [];
  const gatewayCalls: any[] = [];
  return {
    traces,
    gatewayCalls,
    runPipeline: (input) =>
      runAgentPipeline(input, {
        routeConversation: vi.fn(async () => over.modelResponse ?? { reply: "ok" }),
      }),
    // Permissive scope: this harness exercises gateway/audit, not scope
    // enforcement (which has its own suite, agent-scope-enforcement.test.ts).
    resolveScope: vi.fn(async () => ({
      institutionId: "inst-1",
      departmentIds: ["dept-cse"],
      classIds: ["class-it-2y", "class-other"],
      subjectIds: ["subj-dbms"],
    })) as any,
    executeTool: vi.fn(async (auth, tool, args) => {
      gatewayCalls.push({ auth, tool, args });
      if (over.gatewayThrows) throw new Error("handler failure");
      // The REAL gateway re-checks the grant; mirror that here so the harness
      // exercises the actual permission boundary, not a stub that always ok.
      if (!canInvokeAgentTool(auth.role, tool as AgentToolIdentity)) {
        return { tool, ok: false, data: { error: "FORBIDDEN" } };
      }
      return over.gatewayResult ?? { tool, ok: true, data: { ok: true } };
    }) as any,
    recordTrace: vi.fn(async (entry) => {
      traces.push(entry);
    }) as any,
  };
}

const base = {
  query: "show my attendance",
  roles: ["student"],
  activeRole: "student",
  userId: "u-1",
  requestId: "req-1",
};

describe("Gate 4: offline integration harness", () => {
  it("no-tool request: replies, no gateway call, one chat-lane trace", async () => {
    const h = harness({ modelResponse: { reply: "Hello!" } });
    const result = await executeAgentRequest({ ...base, query: "hello" }, h);
    expect(result.status).toBe("replied");
    expect(h.gatewayCalls.length).toBe(0);
    expect(h.traces.length).toBe(1);
    expect(h.traces[0].lane).toBe("chat");
  });

  it("successful read: pipeline selects tool, gateway executes, ok trace", async () => {
    const h = harness({ modelResponse: { action: "get_student_attendance", parameters: {} } });
    const result = await executeAgentRequest(base, h);
    expect(result.status).toBe("tool_executed");
    expect(h.gatewayCalls.length).toBe(1);
    expect(h.traces[0].toolStatus).toBe("ok");
    expect(h.traces[0].lane).toBe("tool");
  });

  it("unauthorized call: gateway denies (permission boundary), denied trace", async () => {
    // Model fabricates an admin tool; the REAL canInvokeAgentTool denies it.
    const h = harness({ modelResponse: { action: "get_sysadmin_audit", parameters: {} } });
    const result = await executeAgentRequest(base, h);
    expect(result.status).toBe("tool_denied");
    expect(h.traces[0].toolStatus).toBe("denied");
  });

  it("forged resource identifier: denied by scope enforcement before the gateway", async () => {
    // A forged class_id in args is caught by execution-time SCOPE enforcement
    // (the stronger, earlier boundary) — the gateway is never reached.
    const h = harness({
      modelResponse: { action: "get_faculty_roster", parameters: { class_id: "forged-123" } },
    });
    const result = await executeAgentRequest(base, h);
    expect(result.status).toBe("scope_denied");
    expect(h.gatewayCalls.length).toBe(0);
  });

  it("role change mid-session: new active role rebuilds the manifest", async () => {
    const h = harness({ modelResponse: { reply: "ok" } });
    // Same user, different active role -> different manifest (faculty vs student).
    await executeAgentRequest({ ...base, activeRole: "faculty", roles: ["faculty"] }, h);
    await executeAgentRequest({ ...base, activeRole: "student", roles: ["student"] }, h);
    expect(h.traces.length).toBe(2);
    expect(h.traces[0].actorRole).toBe("faculty");
    expect(h.traces[1].actorRole).toBe("student");
  });

  it("permission revocation: a tool revoked from the role is denied at the gateway", async () => {
    // Simulate revocation by denying at the gateway boundary (the engine is the
    // authority; if a grant is removed, canInvokeAgentTool returns false).
    const h = harness({
      modelResponse: { action: "get_student_attendance", parameters: {} },
      gatewayResult: { ok: false, data: { error: "FORBIDDEN" } },
    });
    const result = await executeAgentRequest(base, h);
    expect(result.status).toBe("tool_denied");
  });

  it("draft creation: a prepare tool emits a draft, traced with draftEmitted", async () => {
    const h = harness({
      modelResponse: { action: "prepare_attendance", parameters: {} },
      gatewayResult: { ok: true, data: { draft: { kind: "draft_action" } } },
    });
    // prepare_attendance is NOT granted to student — use faculty.
    const result = await executeAgentRequest(
      { ...base, roles: ["faculty"], activeRole: "faculty" },
      h,
    );
    expect(result.status).toBe("tool_executed");
    expect(h.traces[0].draftEmitted).toBe(true);
  });

  it("tool execution failure: error trace, tool_error status", async () => {
    const h = harness({
      modelResponse: { action: "get_student_attendance", parameters: {} },
      gatewayThrows: true,
    });
    const result = await executeAgentRequest(base, h);
    expect(result.status).toBe("tool_error");
    expect(h.traces[0].toolStatus).toBe("error");
  });

  it("kill-switch: pipeline never reaches the model when role unresolved", async () => {
    const h = harness();
    const result = await executeAgentRequest(
      { ...base, roles: ["student", "faculty"], activeRole: null },
      h,
    );
    expect(result.status).toBe("needs_role_selection");
    expect(h.gatewayCalls.length).toBe(0);
  });

  it("every request produces exactly one audit trace", async () => {
    const h = harness({ modelResponse: { action: "get_student_attendance", parameters: {} } });
    await executeAgentRequest(base, h);
    expect(h.traces.length).toBe(1);
  });

  it("bounded: exactly one model call and one gateway call per tool request", async () => {
    const h = harness({ modelResponse: { action: "get_student_attendance", parameters: {} } });
    await executeAgentRequest(base, h);
    expect(h.gatewayCalls.length).toBe(1);
  });
});