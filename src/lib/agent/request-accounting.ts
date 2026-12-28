// src/lib/agent/request-accounting.ts
// Phase G §2 (G2): per-request execution accounting.
//
// Captures, for each agent request: LLM invocation count, model identity,
// static token estimates, tool definitions exposed, backend op count
// (sequential vs parallel), durations, errors/retries, and whether model
// inference was skipped. It is IN-PROCESS and LIGHTWEIGHT: no new analytics
// database or service. It reuses the existing audit sink (agent_traces) for
// the durable record and keeps a bounded rolling aggregator for p50/p95/p99.
//
// Security: it stores only request-level metadata + counts + durations. It
// NEVER logs passwords, session tokens, personal data, or full tool payloads.

import type { ResourceScope } from "./scope-resolver";

export interface RequestAccountingInput {
  requestId: string;
  userRef: string; // opaque internal reference (not PII-heavy)
  activeRole: string;
  institutionRef?: string | null;
  domain?: string;
  workflow?: string;
  requestType: "no_tool" | "deterministic_workflow" | "model_read" | "ambiguous" | "complex" | "write";
  /** How many times an LLM was actually invoked for this request. */
  llmInvocations: number;
  modelId: string;
  /** Static token estimates (labelled estimates, not measured counts). */
  inputTokensEst: number;
  outputTokensEst: number;
  cachedTokensEst?: number;
  /** Number of tool definitions exposed to the model. */
  toolsExposed: number;
  /** Backend operations. */
  backendOps: number;
  sequentialOps: number;
  parallelOps: number;
  toolErrors: number;
  retries: number;
  orchestrationMs: number;
  responseMs: number;
  cacheHit: boolean;
  modelInferenceSkipped: boolean;
  // ── Phase H exposure-funnel counters ──────────────────────────────────
  /** Size of the authorization-filtered eligible set (authorization filter). */
  authorizedCandidateCount?: number;
  /** Size of the request-relevance-filtered set (relevance filter). */
  relevantCandidateCount?: number;
  /** Number of tools actually selected by the model (Path C/D). */
  selectedToolCount?: number;
}

export type Percentile = "p50" | "p95" | "p99";

export interface AggregatedAccounting {
  count: number;
  llmInvocations: Record<Percentile, number>;
  backendOps: Record<Percentile, number>;
  orchestrationMs: Record<Percentile, number>;
  byDomain: Record<string, number>;
  byRequestType: Record<string, number>;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.round((p / 100) * (sorted.length - 1)));
  return sorted[idx];
}

/**
 * In-process rolling aggregator. Bounded (last N requests) so it cannot grow
 * unbounded; sufficient for lightweight analytics + p50/p95/p99. Not a
 * database — a second process has its own copy (same C1 property as the
 * governance store; cross-replica aggregation is a tracked follow-up).
 */
export class RequestAccounting {
  private buffer: RequestAccountingInput[] = [];
  private readonly max: number;

  constructor(maxBuffer = 5000) {
    this.max = maxBuffer;
  }

  record(input: RequestAccountingInput): void {
    this.buffer.push(input);
    if (this.buffer.length > this.max) this.buffer.shift();
  }

  aggregate(): AggregatedAccounting {
    const llm = this.buffer.map((r) => r.llmInvocations).sort((a, b) => a - b);
    const ops = this.buffer.map((r) => r.backendOps).sort((a, b) => a - b);
    const orch = this.buffer.map((r) => r.orchestrationMs).sort((a, b) => a - b);
    const byDomain: Record<string, number> = {};
    const byRequestType: Record<string, number> = {};
    for (const r of this.buffer) {
      if (r.domain) byDomain[r.domain] = (byDomain[r.domain] ?? 0) + 1;
      byRequestType[r.requestType] = (byRequestType[r.requestType] ?? 0) + 1;
    }
    return {
      count: this.buffer.length,
      llmInvocations: { p50: percentile(llm, 50), p95: percentile(llm, 95), p99: percentile(llm, 99) },
      backendOps: { p50: percentile(ops, 50), p95: percentile(ops, 95), p99: percentile(ops, 99) },
      orchestrationMs: { p50: percentile(orch, 50), p95: percentile(orch, 95), p99: percentile(orch, 99) },
      byDomain,
      byRequestType,
    };
  }
}

/** A module-level aggregator (in-process; not shared across replicas). */
export const requestAccounting = new RequestAccounting();

export type { ResourceScope };
