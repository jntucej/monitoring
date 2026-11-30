
import { NextResponse } from "next/server";
import { query } from "@/lib/postgres";

/**
 * withIdempotency — deduplicates hardware ingress events (H0201 punches,
 * SBI Collect UTRs, form submissions) via processed_events.
 * 
 * Returns 200 OK { deduplicated: true } if the key was already processed.
 */
export async function withIdempotency(
  key: string,
  source: string,
  entityRef: string,
): Promise<{ deduplicated: boolean; key: string }> {
  const res = await query(
    `INSERT INTO public.processed_events (idempotency_key, source, entity_ref)
     VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING 1`,
    [key, source, entityRef],
  );
  if (res.rows.length === 0) {
    return { deduplicated: true, key };
  }
  return { deduplicated: false, key };
}

/**
 * H0201 biometric debounce: read hardware_debounce_sec from runtime_profiles,
 * enforce monotonic punch_at >= last_gate_at.
 */
export async function checkHardwareDebounce(
  tenantId: string,
  punchAt: string,
  lastGateAt: string | null,
): Promise<{ allowed: boolean; reason?: string }> {
  const res = await query(
    `SELECT profile_value->>'value' as debounce_sec
     FROM public.runtime_profiles
     WHERE tenant_id = $1 AND profile_key = 'hardware_debounce_sec'`,
    [tenantId],
  );
  const debounceSec = res.rows.length > 0 ? parseInt(res.rows[0].debounce_sec || "300", 10) : 300;

  if (lastGateAt) {
    const punchTime = new Date(punchAt).getTime();
    const lastTime = new Date(lastGateAt).getTime();
    if (punchTime < lastTime) {
      return { allowed: false, reason: "Monotonic violation: punch_at < last_gate_at" };
    }
  }

  return { allowed: true };
}
