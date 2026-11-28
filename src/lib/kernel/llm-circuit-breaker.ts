import { getPostgresPool } from "@/lib/postgres";

/**
 * lib/kernel/llm-circuit-breaker.ts
 *
 * LLM circuit breaker (Production Persistence Spec §3.4).
 *
 * Tracks consecutive LLM health failures in llm_circuit_state (per provider).
 * When consecutive_failures crosses llm_circuit_fail_sec, flips circuit_open so
 * @agent routes to the deterministic knowledge_chunks SQL lookup instead of the
 * LLM. Probes every ~30s to auto-recover.
 *
 * Live table: llm_circuit_state(provider_key, circuit_open, consecutive_failures,
 *   last_failure_at, last_success_at, half_open_probe_at, updated_at)
 */

export interface CircuitState {
  providerKey: string;
  circuitOpen: boolean;
  consecutiveFailures: number;
  lastFailureAt: string | null;
  lastSuccessAt: string | null;
}

async function readState(providerKey: string): Promise<CircuitState> {
  const pool = await getPostgresPool();
  const res = await pool.query(
    `SELECT circuit_open, consecutive_failures, last_failure_at, last_success_at
       FROM llm_circuit_state WHERE provider_key = $1`,
    [providerKey],
  );
  const r = res.rows[0] as any;
  return {
    providerKey,
    circuitOpen: r?.circuit_open ?? false,
    consecutiveFailures: Number(r?.consecutive_failures ?? 0),
    lastFailureAt: r?.last_failure_at ?? null,
    lastSuccessAt: r?.last_success_at ?? null,
  };
}

async function upsertState(s: CircuitState): Promise<void> {
  const pool = await getPostgresPool();
  await pool.query(
    `INSERT INTO llm_circuit_state
       (provider_key, circuit_open, consecutive_failures,
        last_failure_at, last_success_at, updated_at)
     VALUES ($1, $2, $3,
             CASE WHEN $4::boolean THEN now() ELSE last_failure_at END,
             CASE WHEN $5::boolean THEN now() ELSE last_success_at END,
             now())
     ON CONFLICT (provider_key) DO UPDATE
       SET circuit_open = EXCLUDED.circuit_open,
           consecutive_failures = EXCLUDED.consecutive_failures,
           last_failure_at = COALESCE(EXCLUDED.last_failure_at, llm_circuit_state.last_failure_at),
           last_success_at = COALESCE(EXCLUDED.last_success_at, llm_circuit_state.last_success_at),
           updated_at = now()`,
    [
      s.providerKey,
      s.circuitOpen,
      s.consecutiveFailures,
      false,
      false,
    ],
  );
}

const FAIL_THRESHOLD = Number(process.env.LLM_CIRCUIT_FAIL_THRESHOLD ?? 3);

/** Record an LLM failure. Returns the new state; closes the circuit if
 * consecutive_failures >= FAIL_THRESHOLD. */
export async function recordLlmFailure(
  providerKey = "omni",
): Promise<CircuitState> {
  const s = await readState(providerKey);
  s.consecutiveFailures += 1;
  s.lastFailureAt = new Date().toISOString();
  s.circuitOpen = s.consecutiveFailures >= FAIL_THRESHOLD;
  await upsertState({
    ...s,
    lastFailureAt: s.lastFailureAt ?? null,
    lastSuccessAt: s.lastSuccessAt,
  });
  return s;
}

/** Record an LLM success. Resets the failure counter and re-closes the circuit. */
export async function recordLlmSuccess(
  providerKey = "omni",
): Promise<CircuitState> {
  const s = await readState(providerKey);
  s.consecutiveFailures = 0;
  s.circuitOpen = false;
  s.lastSuccessAt = new Date().toISOString();
  await upsertState({
    ...s,
    lastFailureAt: s.lastFailureAt,
  });
  return s;
}

/**
 * Probe the circuit for auto-recovery: a half-open probe after ~30s that
 * succeeds re-closes; a failed probe re-opens. Callers invoke this from the
 * @agent path before deciding SQL-fallback vs. LLM.
 */
export async function shouldUseSqlFallback(
  providerKey = "omni",
): Promise<{ fallback: boolean; state: CircuitState }> {
  const s = await readState(providerKey);
  if (!s.circuitOpen) return { fallback: false, state: s };
  // Half-open: if it's been > 30s since the last probe, allow one LLM try.
  const probeWindowMs = Number(process.env.LLM_CIRCUIT_PROBE_SEC ?? 30) * 1000;
  const lastProbe = s.lastFailureAt ? new Date(s.lastFailureAt).getTime() : 0;
  const allowProbe = Date.now() - lastProbe >= probeWindowMs;
  return { fallback: !allowProbe, state: s };
}
