/**
 * lib/kernel — the autonomous campus persistence kernel.
 *
 * Single import surface for the 5 closed-loop services:
 *   catalog-cache         Redis-or-memory catalog TTL + invalidation
 *   outbox-relay          FOR UPDATE SKIP LOCKED domain-outbox dispatch
 *   deadline-ticker       1-minute curfew/SLA watch sweep
 *   llm-circuit-breaker   LLM fail-open SQL fallback
 *   r2-archival           cold archival + circular tombstone cascade
 *
 * Every function reads the LIVE gate_monitor table names (institutional_knowledge_chunks,
 * retention_archive_runs, routing_policies, llm_circuit_state, ...) — never the
 * spec's assumed clean-slate names.
 */

export * from "@/lib/kernel/catalog-cache";
export * from "@/lib/kernel/outbox-relay";
export * from "@/lib/kernel/deadline-ticker";
export * from "@/lib/kernel/llm-circuit-breaker";
export * from "@/lib/kernel/r2-archival";

import { runOutboxRelayPass } from "@/lib/kernel/outbox-relay";
import { runDeadlineSweepPass } from "@/lib/kernel/deadline-ticker";

export interface KernelTickResult {
  outbox: Awaited<ReturnType<typeof runOutboxRelayPass>>;
  deadline: Awaited<ReturnType<typeof runDeadlineSweepPass>>;
  at: string;
}

/**
 * One combined kernel tick: relay due outbox events, sweep due deadline
 * watches. Call this on a 1-minute interval (the worker container's
 * background loop, or the dev harness). Pure + idempotent.
 */
export async function runKernelTick(opts?: {
  outbox?: Parameters<typeof runOutboxRelayPass>[0];
  deadline?: Parameters<typeof runDeadlineSweepPass>[0];
}): Promise<KernelTickResult> {
  const [outbox, deadline] = await Promise.all([
    runOutboxRelayPass(opts?.outbox),
    runDeadlineSweepPass(opts?.deadline),
  ]);
  return { outbox, deadline, at: new Date().toISOString() };
}
