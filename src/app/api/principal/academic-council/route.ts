// src/app/api/principal/academic-council/route.ts
// GET /api/principal/academic-council — academic council / committee view
// derived from real governance tables. There is no academic_council table;
// this aggregates hod_project_committees, policy_change_requests,
// governance_actions and recent decisions. Principal only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const [committees, policyChanges, governanceActions, decisions] = await Promise.all([
      query<{
        id: string;
        department_code: string;
        title: string;
        stage: string | null;
        supervisor: string | null;
        status: string;
        schedule_start: string | null;
        created_at: string;
      }>(
        `SELECT id::text AS id, department_code, title, stage, supervisor, status,
                schedule_start::text AS schedule_start, created_at::text AS created_at
           FROM public.hod_project_committees
          ORDER BY created_at DESC
          LIMIT 100`,
      ),
      query<{
        id: string;
        change_type: string;
        target_ref: string;
        status: string;
        effective_from: string;
        created_at: string;
        drafted_by_name: string | null;
      }>(
        `SELECT pcr.id::text AS id, pcr.change_type, pcr.target_ref, pcr.status,
                pcr.effective_from::text AS effective_from,
                pcr.created_at::text AS created_at,
                u.name AS drafted_by_name
           FROM public.policy_change_requests pcr
           LEFT JOIN public.users u ON u.id = pcr.drafted_by
          ORDER BY pcr.created_at DESC
          LIMIT 100`,
      ),
      query<{
        id: string;
        action_key: string;
        status: string;
        owner_role: string;
        required_approvers: number;
        signed_approvers: number;
        reason: string | null;
        opened_at: string;
        closed_at: string | null;
      }>(
        `SELECT id::text AS id, action_key, status, owner_role,
                required_approvers, signed_approvers, reason,
                opened_at::text AS opened_at, closed_at::text AS closed_at
           FROM public.governance_actions
          ORDER BY opened_at DESC
          LIMIT 100`,
      ),
      query<{
        id: string;
        decision_no: string | null;
        operation: string;
        actor_role: string;
        reason: string;
        timestamp: string;
      }>(
        `SELECT id::text AS id, decision_no, operation, actor_role, reason,
                timestamp::text AS timestamp
           FROM public.decisions
          ORDER BY timestamp DESC
          LIMIT 50`,
      ),
    ]);

    const pendingPolicyChanges = policyChanges.rows.filter((r) => r.status === "PENDING_APPROVAL").length;
    const openGovernanceActions = governanceActions.rows.filter(
      (r) => r.status !== "EXECUTED" && r.status !== "REJECTED" && r.status !== "CANCELLED",
    ).length;

    return ok({
      committees: committees.rows,
      policyChanges: policyChanges.rows,
      governanceActions: governanceActions.rows,
      decisions: decisions.rows,
      counts: {
        committees: committees.rows.length,
        policyChanges: policyChanges.rows.length,
        pendingPolicyChanges,
        governanceActions: governanceActions.rows.length,
        openGovernanceActions,
        decisions: decisions.rows.length,
      },
    });
  } catch (err) {
    console.error("principal/academic-council GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load academic council data.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});
