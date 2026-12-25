/**
 * src/lib/intelligence/incidents/lifecycle.ts
 *
 * Incident lifecycle engine for Phase 2.
 *
 * States: OPEN → ACKNOWLEDGED → INVESTIGATING → CONTAINMENT → VERIFYING → RESOLVED
 * Additional: FALSE_POSITIVE, DUPLICATE, SUPPRESSED, REOPENED
 *
 * Severity (S1-S4) and Confidence (LOW/MEDIUM/HIGH/CONFIRMED) are separate,
 * independent classifications per the Phase 2 spec.
 *
 * Persistence: Postgres public.alerts table (existing, verified in Phase 0).
 * The alerts table schema: id(uuid), severity, title, message, timestamp,
 * resolved, resource_type, detail(text JSON), created_by. Incident metadata
 * (rule_id, dedup_key, confidence, state, actions, etc.) is stored in the
 * `detail` JSONB text column and/or derived fields. Incidents are never stored
 * in api_metrics (metrics != incidents).
 */

import { query } from "@/lib/postgres";
import type { NormalizedEvent } from "../events/schema";

export type IncidentState =
  | "OPEN"
  | "ACKNOWLEDGED"
  | "INVESTIGATING"
  | "CONTAINMENT"
  | "VERIFYING"
  | "RESOLVED"
  | "FALSE_POSITIVE"
  | "DUPLICATE"
  | "SUPPRESSED"
  | "REOPENED";

export type IncidentSeverity = "S1" | "S2" | "S3" | "S4";

export type IncidentConfidence = "LOW" | "MEDIUM" | "HIGH" | "CONFIRMED";

export interface Incident {
  id: string;
  rule_id: string;
  rule_version: number;
  rule_name: string;
  category: string;
  severity: IncidentSeverity;
  confidence: IncidentConfidence;
  state: IncidentState;
  title: string;
  description: string;
  evidence: Record<string, unknown>;
  affected_roles: string[];
  affected_resources: string[];
  affected_workflows: string[];
  first_observed: string;
  last_observed: string;
  detection_source: string;
  dedup_key: string;
  response_policy_id: string | null;
  notification_policy_id: string | null;
  actions_taken: string[];
  verification_status: "pending" | "passed" | "failed" | "not_required";
  created_at: string;
  updated_at: string;
}

const ALLOWED_TRANSITIONS: Record<IncidentState, IncidentState[]> = {
  OPEN: ["ACKNOWLEDGED", "FALSE_POSITIVE", "DUPLICATE", "SUPPRESSED"],
  ACKNOWLEDGED: ["INVESTIGATING", "FALSE_POSITIVE", "DUPLICATE", "SUPPRESSED"],
  INVESTIGATING: ["CONTAINMENT", "FALSE_POSITIVE", "DUPLICATE", "SUPPRESSED"],
  CONTAINMENT: ["VERIFYING", "FALSE_POSITIVE", "DUPLICATE", "SUPPRESSED"],
  VERIFYING: ["RESOLVED", "INVESTIGATING", "REOPENED"],
  RESOLVED: ["REOPENED"],
  FALSE_POSITIVE: ["REOPENED"],
  DUPLICATE: ["REOPENED"],
  SUPPRESSED: ["REOPENED"],
  REOPENED: ["INVESTIGATING", "CONTAINMENT", "VERIFYING", "RESOLVED"],
};

/** Severity text used by the alerts table check constraint. */
const SEVERITY_TEXT: Record<IncidentSeverity, string> = {
  S1: "critical",
  S2: "high",
  S3: "medium",
  S4: "low",
};

/** Map detection severity (S1-S4) to alerts-table severity text. */
function mapSeverityToText(sev: IncidentSeverity): string {
  return SEVERITY_TEXT[sev];
}

/** Map alerts-table severity text back to IncidentSeverity. */
function mapSeverityFromText(text: string): IncidentSeverity {
  switch (text) {
    case "critical": return "S1";
    case "high": return "S2";
    case "medium": return "S3";
    case "low": return "S4";
    default: return "S3";
  }
}

