// src/lib/agent/agent-service.ts
// The agent execution service: the single seam that composes the capability
// pipeline (stages C+D) with the EXISTING execution gateway and audit tracer.
//
//   request + auth context
//     → runAgentPipeline        (resolve role → manifest → 3-8 ToolSpec → M1)
//     → executeAgentTool        (existing toolGateway; re-checks canInvokeAgentTool)
//     → recordAgentTrace        (existing audit tracer)
//
// It introduces NO new inference, NO new authorization, NO parallel executor.
// The gateway re-validates the grant at call time (defense in depth): even if
// the pipeline were bypassed, executeAgentTool still calls canInvokeAgentTool.

import { runAgentPipeline, type AgentPipelineResult } from "./agent-pipeline";
import { executeAgentTool, type AgentToolResult, type AgentToolName } from "./toolGateway";
import { recordAgentTrace } from "./tracer";
import type { AuthContext } from "@/lib/authContext";

export interface AgentServiceInput {
  query: string;
  roles: string[];
  activeRole: string | null;
  userId: string;
  requestId: string;
  sessionId?: string | null;
  maxTools?: number;
}

export type AgentServiceResult =
  | { status: "needs_role_selection"; reply: null; data: null }
  | { status: "replied"; reply: string; data: null }
  | { status: "tool_executed"; reply: null; data: unknown }
  | { status: "tool_denied"; reply: null; data: unknown }
  | { status: "tool_error"; reply: null; data: null };

export interface AgentServiceDeps {
  runPipeline: (input: Parameters<typeof runAgentPipeline>[0]) => Promise<AgentPipelineResult>;
  executeTool: (auth: AuthContext, tool: AgentToolName, args: Record<string, unknown>) => Promise<AgentToolResult>;
  recordTrace: (entry: Parameters<typeof recordAgentTrace>[0]) => Promise<void>;
}

function defaultDeps(): AgentServiceDeps {
  return {
    runPipeline: (input) =>
      runAgentPipeline(input, {
        routeConversation: async (messages, tools) => {
          // Lazily import the model runtime so this module stays import-safe in
          // offline tests (no Ollama required until a real request is served).
          const { createAiRuntime } = await import("../../../model-runtime");
          const rt = createAiRuntime();
          return rt.routeConversation(messages, tools);
        },
      }),
    executeTool: (auth, tool, args) => executeAgentTool(auth, tool, args),
    recordTrace: (entry) => recordAgentTrace(entry),
  };
}

/**
 * Serve one agent request end to end: pipeline → gateway → audit.
 *
 * The authenticated user + active role are injected server-side; the model
 * never supplies them. Every request produces exactly one audit trace.
 */
export async function executeAgentRequest(
  input: AgentServiceInput,
  deps: AgentServiceDeps = defaultDeps(),
): Promise<AgentServiceResult> {
  const startedAt = Date.now();

  const pipelineResult = await deps.runPipeline({
    query: input.query,
    roles: input.roles,
    activeRole: input.activeRole,
    maxTools: input.maxTools,
  });

  // Fail closed: no active role resolved → no tool execution, no model call.
  if (pipelineResult.status === "needs_role_selection") {
    await deps.recordTrace({
      requestId: input.requestId,
      sessionId: input.sessionId ?? null,
      userId: input.userId,
      actorRole: input.activeRole ?? "unknown",
      lane: "chat",
      toolName: null,
      toolStatus: null,
      latencyMs: Date.now() - startedAt,
    });
    return { status: "needs_role_selection", reply: null, data: null };
  }

  // Conversational answer — no tool was selected.
  if (pipelineResult.status === "replied") {
    await deps.recordTrace({
      requestId: input.requestId,
      sessionId: input.sessionId ?? null,
      userId: input.userId,
      actorRole: input.activeRole ?? "unknown",
      lane: "chat",
      toolName: null,
      toolStatus: null,
      latencyMs: Date.now() - startedAt,
    });
    return { status: "replied", reply: pipelineResult.reply, data: null };
  }

  // A tool was selected. Build the server-side auth context and execute through
  // the EXISTING gateway, which re-checks canInvokeAgentTool at call time.
  const auth: AuthContext = {
    userId: input.userId,
    role: input.activeRole ?? "unknown",
  } as AuthContext;

  const toolName = pipelineResult.action?.action as AgentToolName;
  const args = (pipelineResult.action?.parameters ?? {}) as Record<string, unknown>;

  let result: AgentToolResult;
  try {
    result = await deps.executeTool(auth, toolName, args);
  } catch (err) {
    await deps.recordTrace({
      requestId: input.requestId,
      sessionId: input.sessionId ?? null,
      userId: input.userId,
      actorRole: input.activeRole ?? "unknown",
      lane: "tool",
      toolName,
      toolStatus: "error",
      latencyMs: Date.now() - startedAt,
    });
    return { status: "tool_error", reply: null, data: null };
  }

  await deps.recordTrace({
    requestId: input.requestId,
    sessionId: input.sessionId ?? null,
    userId: input.userId,
    actorRole: input.activeRole ?? "unknown",
    lane: "tool",
    toolName,
    toolStatus: result.ok ? "ok" : "denied",
    draftEmitted: Boolean(result.draft) || Boolean((result.data as { draft?: unknown } | null)?.draft),
    latencyMs: Date.now() - startedAt,
  });

  if (!result.ok) {
    return { status: "tool_denied", reply: null, data: result.data };
  }
  return { status: "tool_executed", reply: null, data: result.data };
}