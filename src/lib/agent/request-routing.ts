// src/lib/agent/request-routing.ts
// Phase H §2.3 / §3: request-relevance routing (deterministic, no LLM).
//
// Takes the trusted context + eligible capabilities + the raw request and
// produces a ROUTING DECISION across the four paths. This is the separation
// the spec insists on: authorization filtering (Phase F) happens BEFORE
// relevance filtering (here). The decision carries the minimal exposure set,
// not the whole registry.
//
//   A deterministic workflow → run it (0 LLM)
//   B missing critical info  → one clarification (0 LLM)
//   C language ambiguity     → expose minimal manifest, 1 LLM call
//   D conversation           → no tools, 1 LLM call (shared model)

import type { TrustedUserContext } from "./user-context-resolver";
import type { EligibleTool } from "./eligibility";
import type { Workflow, WorkflowCatalog } from "./task-orchestrator";

export type RequestPath = "A_workflow" | "B_clarify" | "C_model" | "D_conversation";

export interface RoutingDecision {
  path: RequestPath;
  /** The matched workflow (Path A) — run through the gateway. */
  workflow: Workflow | null;
  /** Minimal, request-relevant eligible tool ids (Paths C/D). */
  exposure: string[];
  /** Bounded shortlist size target. */
  maxTools: number;
  /** For Path B: the single focused question. */
  clarification?: string;
  /** How many LLM calls this path will make (0 or 1). */
  llmCalls: 0 | 1;
}

export interface RouteInput {
  query: string;
  context: TrustedUserContext;
  /** Authorization-filtered eligible set (Phase F). Empty = nothing authorized. */
  eligible: EligibleTool[];
  /** The deterministic workflow catalog (Phase G). */
  catalog: WorkflowCatalog;
  maxTools?: number;
}

/**
 * Decide the routing path. No LLM. No fallback to the full registry: if there
 * is no relevant authorized tool, we clarify (B) or converse (D), never dump
 * the user's entire eligible set.
 */
export function routeRequest(input: RouteInput): RoutingDecision {
  const { query, context, eligible, catalog } = input;
  const maxTools = input.maxTools ?? 3;

  // ── Path A: a known deterministic workflow covers the request. ───────────
  // Prefer a single composite operation over exposing several individual tools
  // (spec §2.3: "Do not expose five separate tools when one approved composite
  // workflow already provides the required result").
  if (catalog.isCompositeCoverable(query, context.scope)) {
    const wf = catalog.match(query, context.scope)!;
    const wfTools = wf.steps.map((s) => s.tool);
    const eligibleIds = new Set(eligible.map((e) => e.capability.id));
    const authorizedWf = wfTools.every((t) => eligibleIds.has(t));
    if (authorizedWf) {
      return { path: "A_workflow", workflow: wf, exposure: [], maxTools, llmCalls: 0 };
    }
    // Workflow matched but the user lacks a required tool → clarify rather
    // than expose the un-authorized tool.
    return {
      path: "B_clarify",
      workflow: null,
      exposure: [],
      maxTools,
      clarification: "That would require access you don't currently have for this task. Could you rephrase what you're trying to do?",
      llmCalls: 0,
    };
  }

  // ── Relevance filter: which eligible tools match this request? ────────────
  const q = query.toLowerCase();
  const relevant = eligible.filter((e) => {
    const id = e.capability.id;
    const domain = e.capability.domain;
    const domainHit = domain && domain !== "general" && q.includes(domain);
    const idHit = id
      .split("_")
      .filter((w) => w.length > 3)
      .some((w) => q.includes(w));
    return domainHit || idHit;
  });

  // ── Path B: nothing relevant and no confident language interpretation. ────
  if (relevant.length === 0) {
    // Distinguish "conversation" (D) from "ambiguous / missing critical info" (B).
    const wantsData = /\b(show|list|get|my|attendance|timetable|schedule|class|subject|roster|results|dashboard|report)\b/i.test(q);
    if (wantsData) {
      return {
        path: "B_clarify",
        workflow: null,
        exposure: [],
        maxTools,
        clarification: "Which class, subject, or period are you referring to?",
        llmCalls: 0,
      };
    }
    // Ordinary conversation: no tool discovery, no schemas.
    return { path: "D_conversation", workflow: null, exposure: [], maxTools, llmCalls: 1 };
  }

  // ── Path C: genuine language ambiguity over the relevant authorized set. ──
  const exposure = relevant.slice(0, maxTools).map((e) => e.capability.id);
  return { path: "C_model", workflow: null, exposure, maxTools, llmCalls: 1 };
}

/**
 * How many LLM calls the decided path makes. A/B = 0, C/D = 1. The caller
 * enforces the ≤1-per-request + global-concurrency=1 invariants.
 */
export function pathLlmCalls(d: RoutingDecision): 0 | 1 {
  return d.path === "A_workflow" || d.path === "B_clarify" ? 0 : 1;
}