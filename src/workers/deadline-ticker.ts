
import { query } from "@/lib/postgres";

/**
 * 1-Minute Deadline Ticker:
 *   - Sweeps deadline_watches WHERE status = 'OPEN' AND due_at <= NOW()
 *   - Flips to BREACHED
 *   - Emits CURFEW_OVERDUE, VISITOR_OVERSTAY, or SLA_BREACHED
 *   - Advances escalation_step along routing_policies.escalation_chain[]
 */
export async function deadlineTickerTick() {
  const res = await query(
    `SELECT id, tenant_id, watch_type, entity_id, assigned_role,
            escalation_step, policy_version_id
     FROM public.deadline_watches
     WHERE status = 'OPEN' AND due_at <= NOW()
     ORDER BY due_at ASC
     LIMIT 100`,
  );

  for (const row of res.rows) {
    const eventType = row.watch_type === "curfew" ? "CURFEW_OVERDUE"
                     : row.watch_type === "visitor" ? "VISITOR_OVERSTAY"
                     : "SLA_BREACHED";

    // Advance escalation step
    const newStep = row.escalation_step + 1;

    await query(
      `UPDATE public.deadline_watches
       SET status = 'BREACHED', escalation_step = $2
       WHERE id = $1`,
      [row.id, newStep],
    );

    // Emit to domain_outbox
    await query(
      `INSERT INTO public.domain_outbox (tenant_id, event_type, scope_filter, payload, status)
       VALUES ($1, $2, $3, $4, 'PENDING')`,
      [row.tenant_id, eventType,
       JSON.stringify({ entity_id: row.entity_id, assigned_role: row.assigned_role }),
       JSON.stringify({ watch_id: row.id, breach_step: newStep, due_at: row.due_at })],
    );
  }

  if (res.rows.length > 0) {
    console.log(`[deadline-ticker] breached ${res.rows.length} watches`);
  }
}

// Run on a 60s timer
if (typeof setInterval !== "undefined" && process.env.DEADLINE_TICKER_ENABLED === "true") {
  setInterval(() => {
    deadlineTickerTick().catch((e) => console.error("[deadline-ticker]", e));
  }, 60_000);
}
