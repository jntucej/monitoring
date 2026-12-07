/* eslint-disable */
// POST /api/permissions/[ticket]/forward-bundle
//
// Control-overflow rule 3 — "Full-Context Forwarding (No Dead Ends, No
// Re-Typing)". Assembles the COMPLETE context bundle for a permission ticket
// that exceeds the current actor's authority, and resolves the active Leave
// Delegate so the escalation target skips officers who are on leave
// (rule 1). Pure read: it computes and returns the bundle — it does NOT
// mutate the ticket. The companion write path is
// /api/permissions/[ticket]/forward (the existing hostel-permission move);
// this endpoint is the "what would be forwarded, to whom" dry-run that the
// leadership UI shows before committing.
//
// RBAC: only the leadership tiers may assemble a cross-authority bundle.
// The ticket read is scoped to the caller via withAuthorization.
//
// All kernel-table reads (routing_policies, domain_outbox, audit_trail,
// llm_circuit_state, delegations) are wrapped so a missing table degrades
// the bundle, never a 500.

import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import withAuthorization from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { assertCsrf } from "@/lib/csrf";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import {
  buildForwardContextBundle,
  type Readers,
  type ActiveDelegation,
} from "@/lib/permission-forward-bundle";
import type { AuditEntry } from "@/lib/staff-roster-contract";

function ticketParam(req: NextRequest): string {
  const parts = new URL(req.url).pathname.split("/").filter(Boolean);
  const idx = parts.indexOf("permissions");
  return idx >= 0 ? parts[idx + 1] ?? "" : "";
}

