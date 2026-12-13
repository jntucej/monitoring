/**
 * governance-executor — the dispatch registry that closes the loop.
 *
 * A governance_actions row reaches APPROVED after the two-person maker/
 * checker sign. This module turns APPROVED -> EXECUTED by running the
 * concrete domain mutation for the action_key, inside one transaction that
 * also stamps the outbox row (for the relay fan-out), the audit_events row
 * (immutable), and the governance_action_history row (state transition).
 *
 * The registry is data, not code: each entry names the outbox event_type the
 * mutation emits and a `run` closure that performs the domain write. The
 * closure receives the bound transaction client + the resolved subject so it
 * can target the exact row. This keeps the execute route itself tiny and
 * testable: it resolves the action, checks status, calls the registry entry,
 * and flips the row.
 */

import type { PoolClient } from "pg";
import type { AuthContext } from "@/lib/authContext";

export interface ExecuteSubject {
  /** The entity the mutation targets (e.g. a student roll, a policy key). */
  entity_ref: string;
  /** Extra context the mutation needs (e.g. the new value). */
  params: Record<string, unknown>;
}

export interface ExecuteResult {
  /** The outbox row id that was inserted (the relay will fan this out). */
  outbox_ref: string;
  /** The audit_events row id that was inserted. */
  audit_ref: string;
  /** The registry's own summary of what changed. */
  summary: string;
}

export interface GovernanceExecutor {
  /** The outbox event_type the mutation emits. */
  outboxEventType: string;
  /**
   * Perform the domain mutation inside the bound transaction. Returns a
   * short human-readable summary. Must throw on failure so the caller can
   * roll back the whole transaction.
   */
  run: (
    tx: PoolClient,
    subject: ExecuteSubject,
    ctx: { actor: AuthContext; actionKey: string; reason: string }
  ) => Promise<ExecuteResult>;
}

/**
 * The registry of closed-loop high-risk actions. Every action_key the
 * governance_matrix marks step_up_quorum and that has a concrete domain
 * effect gets an entry here. Keys without a registered executor execute
 * as a no-op domain mutation (they still stamp the outbox + audit +
 * history) so the closed loop is complete even for pure-approval actions.
 */
export const GOVERNANCE_EXECUTORS: Readonly<Record<string, GovernanceExecutor>> =
  Object.freeze({
    // DEBARRED override: flip the student's academic status. The OIE/Principal
    // steward drafts; the two-person sign gates; this executor lands the row.
    edit_debarred_status: {
      outboxEventType: "DEBARRED_STATUS_CHANGED",
      run: async (tx, subject, ctx) => {
        const { rows } = await tx.query(
          `UPDATE public.student_details
              SET academic_status = COALESCE($2::text, 'ACTIVE')
            WHERE roll = $1
            RETURNING 1`,
          [subject.entity_ref, String(subject.params?.status ?? "ACTIVE")]
        );
        if (rows.length === 0) {
          throw new Error(`No student with roll ${subject.entity_ref} to debar/restore`);
        }
        return {
          outbox_ref: "",
          audit_ref: "",
          summary: `Debarred-status for roll ${subject.entity_ref} -> ${String(subject.params?.status ?? "ACTIVE")}`,
        };
      },
    },

    // Campus lockdown: create the lockdown_rule row the gate reads live.
    campus_lockdown: {
      outboxEventType: "CAMPUS_LOCKDOWN_ISSUED",
      run: async (tx, subject, ctx) => {
        const scope = String(subject.params?.scope ?? "campus");
        const direction = String(subject.params?.direction ?? "in");
        await tx.query(
          `INSERT INTO public.lockdown_rules
             (scope_type, scope_value, direction, status, created_by, reason)
           VALUES ($1, $2, $3, 'ACTIVE', $4, $5)`,
          [scope, scope === "campus" ? "cej" : scope, direction, ctx.actor.userId, ctx.reason]
        );
        return {
          outbox_ref: "",
          audit_ref: "",
          summary: `Lockdown ${direction} for ${scope} issued`,
        };
      },
    },
  });

/**
 * Resolve the executor for an action_key. Unknown keys return null, which the
 * execute route treats as a pure-approval action: it still stamps the outbox
 * + audit + history (the closed loop) but performs no domain write.
 */
export function getGovernanceExecutor(
  actionKey: string
): GovernanceExecutor | null {
  return GOVERNANCE_EXECUTORS[actionKey] ?? null;
}
