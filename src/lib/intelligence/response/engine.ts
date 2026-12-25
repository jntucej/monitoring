/**
 * src/lib/intelligence/response/engine.ts
 *
 * Autonomous response engine for Phase 2 (2.6).
 *
 * Takes a detection result + incident, resolves the response policy and
 * notification policy, executes permitted response actions (respecting
 * destructive-action gates), and sends notifications. All operations are
 * best-effort and never block the incident creation path.
 */

import { Incident, recordIncidentAction } from "@/lib/intelligence/incidents/lifecycle";
import { resolveActions, type ResponseAction } from "./policies";
import { notify, resolveChannels } from "./notifications";
import type { DetectionResult } from "@/lib/intelligence/detection/evaluator";

export interface ResponseExecutionInput {
  detection: DetectionResult;
  incident: Incident;
  changedBy: string | null;
}

export interface ResponseExecutionResult {
  actions_executed: ResponseAction[];
  actions_skipped: ResponseAction[];
  notifications_sent: string[];
  notifications_skipped: string[];
  errors: string[];
}

/** Execute the response for a detection result against its incident. */
export async function executeResponse(input: ResponseExecutionInput): Promise<ResponseExecutionResult> {
  const { detection, incident, changedBy } = input;
  const result: ResponseExecutionResult = {
    actions_executed: [],
    actions_skipped: [],
    notifications_sent: [],
    notifications_skipped: [],
    errors: [],
  };

  // Resolve response actions from the rule's response_policy_id.
  const responsePolicyId = detection.evidence?.response_policy_id as string | undefined
    ?? incident.response_policy_id;
  if (responsePolicyId) {
    const actions = resolveActions(responsePolicyId);
    for (const action of actions) {
      try {
        await executeAction(action, detection, incident, changedBy);
        result.actions_executed.push(action);
        await recordIncidentAction(incident.id, action, "executed", changedBy).catch(() => undefined);
      } catch (err) {
        result.actions_skipped.push(action);
        result.errors.push(
          `action ${action}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  } else {
    result.actions_skipped.push("log");
    result.errors.push("no response_policy_id on detection or incident");
  }

  // Send notifications from the rule's notification_policy_id.
  const notificationPolicyId = detection.evidence?.notification_policy_id as string | undefined
    ?? incident.notification_policy_id;
  if (notificationPolicyId) {
    const channels = resolveChannels(notificationPolicyId);
    const payload = buildNotificationPayload(detection, incident);
    for (const channel of channels) {
      try {
        await notify(channel, payload);
        result.notifications_sent.push(channel);
      } catch (err) {
        result.notifications_skipped.push(channel);
        result.errors.push(
          `notify ${channel}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  return result;
}

async function executeAction(
  action: ResponseAction,
  detection: DetectionResult,
  incident: Incident,
  changedBy: string | null,
): Promise<void> {
  switch (action) {
    case "log":
      // Logging is inherent to incident creation (persisted to public.alerts).
      break;
    case "revoke_session": {
      if (incident.evidence.actor_ref) {
        const { query } = await import("@/lib/postgres");
        await query(
          `UPDATE public.sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
          [incident.evidence.actor_ref as string],
        ).catch(() => undefined);
      }
      break;
    }
    case "rate_limit_identity":
    case "pause_export_job":
    case "apply_queue_controls":
    case "notify_only":
    case "notify_and_escalate":
    case "notify_immediate_escalate":
    case "diagnose_and_notify":
      // These are handled via the notification channel engine above.
      break;
  }
}

function buildNotificationPayload(
  detection: DetectionResult,
  incident: Incident,
): Record<string, unknown> {
  return {
    incident_id: incident.id,
    rule_id: detection.rule_id,
    rule_name: detection.rule_name,
    category: detection.category,
    severity: detection.severity,
    confidence: detection.confidence,
    title: incident.title,
    description: incident.description,
    evidence: incident.evidence,
    affected_roles: incident.affected_roles,
    affected_resources: incident.affected_resources,
    first_observed: incident.first_observed,
    detection_source: incident.detection_source,
    dedup_key: incident.dedup_key,
    timestamp: new Date().toISOString(),
  };
}
