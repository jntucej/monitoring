/**
 * src/lib/intelligence/audit/restricted-individual.ts
 *
 * Restricted individual audit for Phase 2 (2.7).
 *
 * Retrieves audit events for a single individual (user_id) from existing
 * tables (public.audit_logs, public.audit_events). Access is restricted:
 *   - The individual themself may view their own audit trail.
 *   - Authorized auditors (sysadmin/principal role) may view any individual's trail.
 *   - All other callers are denied.
 *
 * Read-only; no writes, no mutations, no DB migrations.
 * PII is minimized: only action, timestamp, role, and allowlisted detail
 * fields are returned. Full IP/user_agent are withheld unless the caller is
 * an authorized auditor.
 */

import { query } from "@/lib/postgres";

export type AuditActorRole = "self" | "auditor" | "denied";

export interface IndividualAuditEvent {
  id: string;
  action: string;
  user_role: string | null;
  timestamp: string;
  details: Record<string, unknown>;
  ip_address: string | null;
  user_agent: string | null;
}

export interface RestrictedIndividualAuditOptions {
  /** The individual whose audit trail is being requested. */
  target_user_id: string;
  /** The caller making the request. */
  caller_user_id: string | null;
  /** The caller's role (for authorization). */
  caller_role: string | null;
  /** Whether the caller is an authorized auditor (sysadmin/principal). */
  is_authorized_auditor: boolean;
  window_minutes?: number;
  limit?: number;
  offset?: number;
}

export interface RestrictedIndividualAuditResult {
  target_user_id: string;
  window_minutes: number;
  total: number;
  events: IndividualAuditEvent[];
  access_granted: boolean;
  access_reason: string;
}

/** Determine the access level for a caller requesting an individual's audit trail. */
function determineAccess(
  caller_user_id: string | null,
  caller_role: string | null,
  is_authorized_auditor: boolean,
  target_user_id: string,
): AuditActorRole {
  // The individual themself can always view their own trail.
  if (caller_user_id && caller_user_id === target_user_id) return "self";
  // Authorized auditors (sysadmin/principal) can view any individual's trail.
  if (is_authorized_auditor) return "auditor";
  return "denied";
}

export async function getRestrictedIndividualAudit(
  options: RestrictedIndividualAuditOptions,
): Promise<RestrictedIndividualAuditResult> {
  const {
    target_user_id,
    caller_user_id,
    caller_role,
    is_authorized_auditor,
    window_minutes: rawWindow,
    limit: rawLimit,
    offset: rawOffset,
  } = options;

  const windowMinutes = Math.min(Math.max(rawWindow ?? 60, 5), 10080); // 5m..7d
  const limit = Math.min(Math.max(rawLimit ?? 50, 1), 500);
  const offset = Math.max(rawOffset ?? 0, 0);

  const access = determineAccess(caller_user_id, caller_role, is_authorized_auditor, target_user_id);

  if (access === "denied") {
    return {
      target_user_id,
      window_minutes: windowMinutes,
      total: 0,
      events: [],
      access_granted: false,
      access_reason: "Caller is neither the individual nor an authorized auditor",
    };
  }

  const isAuditor = access === "auditor";

  // Read from public.audit_logs (read-only).
  const { rows, count } = await queryAuditLogs(
    target_user_id,
    windowMinutes,
    limit,
    offset,
    isAuditor,
  );

  const events: IndividualAuditEvent[] = rows.map((r) => ({
    id: r.id,
    action: r.action,
    user_role: r.user_role,
    timestamp: r.timestamp,
    details: isAuditor ? (r.details ?? {}) : allowlistedDetails(r.details ?? {}),
    ip_address: isAuditor ? r.ip_address ?? null : null,
    user_agent: isAuditor ? r.user_agent ?? null : null,
  }));

  return {
    target_user_id,
    window_minutes: windowMinutes,
    total: Number(count),
    events,
    access_granted: true,
    access_reason: access === "self" ? "Individual viewing own audit trail" : "Authorized auditor viewing individual trail",
  };
}

interface AuditRow {
  id: string;
  action: string;
  user_role: string | null;
  timestamp: string;
  details: Record<string, unknown>;
  ip_address: string | null;
  user_agent: string | null;
}

async function queryAuditLogs(
  target_user_id: string,
  windowMinutes: number,
  limit: number,
  offset: number,
  isAuditor: boolean,
): Promise<{ rows: AuditRow[]; count: number }> {
  const { rows } = await query<AuditRow & { full_count: number }>(
    `SELECT id, action, user_role, timestamp,
            details, ip_address, user_agent,
            COUNT(*) OVER () AS full_count
     FROM public.audit_logs
     WHERE user_id = $1
       AND timestamp > NOW() - INTERVAL '${windowMinutes} minutes'
     ORDER BY timestamp DESC
     LIMIT $2 OFFSET $3`,
    [target_user_id, limit, offset],
  );

  const total = rows.length ? Number(rows[0].full_count) : 0;
  return { rows, count: total };
}

/** Return only allowlisted, non-sensitive detail fields for self-view. */
function allowlistedDetails(details: Record<string, unknown>): Record<string, unknown> {
  const allowlist = [
    "action",
    "decision",
    "decision_no",
    "path",
    "method",
    "status_code",
    "role",
    "resource",
    "reason",
  ];
  const out: Record<string, unknown> = {};
  for (const key of allowlist) {
    if (key in details) out[key] = details[key];
  }
  return out;
}
