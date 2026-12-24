// src/server/services/alerts/lifecycle.ts
// Pure alert lifecycle transition rules for the admin alerts module.
//
// The transition table is the single source of truth: given the current
// state of an alert (status + resolved flag) and a requested action, decide
// the next status + DB patch, or a precise rejection reason. Keeping this
// pure (no DB, no audit) makes it unit-testable and lets the route layer
// stay a thin adapter over it.

import type { AlertStatus } from "@/lib/types";

export const ALERT_OPENISH: readonly AlertStatus[] = [
  "open",
  "acknowledged",
  "assigned",
  "investigating",
] as const;

export type AlertAction =
  | "acknowledge"
  | "assign"
  | "escalate"
  | "dismiss"
  | "close";

export const ALERT_ACTIONS: readonly AlertAction[] = [
  "acknowledge",
  "assign",
  "escalate",
  "dismiss",
  "close",
] as const;

export interface AlertTransitionInput {
  /** Current workflow status; defaults to 'open' for legacy rows. */
  status?: AlertStatus;
  /** Resolved flag — a legacy alert may be resolved without a status value. */
  resolved?: boolean;
  /** escalation_level before the action (defaults to 0). */
  escalationLevel?: number;
  /** Current assignee id (for idempotent re-assign detection). */
  assignedTo?: string | null;
  /** The action to apply. */
  action: AlertAction | string;
  /** Target user for assign. */
  targetUserId?: string;
  /** Free-text reason (required for dismiss). */
  note?: string;
  /** Actor id, stamped onto acknowledged_by / dismissed_by. */
  userId?: string;
}

export type AlertTransitionResult =
  | { ok: true; changed: boolean; status: AlertStatus; patch: Record<string, unknown>; auditAction: string }
  | { ok: false; code: "BAD_REQUEST" | "INVALID_STATE" | "UNKNOWN_ACTION"; message: string };

/** Derive the effective status of an alert, tolerating legacy rows that
 *  only carry the `resolved` boolean. */
export function effectiveAlertStatus(input: Pick<AlertTransitionInput, "status" | "resolved">): AlertStatus {
  const s = input.status;
  if (s && s !== "open") return s;
  if (input.resolved) return "resolved";
  return "open";
}

/**
 * Decide the outcome of applying `action` to an alert currently in
 * `effectiveAlertStatus(input)`.
 *
 * Returns the patch to persist (status + lifecycle fields) and the audit
 * action to record, or a typed rejection. `changed: false` marks an
 * idempotent repeat (target state already reached) — callers still persist
 * nothing and report success without an audit entry.
 */
export function nextAlertTransition(input: AlertTransitionInput): AlertTransitionResult {
  const current = effectiveAlertStatus(input);
  const nowIso = () => new Date().toISOString();

  switch (input.action) {
    case "acknowledge": {
      if (current === "acknowledged") {
        return { ok: true, changed: false, status: "acknowledged", patch: {}, auditAction: "ALERT_ACKNOWLEDGED" };
      }
      if (!ALERT_OPENISH.includes(current)) {
        return { ok: false, code: "INVALID_STATE", message: `Cannot acknowledge an alert in '${current}' state` };
      }
      return {
        ok: true,
        changed: true,
        status: "acknowledged",
        patch: {
          status: "acknowledged",
          acknowledged_by: input.userId ?? null,
          acknowledged_at: nowIso(),
        },
        auditAction: "ALERT_ACKNOWLEDGED",
      };
    }

    case "assign": {
      if (!input.targetUserId) {
        return { ok: false, code: "BAD_REQUEST", message: "userId is required to assign an alert" };
      }
      if (!ALERT_OPENISH.includes(current)) {
        return { ok: false, code: "INVALID_STATE", message: `Cannot assign an alert in '${current}' state` };
      }
      if (current === "assigned" && input.assignedTo === input.targetUserId) {
        return { ok: true, changed: false, status: "assigned", patch: {}, auditAction: "ALERT_ASSIGNED" };
      }
      return {
        ok: true,
        changed: true,
        status: "assigned",
        patch: { status: "assigned", assigned_to: input.targetUserId, assigned_at: nowIso() },
        auditAction: "ALERT_ASSIGNED",
      };
    }

    case "escalate": {
      if (current === "resolved" || current === "closed" || current === "dismissed") {
        return {
          ok: false,
          code: "INVALID_STATE",
          message: "A resolved or closed alert cannot be escalated",
        };
      }
      const level = Number(input.escalationLevel ?? 0) + 1;
      return {
        ok: true,
        changed: true,
        status: "investigating",
        patch: { status: "investigating", escalation_level: level },
        auditAction: "ALERT_ESCALATED",
      };
    }

    case "dismiss": {
      if (!input.note || !input.note.trim()) {
        return {
          ok: false,
          code: "BAD_REQUEST",
          message: "A reason is required to dismiss an alert",
        };
      }
      if (current === "dismissed") {
        return { ok: true, changed: false, status: "dismissed", patch: {}, auditAction: "ALERT_DISMISSED" };
      }
      if (!ALERT_OPENISH.includes(current)) {
        return { ok: false, code: "INVALID_STATE", message: `Cannot dismiss an alert in '${current}' state` };
      }
      return {
        ok: true,
        changed: true,
        status: "dismissed",
        patch: {
          status: "dismissed",
          dismissed_by: input.userId ?? null,
          dismissed_at: nowIso(),
          resolution_note: input.note.trim(),
        },
        auditAction: "ALERT_DISMISSED",
      };
    }

    case "close": {
      if (current === "closed") {
        return { ok: true, changed: false, status: "closed", patch: {}, auditAction: "ALERT_CLOSED" };
      }
      if (current !== "resolved") {
        return { ok: false, code: "INVALID_STATE", message: "Only a resolved alert can be closed" };
      }
      return { ok: true, changed: true, status: "closed", patch: { status: "closed" }, auditAction: "ALERT_CLOSED" };
    }

    default:
      return {
        ok: false,
        code: "UNKNOWN_ACTION",
        message: "action must be one of acknowledge, assign, escalate, dismiss, close",
      };
  }
}
