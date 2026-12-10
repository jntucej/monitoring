import { query } from "@/lib/postgres";

/**
 * Real webhook/event source: `domain_outbox` (the transactional outbox that
 * every domain event + the Falco/autopilot bridge publish to). Production
 * replacement for `sampleWebhooksDataset()`.
 */

export interface OutboxEventRow {
  event_type: string;
  status: string;
  created_at: string;
}

/** Daily outbox event counts for the trailing `days`, ordered oldest→newest. */
export async function countEventsByDay(days = 14): Promise<{ day: string; total: number }[]> {
  const { rows } = await query<{ day: string; total: number }>(
    `SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day,
            COUNT(*)::int AS total
     FROM domain_outbox
     WHERE created_at >= now() - make_interval(days => $1)
     GROUP BY to_char(date_trunc('day', created_at), 'YYYY-MM-DD')
     ORDER BY day ASC`,
    [days],
  );
  const map = new Map(rows.map((r) => [r.day, r.total]));
  const out: { day: string; total: number }[] = [];
  const d = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(d);
    dt.setDate(d.getDate() - i);
    out.push({ day: dt.toISOString().slice(0, 10), total: map.get(dt.toISOString().slice(0, 10)) ?? 0 });
  }
  return out;
}

/** DEAD_LETTER outbox events in the window — the real "anomalies". */
export async function findDeadLetters(days = 14): Promise<OutboxEventRow[]> {
  const { rows } = await query<OutboxEventRow>(
    `SELECT event_type, status, created_at
     FROM domain_outbox
     WHERE created_at >= now() - make_interval(days => $1)
       AND status = 'DEAD_LETTER'
     ORDER BY created_at DESC
     LIMIT 100`,
    [days],
  );
  return rows;
}