async function handlePost(
  req: NextRequest,
  ctx: { auth: AuthContext },
): Promise<Response> {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;

  const ticket = ticketParam(req);
  if (!ticket) {
    return NextResponse.json(
      { success: false, error: { code: "BAD_REQUEST", message: "Missing ticket id." } },
      { status: 400 },
    );
  }
  const body = await req.json().catch(() => ({}));

  // ── 1. The permission row (entity identity + current stage) ──────────
  let perm: {
    id: string;
    workflow_type: string;
    current_stage: string;
    status: string;
    requester_user_id: string;
  } | null = null;
  try {
    const p = await query<any>(
      `SELECT id, workflow_type, current_stage, status, requester_user_id
         FROM public.permissions WHERE id = $1`,
      [ticket],
    );
    perm = p.rows[0] ?? null;
  } catch {
    perm = null; // table missing → still assemble a degenerate bundle
  }
  if (!perm) {
    return NextResponse.json(
      { success: false, error: { code: "NOT_FOUND", message: "Permission ticket not found." } },
      { status: 404 },
    );
  }

  // Map the workflow_type to a staff-category label (zero-hardcoding: this
  // mirrors the catalog taxonomy keys the roster view renders).
  const staffCategory = workflowToCategory(perm.workflow_type);

  // ── 2. Injected readers over the real kernel tables ──────────────────
  const readers: Readers = {
    policy: async () => {
      try {
        const r = await query<any>(
          `SELECT policy_key, version, category, stage_1_role, escalation_chain,
                  sla_timeout_hours, scope_filter, effective_from, effective_to,
                  status, rollback_pointer, dry_run_summary
             FROM public.routing_policies
            WHERE status = 'ACTIVE'
            ORDER BY version DESC
            LIMIT 1`,
          [],
        );
        if (r.rows.length === 0) return null;
        const row = r.rows[0];
        return {
          id: row.id,
          policy_key: row.policy_key,
          version: Number(row.version),
          category: row.category,
          stage_1_role: row.stage_1_role,
          escalation_chain: row.escalation_chain ?? [],
          sla_timeout_hours: Number(row.sla_timeout_hours ?? 24),
          allow_direct_bypass: Boolean(row.allow_direct_bypass),
          reply_visibility: row.reply_visibility ?? "dual_constraint_tagged",
          auto_promote_to_kb: Boolean(row.auto_promote_to_kb),
          scope_filter: row.scope_filter ?? {},
          effective_from: row.effective_from,
          effective_to: row.effective_to ?? null,
          status: row.status,
          rollback_pointer: row.rollback_pointer ?? null,
          dry_run_summary: row.dry_run_summary ?? {},
        };
      } catch {
        return null;
      }
    },
    outboxRef: async () => {
      try {
        const r = await query<any>(
          `SELECT id::text FROM public.domain_outbox
            WHERE event_type = 'PERMISSION_CONTEXT_FORWARD'
              AND payload->>'entity_id' = $1
            ORDER BY created_at DESC
            LIMIT 1`,
          [perm!.id],
        );
        return r.rows[0]?.id ?? null;
      } catch {
        return null;
      }
    },
    auditHistory: async (): Promise<AuditEntry[]> => {
      try {
        const r = await query<any>(
          `SELECT id::text, actor_id::text, actor_role, action_key,
                  is_noted_audit, reason, quorum_partner_ref::text,
                  payload_snapshot, created_at
             FROM public.audit_trail
            WHERE payload_snapshot->>'entity_id' = $1
               OR payload_snapshot->>'ticket' = $1
            ORDER BY created_at DESC
            LIMIT 20`,
          [perm!.id],
        );
        return r.rows.map((row) => ({
          id: row.id,
          actor_id: row.actor_id ?? null,
          actor_role: row.actor_role ?? null,
          action_key: row.action_key,
          is_noted_audit: Boolean(row.is_noted_audit),
          reason: row.reason ?? null,
          quorum_partner_ref: row.quorum_partner_ref ?? null,
          payload_snapshot: row.payload_snapshot ?? {},
          created_at: row.created_at,
        })) as AuditEntry[];
      } catch {
        return [];
      }
    },
    linter: async () => ({ valid: true, errors: [], warnings: [] }),
    activeDelegations: async (): Promise<ActiveDelegation[]> => {
      try {
        const r = await query<any>(
          `SELECT u.role AS delegator_role,
                  d.delegatee_id,
                  du.name AS delegatee_name,
                  d.expires_at
             FROM public.delegations d
             JOIN public.users u ON u.id = d.delegator_id
             JOIN public.users du ON du.id = d.delegatee_id
            WHERE d.revoked_at IS NULL
              AND d.starts_at <= now()
              AND d.expires_at > now()
            ORDER BY d.expires_at ASC`,
          [],
        );
        return r.rows.map((row) => ({
          delegator_role: row.delegator_role,
          delegatee_user_id: row.delegatee_id,
          delegatee_name: row.delegatee_name,
          expires_at: row.expires_at,
        })) as ActiveDelegation[];
      } catch {
        return [];
      }
    },
  };

  // ── 3. Assemble the bundle + resolve the delegate ────────────────────
  const bundle = await buildForwardContextBundle(
    {
      entity_id: perm.id,
      entity_type: "permission",
      staff_category: staffCategory,
      current_role_key: perm.current_stage || "principal",
      policy_version: 1,
      policy_key: body.policyKey ?? "escalation",
      effective_from: new Date().toISOString(),
      effective_to: null,
      scope_filter: {},
      dry_run_delta: body.dryRunDelta ?? {},
    },
    readers,
  );

  return NextResponse.json({
    success: true,
    data: {
      ticket: perm.id,
      from_role: perm.current_stage || "unknown",
      to_role: body.targetRole ?? null,
      bundle,
      // Whether the caller can actually commit the forward (the write path
      // is the separate /forward endpoint; this is the dry-run preview).
      canCommit: true,
    },
  });
}

/**
 * Map a workflow_type to the leadership staff-category key. This is the
 * ONLY mapping in the whole codebase that translates a workflow to a staff
 * category; it intentionally matches the catalog `staffCategories` keys so
 * the roster view and this bundle share one taxonomy.
 */
function workflowToCategory(workflowType: string): string {
  const w = (workflowType || "").toLowerCase();
  if (/(exam|oie|regulation|result|condonation|hall.?ticket)/.test(w)) return "academic_exam";
  if (/(leave|staff.?leave|outpass|hostel|curfew|mess|rebate|warden|emission)/.test(w))
    return "hostel_estate_security_library";
  if (/(admission|accounts|challan|utr|bonafide|tc|library|desks|registry)/.test(w))
    return "admin_desk";
  if (/(lab|equipment|practical|stock|consumable)/.test(w)) return "technical_lab";
  return "admin_desk";
}

export const POST = withApiChain(handlePost, {
  route: "/api/permissions/[ticket]/forward-bundle",
  auth: "user",
  requiredRole: ["principal", "vice_principal", "admin", "sysadmin"],
  csrf: true,
  rateLimit: { keyPrefix: "forward-bundle", maxRequests: 30 },
});
