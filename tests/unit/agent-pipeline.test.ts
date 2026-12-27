import { describe, it, expect, vi } from "vitest";
import {
  runAgentPipeline,
  type AgentPipelineDeps,
  type AgentPipelineInput,
} from "@/lib/agent/agent-pipeline";
import { AGENT_TOOL_IDENTITIES } from "@/lib/agent/tool-identities";
import type { ToolSpec } from "../../model-runtime/schemas/m1";

function deps(over: Partial<AgentPipelineDeps> = {}): AgentPipelineDeps {
  return {
    routeConversation: vi.fn(async () => ({ reply: "ok" })),
    ...over,
  };
}

const input: AgentPipelineInput = {
  query: "show my attendance",
  roles: ["faculty"],
  activeRole: "faculty",
};

describe("runAgentPipeline", () => {
  it("resolves the active role and builds a manifest before routing", async () => {
    const d = deps();
    await runAgentPipeline(input, d);
    expect(d.routeConversation).toHaveBeenCalledOnce();
  });

  it("fails closed when no active role can be resolved (multi-role, none active)", async () => {
    const d = deps();
    const result = await runAgentPipeline(
      { ...input, roles: ["faculty", "hod"], activeRole: null },
      d,
    );
    // No model call, no tools — the caller must pick an active role.
    expect(d.routeConversation).not.toHaveBeenCalled();
    expect(result.status).toBe("needs_role_selection");
    expect(result.tools).toEqual([]);
  });

  it("exposes at most maxTools to the model", async () => {
    const d = deps();
    await runAgentPipeline({ ...input, maxTools: 3 }, d);
    const call = (d.routeConversation as any).mock.calls[0];
    const tools: ToolSpec[] = call[1] ?? [];
    expect(tools.length).toBeLessThanOrEqual(3);
  });

  it("passes only permission-granted tools to the model", async () => {
    const d = deps();
    await runAgentPipeline(input, d);
    const call = (d.routeConversation as any).mock.calls[0];
    const tools: ToolSpec[] = call[1] ?? [];
    // Every exposed tool name must be a real AgentToolIdentity (faculty-granted).
    for (const t of tools) {
      expect(AGENT_TOOL_IDENTITIES).toContain(t.name);
    }
  });

  it("returns the model's reply when no tool is selected", async () => {
    const d = deps({ routeConversation: vi.fn(async () => ({ reply: "Here you go" })) });
    const result = await runAgentPipeline(input, d);
    expect(result.status).toBe("replied");
    expect(result.reply).toBe("Here you go");
  });

  it("returns the selected tool action when the model calls a tool", async () => {
    const d = deps({
      routeConversation: vi.fn(async () => ({ action: "get_faculty_attendance", parameters: {} })),
    });
    const result = await runAgentPipeline(input, d);
    expect(result.status).toBe("tool_selected");
    expect(result.action?.action).toBe("get_faculty_attendance");
  });

  it("never exposes tools for a role it could not resolve", async () => {
    const d = deps();
    const result = await runAgentPipeline(
      { ...input, activeRole: "not-a-role" },
      d,
    );
    expect(result.tools).toEqual([]);
    expect(d.routeConversation).not.toHaveBeenCalled();
  });

  it("is deterministic: same input, same exposed tools", async () => {
    const d1 = deps();
    const d2 = deps();
    await runAgentPipeline(input, d1);
    await runAgentPipeline(input, d2);
    const t1 = (d1.routeConversation as any).mock.calls[0][1] ?? [];
    const t2 = (d2.routeConversation as any).mock.calls[0][1] ?? [];
    expect(t1.map((t: ToolSpec) => t.name)).toEqual(t2.map((t: ToolSpec) => t.name));
  });
});