/**
 * src/lib/intelligence/incidents/events.ts
 *
 * Append-only incident event log. Every state transition and action on an
 * incident is recorded as an immutable event. This is the audit trail for
 * the incident lifecycle (Phase 2.5).
 *
 * Stored in public.alerts.detail JSON as an `events` array (since the alerts
 * table has no dedicated event table and no migrations are allowed per Phase
 * 2 constraints — existing infrastructure only).
 */

import { query } from "@/lib/postgres";
import type { IncidentState } from "./lifecycle";

export interface IncidentEvent {
  id: string;
  incident_id: string;
  type: "state_change" | "action" | "verification" | "note";
  from_state: IncidentState | null;
  to_state: IncidentState | null;
  actor: string | null;
  timestamp: string;
  metadata: Record<string, unknown>;
}

/** Append an event to an incident's audit trail. */
export async function appendIncidentEvent(
  incidentId: string,
  event: Omit<IncidentEvent, "id">,
): Promise<void> {
  const current = await getIncidentDetail(incidentId);
  if (!current) return;

  const events: IncidentEvent[] = Array.isArray(current.events) ? current.events : [];
  const newEvent: IncidentEvent = {
    id: `evt-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString()}`,
    ...event,
    timestamp: new Date().toISOString(),
  };
  events.push(newEvent);

  await query(
    `UPDATE public.alerts SET detail = $2::text, timestamp = NOW() WHERE id = $1`,
    [
      incidentId,
      JSON.stringify({ ...current, events }),
    ],
  );
}

/** Get all events for an incident. */
export async function listIncidentEvents(incidentId: string): Promise<IncidentEvent[]> {
  const current = await getIncidentDetail(incidentId);
  if (!current) return [];
  return Array.isArray(current.events) ? current.events : [];
}

/** Internal: read raw detail JSON from alerts. */
async function getIncidentDetail(incidentId: string): Promise<Record<string, unknown> | null> {
  const { rows } = await query(
    `SELECT detail FROM public.alerts WHERE id = $1`,
    [incidentId],
  );
  if (!rows[0]) return null;
  const detail = rows[0].detail;
  if (!detail) return {};
  try {
    return typeof detail === "string" ? JSON.parse(detail) : detail;
  } catch {
    return {};
  }
}
