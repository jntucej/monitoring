// tests/unit/agent-scope-enforcement.test.ts
// Phase E follow-up §3-§4: execution-time scope enforcement. The agent-service
// must re-resolve the trusted scope at execution time and reject any tool call
// whose resource claim is outside it — regardless of what the manifest said or
// what the model proposed. Mocked scope reader; no DB.
import { describe, it, expect, vi } from "vitest";
import {
  executeAgentRequest,
  type AgentServiceDeps,
} from "@/lib/agent/agent-service";
import { runAgentPipeline } from "@/lib/agent/agent-pipeline";
import type { ResourceScope, ScopeReader } from "@/lib/agent/scope-resolver";
import type { ToolAction } from "../../model-runtime/schemas/m1";

const facultyScope: ResourceScope = {
  institutionId: "inst-1",
  departmentIds: ["dept-cse"],
  classIds: ["class-it-2y"],
  subjectIds: ["subj-dbms"],
};

function scopeReader(scope: ResourceScope | null): ScopeReader {
  if (!scope) {
    return {
      institutionOf: async () => { throw new Error("resolver down"); },
      departmentsOf: async () => [],
      assignedClassesOf: async () => [],
      assignedSubjectsOf: async () => [],
    };
  }
  return {
    institutionOf: async () => scope.institutionId,
    departmentsOf: async () => scope.departmentIds,
    assignedClassesOf: async () => scope.classIds,
    assignedSubjectsOf: async () => scope.subjectIds,
  };
}

function harness(over: {
  modelAction?: ToolAction;
  scope?: ResourceScope | null;
  gatewayOk?: boolean;
} = {}): AgentServiceDeps & { traces: any[]; gatewayCalls: any[] } {
  const traces: any[] = [];
  const gatewayCalls: any[] = [];
  return {
    traces,
    gatewayCalls,
    runPipeline: (input) =>
      runAgentPipeline(input, {
        routeConversation: vi.fn(async () => over.modelAction ?? { reply: "ok" }),
      }),
    resolveScope: vi.fn(async (auth: { userId: string }) => {
      // Mirrors resolveResourceScope with the injected reader; throws on failure.
      const { resolveResourceScope } = await import("@/lib/agent/scope-resolver");
      return resolveResourceScope(auth, scopeReader(over.scope === undefined ? facultyScope : over.scope));
    }) as any,
    executeTool: vi.fn(async (auth, tool, args) => {
      gatewayCalls.push({ auth, tool, args });
      return over.gatewayOk === false
        ? { tool, ok: false, data: { error: "FORBIDDEN" } }
        : { tool, ok: true, data: { ok: true } };
    }) as any,
    recordTrace: vi.fn(async (entry) => { traces.push(entry); }) as any,
  };
}

const base = {
  query: "show attendance for my class",
  roles: ["faculty"],
  activeRole: "faculty",
  userId: "u-faculty",
  requestId: "req-1",
};

describe("execution-time scope enforcement (agent-service)", () => {
  it("allows a tool call whose class claim is within the resolved scope", async () => {
    const h = harness({ modelAction: { action: "get_faculty_attendance", parameters: { classId: "class-it-2y" } } });
    const result = await executeAgentRequest(base, h);
    expect(result.status).toBe("tool_executed");
    expect(h.gatewayCalls.length).toBe(1);
  });

  it("DENIES a tool call whose class claim is another faculty's class", async () => {
    const h = harness({ modelAction: { action: "get_faculty_attendance", parameters: { classId: "class-other" } } });
    const result = await executeAgentRequest(base, h);
    expect(result.status).toBe("scope_denied");
    expect(h.gatewayCalls.length).toBe(0); // never reached the gateway
    expect(h.traces[0].toolStatus).toBe("denied");
  });

  it("DENIES a fabricated department ID in the claim", async () => {
    const h = harness({ modelAction: { action: "get_faculty_context", parameters: { departmentId: "dept-fake" } } });
    const result = await executeAgentRequest(base, h);
    expect(result.status).toBe("scope_denied");
  });

  it("DENIES a resource from another institution", async () => {
    const h = harness({
      modelAction: { action: "get_faculty_attendance", parameters: { classId: "class-it-2y", institutionId: "inst-2" } },
    });
    const result = await executeAgentRequest(base, h);
    expect(result.status).toBe("scope_denied");
  });

  it("FAILS CLOSED when the scope resolver throws (resolver failure = deny)", async () => {
    const h = harness({
      modelAction: { action: "get_faculty_attendance", parameters: { classId: "class-it-2y" } },
      scope: null, // reader throws
    });
    const result = await executeAgentRequest(base, h);
    expect(result.status).toBe("scope_denied");
    expect(h.gatewayCalls.length).toBe(0);
  });

  it("allows a tool call with NO resource claim (self-scoped tools still run)", async () => {
    const h = harness({ modelAction: { action: "get_faculty_context", parameters: {} } });
    const result = await executeAgentRequest(base, h);
    expect(result.status).toBe("tool_executed");
  });

  it("re-resolves scope at execution time (does not trust a cached/previous scope)", async () => {
    const h = harness({ modelAction: { action: "get_faculty_attendance", parameters: { classId: "class-it-2y" } } });
    await executeAgentRequest(base, h);
    // resolveScope was called during THIS request, not skipped.
    expect((h.resolveScope as any).mock.calls.length).toBe(1);
  });

  it("records the scope decision in the audit trace", async () => {
    const h = harness({ modelAction: { action: "get_faculty_attendance", parameters: { classId: "class-other" } } });
    await executeAgentRequest(base, h);
    expect(h.traces.length).toBe(1);
    expect(h.traces[0].toolStatus).toBe("denied");
  });

  it("a revoked assignment (class no longer in scope) is denied immediately", async () => {
    // Scope without class-it-2y simulates revocation.
    const revoked: ResourceScope = { ...facultyScope, classIds: [] };
    const h = harness({
      modelAction: { action: "get_faculty_attendance", parameters: { classId: "class-it-2y" } },
      scope: revoked,
    });
    const result = await executeAgentRequest(base, h);
    expect(result.status).toBe("scope_denied");
  });
});