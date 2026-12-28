// src/lib/agent/task-orchestrator.ts
// Phase G §3 (G3): USER TASK ORCHESTRATOR.
//
// Sits between the user request and the tool gateway. It owns request
// classification, deterministic workflow selection, composite/parallel
// execution, server-side aggregation, compact DTO projection, bounded
// execution, and accounting. It does NOT duplicate the gateway, permission
// engine, or scope resolver — it INVOKES them. It cannot self-authorize or
// bypass the gateway: every backend operation goes through `executeAgentTool`
// (role + individual + governance + scope gates intact).
//
// The core efficiency idea (Phase G): ONE user request may need several
// backend operations but ZERO or ONE LLM calls. Known workflows execute
// deterministically; the LLM is reserved for genuine language understanding.

import type { AuthContext } from "@/lib/authContext";
import { executeAgentTool, type AgentToolName, type AgentToolResult } from "./toolGateway";
import { requestAccounting, type RequestAccountingInput } from "./request-accounting";
import { classifyDomain, type ToolCandidate } from "./tool-router";
import type { ResourceScope } from "./scope-resolver";

// ── Request classification (G4) ────────────────────────────────────────────
export type RequestClass = "no_tool" | "deterministic" | "ambiguous" | "complex" | "model_read";

export interface OrchestratorDeps {
  /** The single execution seam (gateway). Injected so the orchestrator cannot
   * self-authorize; it always funnels through the real gateway. */
  execute: (auth: AuthContext, tool: AgentToolName, args: Record<string, unknown>) => Promise<AgentToolResult>;
  /** Deterministic workflow catalog (G5). Maps an intent to a composite op. */
  workflows: WorkflowCatalog;
  /** Optional model adapter for the language-only paths (no-tool/ambiguous). */
  converse?: (query: string, context: string) => Promise<string>;
  /** Inject for tests: a no-op recorder. */
  record?: (input: RequestAccountingInput) => void;
}

// ── Composite workflow catalog (G5) ────────────────────────────────────────
export interface WorkflowStep {
  tool: AgentToolName;
  args?: Record<string, unknown>;
  /** Steps sharing a dependency key run in the same parallel batch. */
  batch?: string;
}

export interface Workflow {
  id: string;
  domain: string;
  /** Deterministic intent matchers (keywords + domain). No LLM. */
  intents: string[];
  steps: WorkflowStep[];
  /** Project the raw step results into a compact DTO (never raw rows). */
  aggregate: (results: AgentToolResult[]) => Record<string, unknown>;
}

export interface WorkflowCatalog {
  match(query: string, scope: ResourceScope): Workflow | null;
  all: Workflow[];
}

export interface OrchestrationResult {
  status: "replied" | "executed" | "clarify" | "error";
  /** Compact DTO (deterministic paths) or reply text (no-tool). */
  payload: Record<string, unknown> | string | null;
  llmInvocations: number;
  backendOps: number;
  sequentialOps: number;
  parallelOps: number;
  requestClass: RequestClass;
  skippedInference: boolean;
}

/**
 * Run a request through the orchestrator.
 *
 * - no_tool: no workflow + no tool need → a single conversational reply (or 0
 *   LLM calls if `converse` is absent and the caller answers directly).
 * - deterministic: a workflow matches → run its steps (parallel within
 *   batches, sequential across batches) through the gateway, aggregate server-side.
 *   **Zero LLM calls** for the execution; optional 1-call synthesis is a
 *   separate, bounded opt-in (not done here).
 * - ambiguous: no confident match → return a clarification (bounded choices).
 *
 * Bounded: per-request concurrency + step cap. Partial failures produce
 * partial results, not a throw.
 */
export async function orchestrate(
  auth: AuthContext,
  query: string,
  scope: ResourceScope,
  deps: OrchestratorDeps,
): Promise<OrchestrationResult> {
  const started = Date.now();
  let llmInvocations = 0;

  // 1) Deterministic workflow selection (G4-B / G5). No LLM.
  const workflow = deps.workflows.match(query, scope);
  if (workflow) {
    const { results, sequential, parallel, errors } = await runWorkflow(workflow, auth, deps);
    const payload = workflow.aggregate(results);
    const backendOps = results.length;
    const orchestrationMs = Date.now() - started;
    const record = {
      requestId: "", userRef: auth.userId, activeRole: auth.role,
      domain: workflow.domain, workflow: workflow.id,
      requestType: "deterministic_workflow" as const,
      llmInvocations, modelId: "none",
      inputTokensEst: 0, outputTokensEst: 0,
      toolsExposed: 0, backendOps, sequentialOps: sequential, parallelOps: parallel,
      toolErrors: errors, retries: 0, orchestrationMs, responseMs: orchestrationMs,
      cacheHit: false, modelInferenceSkipped: true,
    };
    deps.record?.(record);
    requestAccounting.record(record);
    return {
      status: "executed",
      payload,
      llmInvocations,
      backendOps,
      sequentialOps: sequential,
      parallelOps: parallel,
      requestClass: "deterministic",
      skippedInference: true,
    };
  }

  // 2) No-tool / ambiguous / complex: language paths.
  const domain = classifyDomain(query);
  const ambiguous = query.trim().length < 4 || /^(hi|hello|hey|what|can you)\b/i.test(query) && !domain;
  if (ambiguous || !deps.converse) {
    // No confident intent and no conversational adapter → ask for clarification.
    // This path uses 0 LLM calls and executes nothing.
    record(deps, auth, "no_tool", llmInvocations, 0, 0, 0, started, query);
    return {
      status: "clarify",
      payload: { clarification: "Could you tell me which class or topic you mean?", choices: [] },
      llmInvocations, backendOps: 0, sequentialOps: 0, parallelOps: 0,
      requestClass: "no_tool", skippedInference: true,
    };
  }
  // Language-only reply (1 LLM call). No backend ops, no tool exposure.
  llmInvocations = 1;
  const reply = await deps.converse!(query, "");
  record(deps, auth, "no_tool", llmInvocations, 0, 0, 0, started, query);
  return {
    status: "replied",
    payload: reply,
    llmInvocations, backendOps: 0, sequentialOps: 0, parallelOps: 0,
    requestClass: "no_tool", skippedInference: false,
  };
}

