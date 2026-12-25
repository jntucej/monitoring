/**
 * src/lib/intelligence/response/policies.ts
 *
 * Response policy engine for Phase 2 (2.6 autonomous response).
 *
 * Maps each `response_policy_id` referenced by detection rules to a set of
 * permitted response actions. Every action is gated behind an explicit feature
 * flag so nothing destructive runs by default. Safe actions (log, notify) are
 * enabled by default; potentially-disruptive actions (revoke session, pause
 * export job, apply queue controls) require explicit opt-in.
 *
 * No DB migrations, no new tables. Policy state lives in memory keyed by
 * response_policy_id, consistent with the existing in-memory detection
 * registry pattern.
 */

export type ResponseAction =
  | "log"
  | "rate_limit_identity"
  | "revoke_session"
  | "notify_only"
  | "notify_and_escalate"
  | "pause_export_job"
  | "notify_immediate_escalate"
  | "diagnose_and_notify"
  | "apply_queue_controls";

export interface ResponsePolicy {
  id: string;
  name: string;
  description: string;
  /** Actions permitted by this policy. */
  actions: ResponseAction[];
  /** Whether this policy is currently enabled. */
  enabled: boolean;
  /** Destructive actions require explicit opt-in even when policy enabled. */
  destructive: boolean;
}

const DEFAULT_RESPONSE_POLICIES: ResponsePolicy[] = [
  {
    id: "resp.deny_and_log",
    name: "Deny and log",
    description: "Record the denial and log it. No client-visible change beyond the 403.",
    actions: ["log", "notify_only"],
    enabled: true,
    destructive: false,
  },
  {
    id: "resp.rate_limit_identity",
    name: "Rate limit identity",
    description: "Flag the actor identity for rate-limit watchlist (does not block requests by itself).",
    actions: ["log", "rate_limit_identity"],
    enabled: true,
    destructive: false,
  },
  {
    id: "resp.revoke_session",
    name: "Revoke session",
    description: "Mark the actor's session for revocation. Requires explicit opt-in.",
    actions: ["log", "revoke_session", "notify_immediate_escalate"],
    enabled: false,
    destructive: true,
  },
  {
    id: "resp.notify_only",
    name: "Notify only",
    description: "Emit a notification; take no direct action on the actor or resource.",
    actions: ["log", "notify_only"],
    enabled: true,
    destructive: false,
  },
  {
    id: "resp.notify_and_escalate",
    name: "Notify and escalate",
    description: "Notify and escalate to the security/sysadmin channel.",
    actions: ["log", "notify_and_escalate"],
    enabled: true,
    destructive: false,
  },
  {
    id: "resp.pause_export_job",
    name: "Pause export job",
    description: "Pause the actor's in-flight export/report job. Requires explicit opt-in.",
    actions: ["log", "pause_export_job", "notify_and_escalate"],
    enabled: false,
    destructive: true,
  },
  {
    id: "resp.notify_immediate_escalate",
    name: "Notify and immediately escalate",
    description: "Immediate escalation to security team for high-fidelity indicators.",
    actions: ["log", "notify_immediate_escalate"],
    enabled: true,
    destructive: false,
  },
  {
    id: "resp.diagnose_and_notify",
    name: "Diagnose and notify",
    description: "Collect diagnostic context and notify the operational channel.",
    actions: ["log", "diagnose_and_notify"],
    enabled: true,
    destructive: false,
  },
  {
    id: "resp.apply_queue_controls",
    name: "Apply queue controls",
    description: "Apply backpressure/queue controls. Requires explicit opt-in (can affect production throughput).",
    actions: ["log", "apply_queue_controls", "notify_and_escalate"],
    enabled: false,
    destructive: true,
  },
];

/** In-memory policy registry keyed by id. */
const policies = new Map<string, ResponsePolicy>();
for (const p of DEFAULT_RESPONSE_POLICIES) policies.set(p.id, p);

/** Feature flags for destructive actions. Default off. */
const destructiveFlags = new Set<string>();

/** Check whether a destructive action is permitted. */
function isDestructivePermitted(action: ResponseAction): boolean {
  return destructiveFlags.has(action);
}

/** Opt-in to a destructive action (ops/sysadmin only). */
export function enableDestructiveAction(action: ResponseAction): void {
  destructiveFlags.add(action);
}

/** Revoke opt-in for a destructive action. */
export function disableDestructiveAction(action: ResponseAction): void {
  destructiveFlags.delete(action);
}

/** Get a response policy by id. */
export function getResponsePolicy(id: string): ResponsePolicy | undefined {
  return policies.get(id);
}

/** List all response policies. */
export function listResponsePolicies(): ResponsePolicy[] {
  return Array.from(policies.values());
}

/** Enable or disable a response policy. */
export function setResponsePolicyEnabled(id: string, enabled: boolean): boolean {
  const p = policies.get(id);
  if (!p) return false;
  p.enabled = enabled;
  return true;
}

/** Resolve the effective actions for a policy, respecting destructive gates. */
export function resolveActions(id: string): ResponseAction[] {
  const p = policies.get(id);
  if (!p || !p.enabled) return [];
  if (!p.destructive) return [...p.actions];
  // Destructive policy: only include non-destructive actions unless opted in.
  const destructiveActions: ResponseAction[] = [
    "revoke_session",
    "pause_export_job",
    "apply_queue_controls",
  ];
  return p.actions.filter(
    (a) => !destructiveActions.includes(a) || isDestructivePermitted(a),
  );
}
