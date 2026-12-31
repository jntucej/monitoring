// src/lib/agent/request-pipeline.ts
// Phase H: the integrated request pipeline that the /api/bot/chat route calls
// when the `agent_minimal_exposure` feature flag is ON. When the flag is OFF
// (default), the route keeps its legacy behavior unchanged.
//
// This module composes the trusted user-context resolver + Phase F
// authorization filtering + Phase G deterministic workflows + the minimal
// manifest + the single-inference gate, then executes ONLY through
// executeAgentTool (the existing gateway). It returns a ROUTING OUTCOME the
// route can render deterministically. It NEVER self-authorizes.

import type { AuthContext } from "@/lib/authContext";
import { resolveTrustedContext, type TrustedUserContext } from "./user-context-resolver";
import { buildCapabilityRecords, createRegistry, type CapabilityRegistry } from "./capability-registry";
import { AGENT_TOOL_IDENTITIES } from "./tool-identities";
import { computeEligibleTools } from "./eligibility";
import { getGovernanceConfig } from "./governance-config";
import { buildDefaultWorkflowCatalog, orchestrate, type WorkflowCatalog } from "./task-orchestrator";
import { routeRequest, type RoutingDecision } from "./request-routing";
import { buildMinimalManifest, isToolInManifest } from "./minimal-manifest";
import type { IndividualRestriction, IndividualException } from "./policy-engine";
import { inferenceGate } from "./inference-serial";
import { requestAccounting } from "./request-accounting";
import { executeAgentTool, type AgentToolName, type AgentToolResult } from "./toolGateway";
import type { ResourceScope } from "./scope-resolver";

/**
 * Build the capability registry for this request. All 216 identities are
 * present; each record's lifecycle state is read from the LIVE
 * governance-config store (the single source of truth). This mirrors how
 * tests/admin enable capabilities via `setGovernanceConfig`.
 */
function buildRegistry(): CapabilityRegistry {
  const reg = createRegistry(buildCapabilityRecords(AGENT_TOOL_IDENTITIES as string[]));
  // Lifecycle state is the live governance store (single source of truth) —
  // nothing is auto-enabled; only state `enabled` is discoverable.
  const states = getGovernanceConfig().capabilityStates;
  for (const [id, state] of states) {
    const rec = reg.records.get(id);
    if (rec) rec.state = state;
  }
  return reg;
}

export type PipelineOutcome =
  | { kind: "workflow"; payload: Record<string, unknown>; llmCalls: 0; backendOps: number }
  | { kind: "clarify"; clarification: string; llmCalls: 0 }
  | { kind: "model"; manifest: string[]; selectedTool: AgentToolName | null; toolResult: AgentToolResult | null; llmCalls: 1 }
  | { kind: "conversation"; llmCalls: 1; exposeTools: false }
  | { kind: "error"; code: string; message: string };

export interface PipelineInput {
  auth: AuthContext;
  /** The explicitly active role. null → the pipeline stops and asks for it. */
  activeRole: string | null;
  message: string;
  /**
   * The single shared-model call (Path C/D). Injected; the route wires it to
   * the real runtime through the inference gate. Returns a constrained
   * operation selection ({action, args}) or a conversational reply ({reply}).
   */
  converse: (requestText: string, manifest: string[], context: TrustedUserContext) => Promise<ConverseResult>;
  workflowCatalog?: WorkflowCatalog;
  /** Injected for offline tests; defaults to the real gateway execution. */
  executeOverride?: (auth: AuthContext, tool: AgentToolName, args: Record<string, unknown>) => Promise<AgentToolResult>;
  /** Injected for offline tests; defaults to the real postgres scope reader. */
  scopeReader?: (auth: AuthContext) => Promise<ResourceScope>;
}

export type ConverseResult =
  | { action: AgentToolName; args: Record<string, unknown> }
  | { reply: string };

/**
 * Run the Phase H pipeline for one request.
 *
 * - Path A (deterministic workflow): 0 LLM calls, executes via the gateway.
 * - Path B (clarify): 0 LLM calls, returns a focused question.
 * - Path C (language ambiguity): 1 LLM call (serialized), exposes the minimal
 *   manifest, executes the selected tool via the gateway (revalidated).
 * - Path D (conversation): 1 LLM call, exposes NO tools.
 *
 * Authorization runs BEFORE relevance. The gateway revalidates every op.
 */
