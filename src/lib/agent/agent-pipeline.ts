// src/lib/agent/agent-pipeline.ts
// The capability pipeline orchestrator: ties stages C and D together and hands
// the result to the EXISTING M1 model runtime.
//
//   request + role context
//     → resolveActiveRole            (stage C resolver, fail-closed)
//     → buildRoleManifest            (stage C, projects canInvokeAgentTool)
//     → routeTools                   (stage D, deterministic 3-8 ToolSpec)
//     → AiRuntime.routeConversation  (existing M1 tool-calling adapter)
//
// It introduces NO new inference, NO new authorization, NO parallel executor.
// The model receives only permission-granted, enabled tools; execution still
// goes through toolGateway + canInvokeAgentTool at call time.

import {
  buildRoleManifest,
  resolveActiveRole,
  type RoleContext,
} from "./capability-manifest";
import { AGENT_TOOL_IDENTITIES } from "./tool-identities";
import { routeTools, type ToolCandidate } from "./tool-router";
import type { ToolAction, ToolSpec } from "../../../model-runtime/schemas/m1";

export interface AgentPipelineInput extends RoleContext {
  /** The user's natural-language request. */
  query: string;
  /** Hard cap on tools exposed to the model (default 8). */
  maxTools?: number;
}

export type AgentPipelineResult =
  | { status: "needs_role_selection"; tools: ToolSpec[]; reply: null; action: null }
  | { status: "replied"; tools: ToolSpec[]; reply: string; action: null }
  | { status: "tool_selected"; tools: ToolSpec[]; reply: null; action: ToolAction };

/** The only dependency: the existing M1 routeConversation. Injected for tests. */
export interface AgentPipelineDeps {
  routeConversation: (
    messages: { role: "system" | "user" | "assistant"; content: string }[],
    tools?: ToolSpec[],
  ) => Promise<ToolAction | { reply: string }>;
}

/**
 * Map a role manifest's tool identities onto router candidates.
 *
 * The router only RANKS; it does not authorize. Every identity here has
 * already passed canInvokeAgentTool for the active role (stage C), and every
 * candidate is marked enabled — the router will never expose a disabled tool.
 * Domain/keywords are derived from the tool name until richer metadata lands.
 */
function manifestToCandidates(tools: readonly string[]): ToolCandidate[] {
  return tools.map((name) => {
    const domain = name.startsWith("get_") || name.startsWith("prepare_")
      ? name.split("_")[1] ?? "general"
      : "general";
    return {
      name,
      domain,
      description: name.replace(/_/g, " "),
      keywords: name.split("_").filter((w) => w.length > 2),
      requiredCapabilities: ["agent.read"],
      risk: name.startsWith("prepare_") || name === "draft_action" ? "write" : "read",
      enabled: true,
    };
  });
}

export async function runAgentPipeline(
  input: AgentPipelineInput,
  deps: AgentPipelineDeps,
): Promise<AgentPipelineResult> {
  // Stage C: resolve the active role. Fail closed — never guess, never merge.
  const role = resolveActiveRole(input);
  if (!role) {
    return { status: "needs_role_selection", tools: [], reply: null, action: null };
  }

  // Stage C: project the permission engine's grant onto the full identity set.
  const manifest = buildRoleManifest(role, AGENT_TOOL_IDENTITIES);

  // Stage D: deterministic request-specific retrieval (3-8 tools).
  const candidates = manifestToCandidates(manifest.tools);
  const tools = routeTools({
    query: input.query,
    candidates,
    maxTools: input.maxTools ?? 8,
  });

  // Hand the small tool set to the EXISTING M1 adapter. No new model.
  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "user", content: input.query },
  ];
  const out = await deps.routeConversation(messages, tools);

  if ("reply" in out) {
    return { status: "replied", tools, reply: out.reply, action: null };
  }
  return { status: "tool_selected", tools, reply: null, action: out };
}