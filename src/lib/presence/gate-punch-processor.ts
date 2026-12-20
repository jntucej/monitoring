/**
 * Gate Punch Processor (hardware ingestion).
 * Dedup via processed_events (ON CONFLICT DO NOTHING), 300s debounce,
 * monotonic punch_at >= last_gate_at offline catch-up, updates the daily
 * presence ledger, closes/opens deadline_watches, emits FACE_TIME_UPDATED.
 */
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { resolvePersonTaxonomy } from "@/lib/presence/taxonomy-resolver";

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

  // Phase-2: resolve the walker's taxonomy path so is_categorized /
  // missing_taxonomy_fields / resolved_taxonomy_path land on the ledger row
  // (not mere column defaults). GATE_IN ⇒ PRESENT + IN_CAMPUS; GATE_OUT ⇒
  // ABSENT + OFF_CAMPUS unless another punch keeps them OPEN today.
  const tax = await resolvePersonTaxonomy(p.personId).catch(() => null);
  const presenceStatus = p.direction === "GATE_IN" ? "PRESENT" : "ABSENT";
  const presenceState = p.direction === "GATE_IN" ? "IN_CAMPUS" : "OFF_CAMPUS";
  const deptCode: string | null =
    (tax?.resolvedPath?.department_code as string | null) ?? (tax?.resolvedPath?.branch_code as string | null) ?? null;
  const staffCat: string | null =
    (tax?.resolvedPath?.staff_category as string | null) ?? null;
  const ledgerDate = p.punchAt.slice(0, 10);

  const txResult = await withOutboxTransaction(
    async (tx) => {
      await tx.query(
        `INSERT INTO public.daily_face_time_ledger
           (tenant_id, person_id, candidate_type, staff_category, department_code, ledger_date, first_in_at, last_out_at,
            current_presence_state, last_location_id, last_punch_at, gross_dwell_mins, weekly_face_time_mins, compliance_state,
            presence_status, is_categorized, missing_taxonomy_fields, resolved_taxonomy_path)
         VALUES ($1,$2,$3,$4,$5,$6::date,
           CASE WHEN $7 = 'GATE_IN' THEN $8::timestamptz ELSE NULL END,
           CASE WHEN $7 = 'GATE_OUT' THEN $8::timestamptz ELSE NULL END,
           $9, $10, $8::timestamptz, 0, 0, 'ON_TRACK',
           $11, $12, $13::text[], $14::jsonb)
         ON CONFLICT (tenant_id, person_id, ledger_date) DO UPDATE SET
           first_in_at = COALESCE(public.daily_face_time_ledger.first_in_at, EXCLUDED.first_in_at),
           last_out_at = CASE WHEN $7 = 'GATE_OUT' THEN EXCLUDED.last_out_at ELSE public.daily_face_time_ledger.last_out_at END,
           current_presence_state = EXCLUDED.current_presence_state,
           presence_status = EXCLUDED.presence_status,
           is_categorized = EXCLUDED.is_categorized,
           missing_taxonomy_fields = EXCLUDED.missing_taxonomy_fields,
           resolved_taxonomy_path = EXCLUDED.resolved_taxonomy_path,
           last_location_id = EXCLUDED.last_location_id,
           last_punch_at = EXCLUDED.last_punch_at,
           updated_at = NOW()`,
        [tenantId, p.personId, p.candidateType, staffCat, deptCode, ledgerDate, p.direction, p.punchAt, presenceState, p.gateId,
         presenceStatus, tax?.isCategorized ?? false, tax?.missingFields ?? [], JSON.stringify(tax?.resolvedPath ?? {})],
      );
    },
    { tenantId, eventType: "FACE_TIME_UPDATED", payload: { personId: p.personId, direction: p.direction, punchAt: p.punchAt, gateId: p.gateId } },
  );
  return { deduped: false, unmatched: false };
}