export async function runAgentPipeline(input: PipelineInput): Promise<PipelineOutcome> {
  const { auth, activeRole, message } = input;

  // Active role is mandatory: fail closed (stop + request correction).
  if (!activeRole) {
    return { kind: "error", code: "NEEDS_ACTIVE_ROLE", message: "An active role is required to resolve your access." };
  }

  // 2.1 trusted user-context resolution (server-side, once).
  let context: TrustedUserContext;
  try {
    context = await resolveTrustedContext(auth, activeRole, input.scopeReader ? { scopeReader: input.scopeReader } : undefined);
  } catch {
    // Unavailable scope/individual resolver → fail closed.
    return { kind: "error", code: "CONTEXT_UNRESOLVED", message: "Your access context could not be resolved; the request is denied (fail closed)." };
  }

  // 2.2 authorization filtering (Phase F precedence: global/institution/
  // lifecycle/account/role-or-exception/individual/scope).
  const gov = getGovernanceConfig();
  // Discovery uses the LIVE governance store: only `enabled` capabilities are
  // discoverable. Nothing is auto-enabled. In compat mode (default, pre-
  // review) the store has no enabled capabilities, so the eligible set is
  // empty and requests clarify/converse — safe. Once an admin enables
  // capabilities (or activates enforcement with an enabled set), they become
  // discoverable; execution remains gated by the gateway in all modes.
  const registry = buildRegistry();
  const eligible = computeEligibleTools({
    userId: auth.userId,
    roles: context.heldRoles,
    activeRole,
    toolIdentities: AGENT_TOOL_IDENTITIES,
    registry,
    global: { agentEnabled: !gov.enforced }, // compat = discovery not lifecycle-gated
    institution: { denyAll: false, domainEnabled: () => true },
    individual: {
      restrictions: context.individual.restrictions as IndividualRestriction[],
      exceptions: context.individual.exceptions as IndividualException[],
    },
    scope: context.scope,
    now: new Date().toISOString(),
  });
  const authorizedCount = eligible.length;

  // 2.3 + §3 routing (deterministic, no LLM).
  const catalog = input.workflowCatalog ?? buildDefaultWorkflowCatalog();
  const decision = routeRequest({ query: message, context, eligible, catalog });

  // ── Path A: deterministic workflow (0 LLM) ────────────────────────────────
  if (decision.path === "A_workflow" && decision.workflow) {
    const result = await orchestrate(
      auth,
      message,
      context.scope,
      {
        execute: input.executeOverride ?? ((a: AuthContext, t: AgentToolName, args: Record<string, unknown>) => executeAgentTool(a, t, args)),
        workflows: catalog,
        record: () => undefined,
      } as never,
    );
    recordAccounting(auth, activeRole, "deterministic_workflow", authorizedCount, eligible.length, 0, 0, result.backendOps, result.sequentialOps, result.parallelOps, 0, true, "none");
    return { kind: "workflow", payload: (result.payload as Record<string, unknown>) ?? {}, llmCalls: 0, backendOps: result.backendOps };
  }

  // ── Path B: clarification (0 LLM) ────────────────────────────────────────
  if (decision.path === "B_clarify") {
    recordAccounting(auth, activeRole, "ambiguous", authorizedCount, 0, 0, 0, 0, 0, 0, 0, true, "none");
    return { kind: "clarify", clarification: decision.clarification ?? "Could you tell me what you'd like to look up?", llmCalls: 0 };
  }

  // ── Path D: conversation (1 LLM, no tools) ───────────────────────────────
  if (decision.path === "D_conversation") {
    // Deadline: default 120s (bounded, not hang). Under a parallel burst the
    // last waiter can queue behind several ~10-20s sequential inferences,
    // so 60s was too tight and rejected legitimate requests as 500s.
    await inferenceGate.run(async () => {
      const out = await input.converse(message, [], context);
      void out; // the route owns rendering; here we just serialize the call.
    }, { timeoutMs: 120_000 });
    recordAccounting(auth, activeRole, "no_tool", authorizedCount, 0, 0, 0, 0, 0, 0, 1, false, "m1");
    return { kind: "conversation", llmCalls: 1, exposeTools: false };
  }

  // ── Path C: language ambiguity (1 LLM, minimal manifest) ─────────────────
  const manifest = buildMinimalManifest(eligible, new Set(decision.exposure), decision.maxTools ?? 3).manifest;
  let selected: AgentToolName | null = null;
  let toolResult: AgentToolResult | null = null;
  let modelOut: ConverseResult = { reply: "" };
  await inferenceGate.run(async () => {
    modelOut = await input.converse(message, manifest.map((m) => m.name), context);
  }, { timeoutMs: 120_000 });
  if ("action" in modelOut && "args" in modelOut) {
    const action = modelOut.action as AgentToolName;
    const args = modelOut.args as Record<string, unknown>;
    // Reject a tool ID that is not in this request's exact manifest.
    if (isToolInManifest(manifest, action)) {
      selected = action;
      // Execute through the gateway (revalidates role/individual/governance/scope).
      const exec = input.executeOverride ?? ((a: AuthContext, t: AgentToolName, aargs: Record<string, unknown>) => executeAgentTool(a, t, aargs));
      toolResult = await exec(auth, selected, args);
    }
  }
  recordAccounting(auth, activeRole, "model_read", authorizedCount, decision.exposure.length, manifest.length, selected ? 1 : 0, selected ? 1 : 0, 0, 0, 1, false, "m1");
  return { kind: "model", manifest: manifest.map((m) => m.name), selectedTool: selected, toolResult, llmCalls: 1 };
}

function recordAccounting(
  auth: AuthContext,
  activeRole: string,
  requestType: "deterministic_workflow" | "ambiguous" | "no_tool" | "model_read",
  authorized: number,
  relevant: number,
  exposed: number,
  selected: number,
  backendOps: number,
  seq: number,
  par: number,
  llmCalls: number,
  skipped: boolean,
  modelId: string,
) {
  requestAccounting.record({
    requestId: "", userRef: auth.userId, activeRole,
    domain: "general", requestType,
    llmInvocations: llmCalls, modelId,
    inputTokensEst: 0, outputTokensEst: 0,
    toolsExposed: exposed, backendOps, sequentialOps: seq, parallelOps: par,
    toolErrors: 0, retries: 0, orchestrationMs: 0, responseMs: 0,
    cacheHit: false, modelInferenceSkipped: skipped,
    // Phase H additions:
    authorizedCandidateCount: authorized,
    relevantCandidateCount: relevant,
    selectedToolCount: selected,
  } as never);
}