/** Extract incident detail JSON from the alerts.detail text column. */
function detailFromRow(row: any): Record<string, unknown> {
  if (!row.detail) return {};
  try {
    const parsed = typeof row.detail === "string" ? JSON.parse(row.detail) : row.detail;
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asStringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? (value.filter((v) => typeof v === "string") as string[]) : [];
}

function mapRowToIncident(row: any): Incident {
  const detail = detailFromRow(row);
  return {
    id: row.id,
    rule_id: asString(detail.rule_id),
    rule_version: Number(detail.rule_version) || 1,
    rule_name: row.title,
    category: asString(detail.category) ?? row.resource_type ?? "security",
    severity: mapSeverityFromText(row.severity),
    confidence: (detail.confidence as IncidentConfidence) ?? "MEDIUM",
    state: (detail.state as IncidentState) ?? "OPEN",
    title: row.title,
    description: row.message,
    evidence: asRecord(detail.evidence),
    affected_roles: asStringArray(detail.affected_roles),
    affected_resources: asStringArray(detail.affected_resources),
    affected_workflows: asStringArray(detail.affected_workflows),
    first_observed: asString(detail.first_observed) ?? row.timestamp,
    last_observed: asString(detail.last_observed) ?? row.timestamp,
    detection_source: asString(detail.detection_source) ?? "alerts_table",
    dedup_key: asString(detail.dedup_key) ?? row.resource_type ?? "",
    response_policy_id: asStringOrNull(detail.response_policy_id),
    notification_policy_id: asStringOrNull(detail.notification_policy_id),
    actions_taken: asStringArray(detail.actions_taken),
    verification_status: (detail.verification_status as Incident["verification_status"]) ?? "not_required",
    created_at: row.timestamp,
    updated_at: asString(detail.updated_at) ?? row.timestamp,
  };
}

/**
 * Create a new incident from a detection input. Checks dedup: if an open
 * incident with the same dedup_key already exists within 24 hours, update it
 * instead of creating a duplicate.
 */
export async function createIncident(input: {
  rule_id: string;
  rule_version: number;
  rule_name: string;
  category: string;
  severity: IncidentSeverity;
  confidence: IncidentConfidence;
  title: string;
  description: string;
  evidence: Record<string, unknown>;
  affected_roles?: string[];
  affected_resources?: string[];
  affected_workflows?: string[];
  detection_source: string;
  dedup_key: string;
  response_policy_id?: string | null;
  notification_policy_id?: string | null;
  matching_events: NormalizedEvent[];
}): Promise<{ incident: Incident; isNew: boolean }> {
  const now = new Date().toISOString();

  // Dedup: check for existing unresolved incident with same dedup_key within 24h.
  const existing = await findOpenIncidentByDedupKey(input.dedup_key);
  if (existing) {
    // Merge evidence and update last_observed; do not create duplicate.
    const mergedEvidence = mergeEvidence(existing.evidence, input.evidence);
    await query(
      `UPDATE public.alerts
       SET message = $2,
           detail = $3::text,
           timestamp = NOW()
       WHERE id = $1`,
      [
        existing.id,
        input.description,
        JSON.stringify({
          ...detailToJson(existing),
          ...input.evidence,
          evidence: mergedEvidence,
          last_observed: now,
          updated_at: now,
        }),
      ],
    );
    return { incident: { ...existing, last_observed: now, evidence: mergedEvidence }, isNew: false };
  }

  const detail = {
    rule_id: input.rule_id,
    rule_version: input.rule_version,
    category: input.category,
    confidence: input.confidence,
    state: "OPEN",
    evidence: input.evidence,
    affected_roles: input.affected_roles ?? [],
    affected_resources: input.affected_resources ?? [],
    affected_workflows: input.affected_workflows ?? [],
    first_observed: now,
    last_observed: now,
    detection_source: input.detection_source,
    dedup_key: input.dedup_key,
    response_policy_id: input.response_policy_id ?? null,
    notification_policy_id: input.notification_policy_id ?? null,
    actions_taken: [],
    verification_status: "pending",
    updated_at: now,
  };

  const { rows } = await query<{ id: string }>(
    `INSERT INTO public.alerts (
      id, severity, title, message, timestamp, resource_type, detail
    ) VALUES (
      gen_random_uuid(), $1, $2, $3, NOW(), $4, $5::text
    ) RETURNING id`,
    [
      mapSeverityToText(input.severity),
      input.title,
      input.description,
      input.category,
      JSON.stringify(detail),
    ],
  );

  const created = await getIncident(rows[0].id);
  return { incident: created ?? buildIncidentFromInput(rows[0].id, input, now), isNew: true };
}

/** Get an incident by ID. */
export async function getIncident(id: string): Promise<Incident | null> {
  const { rows } = await query(
    `SELECT id, severity, title, message, timestamp, resource_type, detail
     FROM public.alerts WHERE id = $1`,
    [id],
  );
  if (!rows[0]) return null;
  return mapRowToIncident(rows[0]);
}

/** Find an open (non-resolved) incident by dedup key within 24 hours. */
async function findOpenIncidentByDedupKey(dedupKey: string): Promise<Incident | null> {
  // Search by resource_type (category) + recent timestamp; dedup_key is stored in detail JSON.
  // PostgreSQL JSON text search on detail->>'dedup_key'.
  const { rows } = await query(
    `SELECT id, severity, title, message, timestamp, resource_type, detail
     FROM public.alerts
     WHERE resolved = false
       AND timestamp > NOW() - INTERVAL '24 hours'
       AND detail::text LIKE $1
     ORDER BY timestamp DESC LIMIT 1`,
    [`%${dedupKey}%`],
  );
  if (!rows[0]) return null;
  const inc = mapRowToIncident(rows[0]);
  // Verify dedup_key actually matches (LIKE is a prefix filter).
  if (inc.dedup_key !== dedupKey) return null;
  return inc;
}

/** Update incident state with validation of allowed transitions. */
export async function updateIncidentState(
  id: string,
  newState: IncidentState,
  changedBy: string | null,
): Promise<Incident | null> {
  const current = await getIncident(id);
  if (!current) return null;

  const allowed = ALLOWED_TRANSITIONS[current.state];
  if (!allowed.includes(newState)) {
    throw new Error(
      `Invalid incident transition ${current.state} → ${newState} for incident ${id}`,
    );
  }

  await query(
    `UPDATE public.alerts SET detail = $2::text, timestamp = NOW() WHERE id = $1`,
    [
      id,
      JSON.stringify({
        ...detailToJson(current),
        state: newState,
        updated_at: new Date().toISOString(),
      }),
    ],
  );

  return { ...current, state: newState, updated_at: new Date().toISOString() };
}

/** Record an action taken on an incident. */
export async function recordIncidentAction(
  incidentId: string,
  action: string,
  result: string,
  changedBy: string | null,
): Promise<void> {
  const current = await getIncident(incidentId);
  if (!current) return;
  const actions = [...current.actions_taken, `${action}:${result}@${new Date().toISOString()}`];
  await query(
    `UPDATE public.alerts SET detail = $2::text, timestamp = NOW() WHERE id = $1`,
    [
      incidentId,
      JSON.stringify({
        ...detailToJson(current),
        actions_taken: actions,
        updated_at: new Date().toISOString(),
      }),
    ],
  );
}

/** Set verification status on an incident. */
export async function setVerificationStatus(
  id: string,
  status: "pending" | "passed" | "failed" | "not_required",
): Promise<void> {
  const current = await getIncident(id);
  if (!current) return;
  await query(
    `UPDATE public.alerts SET detail = $2::text, timestamp = NOW() WHERE id = $1`,
    [
      id,
      JSON.stringify({
        ...detailToJson(current),
        verification_status: status,
        updated_at: new Date().toISOString(),
      }),
    ],
  );
}

/** Close/resolve an incident. */
export async function resolveIncident(id: string): Promise<void> {
  const current = await getIncident(id);
  await query(
    `UPDATE public.alerts SET resolved = true, resolved_at = NOW(), detail = $2::text, timestamp = NOW() WHERE id = $1`,
    [
      id,
      JSON.stringify({
        ...detailToJson(current ?? null),
        state: "RESOLVED",
        updated_at: new Date().toISOString(),
      }),
    ],
  );
}

/** Reopen a resolved/closed incident. */
export async function reopenIncident(id: string): Promise<void> {
  const current = await getIncident(id);
  await query(
    `UPDATE public.alerts SET resolved = false, resolved_at = NULL, detail = $2::text, timestamp = NOW() WHERE id = $1`,
    [
      id,
      JSON.stringify({
        ...detailToJson(current ?? null),
        state: "REOPENED",
        updated_at: new Date().toISOString(),
      }),
    ],
  );
}

/** List incidents with optional filters. */
export async function listIncidents({
  limit = 50,
  offset = 0,
  severity,
  state,
  category,
}: {
  limit?: number;
  offset?: number;
  severity?: IncidentSeverity;
  state?: IncidentState;
  category?: string;
}): Promise<Incident[]> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (severity) {
    where.push(`severity = $${params.length + 1}`);
    params.push(mapSeverityToText(severity));
  }
  if (category) {
    where.push(`resource_type = $${params.length + 1}`);
    params.push(category);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const { rows } = await query(
    `SELECT id, severity, title, message, timestamp, resource_type, detail
     FROM public.alerts
     ${whereSql}
     ORDER BY timestamp DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset],
  );
  return rows.map(mapRowToIncident);
}

function detailToJson(inc: Partial<Incident> | null): Record<string, unknown> {
  if (!inc) return {};
  return {
    rule_id: inc.rule_id ?? "",
    rule_version: inc.rule_version ?? 1,
    category: inc.category ?? "",
    confidence: inc.confidence ?? "MEDIUM",
    state: inc.state ?? "OPEN",
    evidence: inc.evidence ?? {},
    affected_roles: inc.affected_roles ?? [],
    affected_resources: inc.affected_resources ?? [],
    affected_workflows: inc.affected_workflows ?? [],
    first_observed: inc.first_observed ?? "",
    last_observed: inc.last_observed ?? "",
    detection_source: inc.detection_source ?? "",
    dedup_key: inc.dedup_key ?? "",
    response_policy_id: inc.response_policy_id ?? null,
    notification_policy_id: inc.notification_policy_id ?? null,
    actions_taken: inc.actions_taken ?? [],
    verification_status: inc.verification_status ?? "not_required",
    updated_at: inc.updated_at ?? new Date().toISOString(),
  };
}

function buildIncidentFromInput(
  id: string,
  input: {
    rule_id: string;
    rule_version: number;
    rule_name: string;
    category: string;
    severity: IncidentSeverity;
    confidence: IncidentConfidence;
    title: string;
    description: string;
    evidence: Record<string, unknown>;
    affected_roles?: string[];
    affected_resources?: string[];
    affected_workflows?: string[];
    detection_source: string;
    dedup_key: string;
    response_policy_id?: string | null;
    notification_policy_id?: string | null;
  },
  now: string,
): Incident {
  return {
    id,
    rule_id: input.rule_id,
    rule_version: input.rule_version,
    rule_name: input.rule_name,
    category: input.category,
    severity: input.severity,
    confidence: input.confidence,
    state: "OPEN",
    title: input.title,
    description: input.description,
    evidence: input.evidence,
    affected_roles: input.affected_roles ?? [],
    affected_resources: input.affected_resources ?? [],
    affected_workflows: input.affected_workflows ?? [],
    first_observed: now,
    last_observed: now,
    detection_source: input.detection_source,
    dedup_key: input.dedup_key,
    response_policy_id: input.response_policy_id ?? null,
    notification_policy_id: input.notification_policy_id ?? null,
    actions_taken: [],
    verification_status: "pending",
    created_at: now,
    updated_at: now,
  };
}

function mergeEvidence(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
): Record<string, unknown> {
  return { ...existing, ...incoming, merged_at: new Date().toISOString() };
}
