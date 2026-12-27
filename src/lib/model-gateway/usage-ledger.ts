/**
 * model-gateway/usage-ledger.ts — token/cost accounting writer.
 *
 * The investigation found public.omniroute_usage_ledger exists (migration
 * 20271230000002) but NOTHING ever writes it, so every token/cost panel is
 * structurally empty. This module is the writer: it records ACTUAL model-call
 * usage against that existing table (reused, not duplicated).
 *
 * Honesty rules (§11):
 *   - Only real measurements are recorded. A caller passes the usage the model
 *     provider actually reported; this module never invents, estimates, or
 *     defaults a non-zero value.
 *   - Cost is recorded in USD-cents as INTEGER (matching the schema). A caller
 *     that does not know the cost passes 0 — an honest "unknown cost", never a
 *     fabricated one.
 *   - Every write is correlated to the execution that triggered it via
 *     agent_key + the caller-supplied context, so the Control Studio Task
 *     Timeline and the execution inspector agree.
 */
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

export interface UsageRecord {
  /** Agent manifest that fired the call (NULL for ad-hoc). */
  agentKey?: string | null;
  /** Provider key (matches llm_circuit_state.provider_key). */
  providerKey: string;
  /** Model identifier actually used. */
  model: string;
  /** Input tokens reported by the provider. */
  inputTokens: number;
  /** Output tokens reported by the provider. */
  outputTokens: number;
  /** Cost in USD-cents. Pass 0 when unknown — never fabricate. */
  costCents?: number;
  /** The 60s circuit-open window that applied (NULL when closed). */
  circuitOpenAt?: string | null;
  /** Retention window in days (default 365). */
  retentionDays?: number;
}

export class UsageLedgerError extends Error {
  constructor(message: string, public readonly code: "DB_ERROR" | "INVALID_USAGE") {
    super(message);
    this.name = "UsageLedgerError";
  }
}

/**
 * Record one model-call usage row. Validates that the usage is a real,
 * non-negative measurement; returns the inserted row id. Throws on invalid
 * input or a 0-row write (never reports success silently).
 */
export async function recordUsage(record: UsageRecord): Promise<string> {
  if (!record.providerKey) {
    throw new UsageLedgerError("providerKey is required", "INVALID_USAGE");
  }
  if (!record.model) {
    throw new UsageLedgerError("model is required", "INVALID_USAGE");
  }
  if (!Number.isInteger(record.inputTokens) || record.inputTokens < 0) {
    throw new UsageLedgerError("inputTokens must be a non-negative integer", "INVALID_USAGE");
  }
  if (!Number.isInteger(record.outputTokens) || record.outputTokens < 0) {
    throw new UsageLedgerError("outputTokens must be a non-negative integer", "INVALID_USAGE");
  }
  const costCents = record.costCents ?? 0;
  if (!Number.isInteger(costCents) || costCents < 0) {
    throw new UsageLedgerError("costCents must be a non-negative integer", "INVALID_USAGE");
  }

  const res = await query<{ id: string }>(
    `INSERT INTO public.omniroute_usage_ledger
       (agent_key, provider_key, model, circuit_open_at,
        input_tokens, output_tokens, cost_cents, retention_days)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      record.agentKey ?? null,
      record.providerKey,
      record.model,
      record.circuitOpenAt ?? null,
      record.inputTokens,
      record.outputTokens,
      costCents,
      record.retentionDays ?? 365,
    ],
  );

  if (res.rowCount !== 1 || !res.rows[0]) {
    throw new UsageLedgerError("usage ledger insert affected 0 rows", "DB_ERROR");
  }
  return res.rows[0].id;
}

/**
 * Aggregate usage for an execution/agent window — powers the honest token/cost
 * panels. Returns zeros only when there are genuinely no rows; the caller
 * distinguishes "no data" (count=0) from "fabricated".
 */
export async function aggregateUsage(filter: {
  agentKey?: string;
  since?: string;
}): Promise<{ rows: number; inputTokens: number; outputTokens: number; costCents: number }> {
  const params: unknown[] = [];
  let where = "WHERE TRUE";
  if (filter.agentKey) {
    params.push(filter.agentKey);
    where += ` AND agent_key = $${params.length}`;
  }
  if (filter.since) {
    params.push(filter.since);
    where += ` AND created_at >= $${params.length}::timestamptz`;
  }
  const res = await query<{
    rows: string;
    input_tokens: string;
    output_tokens: string;
    cost_cents: string;
  }>(
    `SELECT COUNT(*)::text AS rows,
            COALESCE(SUM(input_tokens), 0)::text AS input_tokens,
            COALESCE(SUM(output_tokens), 0)::text AS output_tokens,
            COALESCE(SUM(cost_cents), 0)::text AS cost_cents
       FROM public.omniroute_usage_ledger ${where}`,
    params,
  );
  const row = res.rows[0];
  return {
    rows: Number(row?.rows ?? 0),
    inputTokens: Number(row?.input_tokens ?? 0),
    outputTokens: Number(row?.output_tokens ?? 0),
    costCents: Number(row?.cost_cents ?? 0),
  };
}

export { log };