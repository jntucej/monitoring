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
import type { AgentToolIdentity } from "../../../model-runtime/permission-engine";
import { routeTools, type ToolCandidate } from "./tool-router";
import { computeEligibleTools, discoverTools } from "./eligibility";
import type { CapabilityRegistry } from "./capability-registry";
import type { GlobalControls, InstitutionControls, IndividualPolicy } from "./policy-engine";
import type { ResourceScope } from "./scope-resolver";
import type { ToolAction, ToolSpec } from "../../../model-runtime/schemas/m1";

/**
 * Optional governance context (Phase F §7). When supplied, the discovery pool
 * is restricted to capabilities that are (a) role-granted, (b) governance-
 * enabled, (c) permitted by individual policy, and (d) coarse-scope valid —
 * i.e. the MINIMUM eligible set, not the whole role manifest. When omitted,
 * the pipeline keeps the pre-Phase-F behavior (role manifest + router).
 */
export interface PipelineGovernance {
  registry: CapabilityRegistry;
  individual: IndividualPolicy;
  scope: ResourceScope;
  global: GlobalControls;
  institution: InstitutionControls;
  now?: string;
  userId: string;
}

export interface AgentPipelineInput extends RoleContext {
  /** The user's natural-language request. */
  query: string;
  /** Hard cap on tools exposed to the model (default 8). A CEILING, not a floor. */
  maxTools?: number;
  /**
   * Optional Phase F governance context. When present, discovery is restricted
   * to the user's ELIGIBLE (governance-enabled + individually permitted +
   * scope-valid) capabilities; the model never sees the full registry.
   */
  governance?: PipelineGovernance;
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

  // Stage D: deterministic request-specific retrieval.
  let tools: ToolSpec[];
  if (input.governance) {
    // Phase F §7: restrict the discovery pool to ELIGIBLE capabilities only
    // (role-granted ∩ governance-enabled ∩ individual-permitted ∩ scope-valid).
    const g = input.governance;
    // The discovery pool = role manifest PLUS valid individual exceptions.
    // An exception is a bounded, authorized, expiring grant of ONE capability
    // to ONE user — it can add a tool the role lacks, but the tool must exist
    // in the registry (unknown IDs fail closed) and stay in the enabled set.
    const now = g.now ?? new Date().toISOString();
    const exceptionPool = g.individual.exceptions.filter(
      (e) => e.userId === g.userId && e.authorizedBy && e.until && e.until > now && g.registry.records.has(e.capabilityId),
    ).map((e) => e.capabilityId as AgentToolIdentity);
    const pool = [...new Set([...manifest.tools, ...exceptionPool])];
    const eligible = computeEligibleTools({
      userId: g.userId,
      roles: input.roles,
      activeRole: input.activeRole,
      toolIdentities: pool,
      registry: g.registry,
      global: g.global,
      institution: g.institution,
      individual: g.individual,
      scope: g.scope,
      now,
    });
    tools = discoverTools(input.query, eligible, input.maxTools ?? 8).map((c) => ({
      name: c.name,
      description: c.description,
      parameters: {},
    }));
  } else {
    // Pre-Phase-F behavior: the role manifest is the discovery pool.
    const candidates = manifestToCandidates(manifest.tools);
    tools = routeTools({
      query: input.query,
      candidates,
      maxTools: input.maxTools ?? 8,
    });
  }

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