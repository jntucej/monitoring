// src/lib/agent/individual-policy.ts
// Phase F §5 / deliverable §4: INDIVIDUAL ACCESS (restrictions + exceptions).
//
// Resolves a user's individual policy from AUTHORITATIVE, audited server data
// (never model- or user-supplied). It is read-only and fails closed: any
// resolution error yields an empty policy + a flag so callers can deny.
//
// The store is a narrow contract (IndividualPolicySource) so the production
// Postgres implementation and the offline test mock share the same shape.

import type { IndividualPolicy, IndividualRestriction, IndividualException } from "./policy-engine";

/** Authoritative source of individual restrictions/exceptions. */
export interface IndividualPolicySource {
  /** Restrictions that narrow access for a user (audited). */
  restrictionsFor(userId: string): Promise<IndividualRestriction[]>;
  /** Bounded, authorized exceptions that widen access (audited). */
  exceptionsFor(userId: string): Promise<IndividualException[]>;
}

export interface ResolvedIndividualPolicy {
  policy: IndividualPolicy;
  /** True when resolution failed (fail-closed: callers should deny). */
  failed: boolean;
}

/**
 * Resolve a user's individual policy. On ANY error, returns an empty policy
 * with failed=true so the decision engine fails closed (no silent default).
 */
export async function resolveIndividualPolicy(
  userId: string,
  source: IndividualPolicySource,
): Promise<ResolvedIndividualPolicy> {
  try {
    const [restrictions, exceptions] = await Promise.all([
      source.restrictionsFor(userId),
      source.exceptionsFor(userId),
    ]);
    return { policy: { restrictions: restrictions ?? [], exceptions: exceptions ?? [] }, failed: false };
  } catch {
    return { policy: { restrictions: [], exceptions: [] }, failed: true };
  }
}

// ── Production source (Postgres, read-only) ─────────────────────────────────
// Reads from the existing agent-authorization tables. If those tables are not
// yet present in a deployment, the lookups are absent and resolution fails
// closed (empty policy) rather than granting anything.

import { query } from "@/lib/postgres";

interface RestrictionRow {
  capability_id: string | null;
  reason: string;
  authorized_by: string;
  created_at: string;
}
interface ExceptionRow {
  capability_id: string;
  expires_at: string;
  authorized_by: string;
  reason: string;
}

export const postgresIndividualPolicySource: IndividualPolicySource = {
  async restrictionsFor(userId) {
    const { rows } = await query<RestrictionRow>(
      `SELECT capability_id, reason, authorized_by, created_at
         FROM public.agent_individual_restrictions
        WHERE user_id = $1::uuid AND (expires_at IS NULL OR expires_at > now())
        ORDER BY created_at DESC`,
      [userId],
    );
    return rows.map((r) => ({
      userId,
      capabilityId: r.capability_id ?? undefined,
      reason: r.reason,
      authorizedBy: r.authorized_by,
      at: r.created_at,
    }));
  },
  async exceptionsFor(userId) {
    const { rows } = await query<ExceptionRow>(
      `SELECT capability_id, expires_at, authorized_by, reason
         FROM public.agent_individual_exceptions
        WHERE user_id = $1::uuid AND expires_at > now()
        ORDER BY expires_at ASC`,
      [userId],
    );
    return rows.map((r) => ({
      userId,
      capabilityId: r.capability_id,
      until: r.expires_at,
      authorizedBy: r.authorized_by,
      reason: r.reason,
    }));
  },
};
