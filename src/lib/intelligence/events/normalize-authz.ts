/**
 * src/lib/intelligence/events/normalize-authz.ts
 *
 * Convert an authorization decision (from withAuthorization) into a
 * NormalizedEvent for the detection engine. Never logs PII, tokens, or
 * response bodies — only allowlisted context.
 */

import type { NormalizedEvent } from "./schema";
import { resolveEnvironment } from "./schema";

export interface AuthzDecisionInput {
  actor: string;
  role: string | null;
  requiredRoles: string[];
  path: string;
  method: string;
  decision: "allowed" | "denied";
  delegationId: string | null;
  requestId: string | null;
}

export function normalizeAuthzDecision(input: AuthzDecisionInput): NormalizedEvent {
  const event_id = `authz-${input.requestId ?? crypto.randomUUID?.() ?? Date.now().toString()}`;
  const risk_signals: import("./schema").RiskSignal[] =
    input.decision === "denied" ? ["role_violation"] : [];

  return {
    event_id,
    event_type: "authorization",
    timestamp: new Date().toISOString(),
    environment: resolveEnvironment(),
    service: "middleware/authorization",
    actor_ref: input.actor ?? null,
    role: input.role ?? null,
    request_id: input.requestId,
    trace_id: null,
    workflow_id: null,
    resource_type: "http_endpoint",
    resource_id: input.path,
    action: input.method.toLowerCase(),
    outcome: input.decision === "denied" ? "denied" : "success",
    reason_code: input.decision === "denied" ? "INSUFFICIENT_ROLE" : null,
    risk_signals,
    metadata: {
      required_roles: input.requiredRoles,
      delegation_id: input.delegationId,
      path: input.path,
      method: input.method,
    },
    auth_method: null,
    session_ref: null,
    policy_id: null,
    resource_scope: input.path,
  };
}
