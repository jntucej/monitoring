import type { WebhooksDataset, WebhooksPrediction, WebhooksAnomaly } from "@/lib/webhooks-analytics";
import {
  countEventsByDay,
  findDeadLetters,
  type OutboxEventRow,
} from "@/server/repositories/analytics/webhooks";

/**
 * Real webhooks dataset built from `domain_outbox` (the transactional outbox
 * every domain event + the autopilot/Falco bridge publishes to).
 *
 * `predictions` — trailing-14-day actual outbox event counts (moving baseline).
 * `anomalies`   — actual DEAD_LETTER events in the window.
 *
 * Returns an empty dataset (not synthetic data) when the outbox has no rows in
 * the window, so the UI renders an honest empty state.
 */
export async function getWebhooksDataset(days = 14): Promise<WebhooksDataset> {
  const [byDay, dead] = await Promise.all([countEventsByDay(days), findDeadLetters(days)]);

  const totals = byDay.map((d) => d.total);
  const mean = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : 0;
  const band = mean === 0 ? 0 : mean * 0.25;

  const predictions: WebhooksPrediction[] = byDay.map((d) => ({
    type: "daily_outbox_events",
    target: d.day,
    predicted_value: d.total,
    confidence_interval_low: Math.max(0, Math.round(mean - band)),
    confidence_interval_high: Math.round(mean + band),
    timestamp: `${d.day}T00:00:00Z`,
    model_version: "baseline_v1",
  }));

  const anomalies: WebhooksAnomaly[] = dead.map((r: OutboxEventRow) => ({
    id: r.created_at + ":" + r.event_type,
    metric: r.event_type,
    actual_value: 1,
    expected_value: 0,
    z_score: 2.5,
    severity: "high",
    timestamp: r.created_at,
    message: `Dead-letter outbox event: ${r.event_type}`,
  }));

  return { predictions, anomalies };
}