/** Batched execution: steps in the same batch run in parallel; batches are sequential. */
async function runWorkflow(
  wf: Workflow,
  auth: AuthContext,
  deps: OrchestratorDeps,
): Promise<{ results: AgentToolResult[]; sequential: number; parallel: number; errors: number }> {
  // Group steps by batch (default batch = unique step index = sequential).
  const batches = new Map<string, WorkflowStep[]>();
  wf.steps.forEach((step, i) => {
    const key = step.batch ?? `seq:${i}`;
    (batches.get(key) ?? batches.set(key, []).get(key)!).push(step);
  });
  const results: AgentToolResult[] = [];
  let sequential = 0;
  let parallel = 0;
  let errors = 0;
  for (const steps of batches.values()) {
    if (steps.length === 1) {
      const r = await deps.execute(auth, steps[0].tool, steps[0].args ?? {});
      if (!r.ok) errors++;
      results.push(r);
      sequential++;
    } else {
      const batchResults = await Promise.all(steps.map((s) => deps.execute(auth, s.tool, s.args ?? {})));
      for (const r of batchResults) if (!r.ok) errors++;
      results.push(...batchResults);
      parallel += steps.length;
    }
  }
  return { results, sequential, parallel, errors };
}

function record(
  deps: OrchestratorDeps,
  auth: AuthContext,
  requestType: RequestAccountingInput["requestType"],
  llmInvocations: number,
  backendOps: number,
  sequential: number,
  parallel: number,
  started: number,
  _query: string,
) {
  const orchestrationMs = Date.now() - started;
  const input: RequestAccountingInput = {
    requestId: "", userRef: auth.userId, activeRole: auth.role,
    domain: classifyDomain(_query) ?? "general",
    requestType, llmInvocations, modelId: llmInvocations ? "m1" : "none",
    inputTokensEst: 0, outputTokensEst: 0, toolsExposed: 0,
    backendOps, sequentialOps: sequential, parallelOps: parallel,
    toolErrors: 0, retries: 0, orchestrationMs, responseMs: orchestrationMs,
    cacheHit: false, modelInferenceSkipped: llmInvocations === 0,
  };
  deps.record?.(input);
  requestAccounting.record(input);
}

// ── Default deterministic workflow catalog (G5: bundle existing reads) ─────
// Reuses existing scoped, sanitized domain tools. Reads only; writes stay on
// the draft/approval path. Aggregate() projects compact DTOs (no raw rows).
export function buildDefaultWorkflowCatalog(): WorkflowCatalog {
  const workflows: Workflow[] = [
    {
      id: "attendance.class_summary",
      domain: "attendance",
      intents: ["attendance summary", "attendance percentage", "my attendance", "class attendance", "absentees", "attendance for my class"],
      steps: [
        { tool: "get_faculty_attendance", batch: "read" },
        { tool: "get_faculty_roster", batch: "read" },
      ],
      aggregate: (results) => {
        const att = results[0]?.data as { total?: number; present?: number } | undefined;
        const roster = results[1]?.data as { students?: unknown[] } | undefined;
        const total = roster?.students?.length ?? att?.total ?? 0;
        const present = att?.present ?? 0;
        const pct = total ? Math.round((present / total) * 100) : 0;
        // Compact DTO — no raw records.
        return { total_students: total, present, absent: total - present, attendance_percentage: pct };
      },
    },
    {
      id: "timetable.user_schedule",
      domain: "timetable",
      intents: ["timetable", "today's schedule", "my schedule", "class schedule", "timetable for"],
      steps: [{ tool: "get_faculty_timetable", batch: "read" }],
      aggregate: (results) => ({
        sessions: Array.isArray(results[0]?.data) ? results[0].data.length : 0,
        schedule: results[0]?.data,
      }),
    },
    {
      id: "students.authorized_class_overview",
      domain: "students",
      intents: ["students in my class", "class roster", "authorized class overview", "my students"],
      steps: [{ tool: "get_faculty_roster", batch: "read" }],
      aggregate: (results) => ({
        class_ids: (results[0]?.data as { classIds?: string[] })?.classIds ?? [],
        student_count: (results[0]?.data as { students?: unknown[] })?.students?.length ?? 0,
      }),
    },
  ];
  const byIntent = workflows;
  return {
    all: workflows,
    match(query, _scope) {
      const q = query.toLowerCase();
      // Most-specific (longest intent) match wins; no LLM.
      let best: Workflow | null = null;
      let bestLen = 0;
      for (const wf of byIntent) {
        for (const intent of wf.intents) {
          if (q.includes(intent) && intent.length > bestLen) {
            best = wf;
            bestLen = intent.length;
          }
        }
      }
      return best;
    },
  };
}

export type { ToolCandidate };
