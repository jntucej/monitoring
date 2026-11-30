
import { NextResponse } from "next/server";
import { query } from "@/lib/postgres";

const PRIVATE_ONLY_CATEGORIES = ["condonation", "medical", "marks_dispute", "disciplinary", "fees"];

/**
 * enforceBridgePrivacy — rejects broadcast of private categories to public
 * class/dept chat.
 */
export async function enforceBridgePrivacy(
  category: string,
  target: "public" | "private",
): Promise<NextResponse | null> {
  if (target === "public" && PRIVATE_ONLY_CATEGORIES.includes(category)) {
    return NextResponse.json(
      { success: false, error: { code: "FORBIDDEN", message: `Category "${category}" is private-only; cannot broadcast to public chat.` } },
      { status: 403 },
    );
  }
  return null;
}

/**
 * withLlmCircuitBreaker — check if the LLM circuit is open.
 * When open, @agent routes to deterministic knowledge_chunks lookup.
 */
export async function withLlmCircuitBreaker(
  providerKey: string,
  failSec: number,
): Promise<{ circuitOpen: boolean; providerKey: string }> {
  const res = await query(
    `SELECT circuit_open, last_failure_at, consecutive_failures
     FROM public.llm_circuit_state WHERE provider_key = $1`,
    [providerKey],
  );
  if (res.rows.length === 0) return { circuitOpen: false, providerKey };

  const row = res.rows[0];
  if (row.circuit_open) return { circuitOpen: true, providerKey };

  // Check if we should open the circuit
  if (row.last_failure_at) {
    const elapsedSec = (Date.now() - new Date(row.last_failure_at).getTime()) / 1000;
    if (elapsedSec > failSec && row.consecutive_failures >= 3) {
      await query(
        "UPDATE public.llm_circuit_state SET circuit_open = TRUE WHERE provider_key = $1",
        [providerKey],
      );
      return { circuitOpen: true, providerKey };
    }
  }

  return { circuitOpen: false, providerKey };
}
