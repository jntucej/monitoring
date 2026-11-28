/**
 * lib/kernel — the autonomous campus persistence kernel.
 *
 * SINGLE SOURCE OF TRUTH: the worker container (`worker/index.mjs`) already
 * runs the closed-loop jobs on timers —
 *   outbox-relay        (30s)   worker/jobs/outbox_relay.js
 *   deadline-sweep      (1min)  worker/jobs/deadline_sweep.js
 *   retention-cold-archive (1h) worker/jobs/retention_cold_archive.js
 *   agent-loop          (5min)  worker/jobs/agent_loop.js
 *
 * The Next API layer must NOT carry a 2nd divergent SQL engine (that was the
 * lib/kernel duplication bug — two relays racing the same domain_outbox rows).
 * Instead, the in-process surfaces below DELEGATE to the worker job modules at
 * RUNTIME (dynamic import of the .mjs), so there is exactly one implementation
 * of the relay/sweep/archival SQL. The 2 genuinely in-process services that
 * have no worker counterpart stay as real modules:
 *   catalog-cache         Redis-or-memory catalog TTL + invalidation
 *   llm-circuit-breaker   LLM fail-open SQL fallback
 */

export * from "@/lib/kernel/catalog-cache";
export * from "@/lib/kernel/llm-circuit-breaker";

/* ------------------------------------------------------------------ */
/* Delegation adapters — run the worker's job, not a 2nd SQL engine.  */
/* The worker jobs live in ../../worker/jobs/*.js (outside the Next   */
/* build `include`), so we import them dynamically at runtime.        */
/* ------------------------------------------------------------------ */

const WORKER_JOBS = "../../worker/jobs";

async function workerJob(name: string) {
  // Runtime-only import: keeps tsc's build `include` clean while letting the
  // dev harness / API tick use the worker's single-source SQL.
  const mod: any = await import(`file:///${process.cwd()}/${WORKER_JOBS}/${name}.js`);
  return mod;
}

export interface OutboxRelayResult { relayed: number; dlq: number; at: string }
export interface DeadlineSweepResult { resolved: number; breached: number; at: string }
export interface RetentionArchiveResult { archived: number; tombstoned: number; at: string }

/**
 * One outbox relay pass. Delegates to worker/jobs/outbox_relay.js — the SAME
 * FOR UPDATE SKIP LOCKED + json-logic ECA dispatch the worker loop runs, so
 * the dev harness and the prod worker share one implementation.
 */
export async function runOutboxRelayPass(opts?: { limit?: number }): Promise<OutboxRelayResult> {
  const { runOutboxRelay } = await workerJob("outbox_relay");
  const out: any = await runOutboxRelay({ limit: opts?.limit });
  return {
    relayed: out?.relayed ?? out?.sent ?? 0,
    dlq: out?.deadLettered ?? out?.dlq ?? 0,
    at: new Date().toISOString(),
  };
}

/**
 * One deadline-watch sweep. Delegates to worker/jobs/deadline_sweep.js — the
 * same curfew/SLA sweep the worker's 1-minute loop runs.
 */
export async function runDeadlineSweepPass(opts?: { limit?: number }): Promise<DeadlineSweepResult> {
  const { runDeadlineSweep } = await workerJob("deadline_sweep");
  const out: any = await runDeadlineSweep({ limit: opts?.limit });
  return {
    resolved: out?.resolved ?? 0,
    breached: out?.breached ?? 0,
    at: new Date().toISOString(),
  };
}

/**
 * One retention cold-archive pass. Delegates to
 * worker/jobs/retention_cold_archive.js — the same R2 archival + circular
 * tombstone cascade the worker's hourly job runs.
 */
export async function runRetentionColdArchivePass(): Promise<RetentionArchiveResult> {
  const { runRetentionColdArchive } = await workerJob("retention_cold_archive");
  const out: any = await runRetentionColdArchive();
  return {
    archived: out?.archived ?? 0,
    tombstoned: out?.tombstoned ?? 0,
    at: new Date().toISOString(),
  };
}

export interface KernelTickResult {
  outbox: OutboxRelayResult;
  deadline: DeadlineSweepResult;
  at: string;
}

/**
 * One combined kernel tick (dev harness / API in-process path): relay due
 * outbox events + sweep due deadline watches. Pure + idempotent, and it
 * shares the worker's single-source SQL rather than duplicating it.
 */
export async function runKernelTick(opts?: {
  outbox?: { limit?: number };
  deadline?: { limit?: number };
}): Promise<KernelTickResult> {
  const [outbox, deadline] = await Promise.all([
    runOutboxRelayPass(opts?.outbox),
    runDeadlineSweepPass(opts?.deadline),
  ]);
  return { outbox, deadline, at: new Date().toISOString() };
}
