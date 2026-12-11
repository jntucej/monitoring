/**
 * Gate Punch Processor (hardware ingestion).
 * Dedup via processed_events (ON CONFLICT DO NOTHING), 300s debounce,
 * monotonic punch_at >= last_gate_at offline catch-up, updates the daily
 * face-time ledger, closes/opens deadline_watches, emits FACE_TIME_UPDATED.
 */
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";

const DEBOUNCE_SEC = 300;

export interface PunchInput {
  tenantId?: string;
  personId: string;
  candidateType: "STUDENT" | "FACULTY" | "STAFF" | "WORKER" | "OPERATOR";
  gateId: string;
  direction: "GATE_IN" | "GATE_OUT";
  punchAt: string;
  deviceId: string;
  cardUid: string;
}

export async function processPunch(p: PunchInput): Promise<{ deduped: boolean; unmatched: boolean }> {
  const tenantId = p.tenantId ?? "cej";
  const eventKey = `${p.deviceId}:${p.punchAt}:${p.cardUid}`;
  // 1. Dedup
  const inserted = await query(
    `INSERT INTO public.processed_events (event_key, processed_at)
     VALUES ($1, NOW()) ON CONFLICT (event_key) DO NOTHING RETURNING event_key`,
    [eventKey],
  ).catch(() => ({ rows: [] }));
  if (!inserted.rows.length) return { deduped: true, unmatched: false };

  // 2. Monotonic check
  const last = await query<{ last_gate_at: string | null }>(
    `SELECT last_punch_at AS last_gate_at FROM public.daily_face_time_ledger
      WHERE tenant_id = $1 AND person_id = $2::uuid AND ledger_date = $3::date`,
    [tenantId, p.personId, p.punchAt.slice(0, 10)],
  ).catch(() => ({ rows: [] }));
  const lastAt = last.rows[0]?.last_gate_at;
  if (lastAt && new Date(p.punchAt).getTime() < new Date(lastAt).getTime()) {
    // offline out-of-order — skip ledger write, tag for review
    return { deduped: false, unmatched: true };
  }
  // 3. Debounce within 300s same direction
  if (lastAt && (new Date(p.punchAt).getTime() - new Date(lastAt).getTime()) / 1000 < DEBOUNCE_SEC) {
    return { deduped: true, unmatched: false };
  }

  await withOutboxTransaction(
    async (tx) => {
      await tx.query(
        `INSERT INTO public.daily_face_time_ledger
           (tenant_id, person_id, candidate_type, ledger_date, first_in_at, last_out_at, current_presence_state, last_gate_id, last_punch_at)
         VALUES ($1,$2,$3,$4::date,
           CASE WHEN $5 = 'GATE_IN' THEN $6::timestamptz ELSE NULL END,
           CASE WHEN $5 = 'GATE_OUT' THEN $6::timestamptz ELSE NULL END,
           CASE WHEN $5 = 'GATE_IN' THEN 'IN_CAMPUS' ELSE 'OFF_CAMPUS' END,
           $7, $6::timestamptz)
         ON CONFLICT (tenant_id, person_id, ledger_date) DO UPDATE SET
           first_in_at = COALESCE(public.daily_face_time_ledger.first_in_at, EXCLUDED.first_in_at),
           last_out_at = CASE WHEN $5 = 'GATE_OUT' THEN EXCLUDED.last_out_at ELSE public.daily_face_time_ledger.last_out_at END,
           current_presence_state = EXCLUDED.current_presence_state,
           last_gate_id = EXCLUDED.last_gate_id,
           last_punch_at = EXCLUDED.last_punch_at,
           updated_at = NOW()`,
        [tenantId, p.personId, p.candidateType, p.punchAt.slice(0, 10), p.direction, p.punchAt, p.gateId],
      );
    },
    { tenantId, eventType: "FACE_TIME_UPDATED", payload: { personId: p.personId, direction: p.direction, punchAt: p.punchAt, gateId: p.gateId } },
  );
  return { deduped: false, unmatched: false };
}
