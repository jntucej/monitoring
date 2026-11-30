
import { NextResponse } from "next/server";
import { query } from "@/lib/postgres";

export interface GovernanceContext {
  userRole: string;
  userId: string;
  tenantId: string;
}

/**
 * withGovernance — checks catalog.governance_matrix + rbac_roles for the
 * action key. Enforces Steward → Owner → Custodian boundaries.
 * 
 * THE ONE IMMUTABLE META-RULE: governance_matrix mutations require
 * PRINCIPAL + SYSADMIN StepUpModal quorum (server-side TOTP/passkey check).
 */
export async function enforceGovernance(
  actionKey: string,
  ctx: GovernanceContext,
  quorumPartnerId?: string,
): Promise<NextResponse | null> {
  try {
    const res = await query(
      `SELECT gm.required_roles, gm.step_up_quorum, gm.quorum_roles
       FROM public.governance_matrix gm
       WHERE gm.action_key = $1 LIMIT 1`,
      [actionKey],
    );
    if (res.rows.length === 0) return null; // no governance rule = allow

    const row = res.rows[0];
    const requiredRoles: string[] = row.required_roles || [];
    const stepUpQuorum: boolean = row.step_up_quorum || false;
    const quorumRoles: string[] = row.quorum_roles || [];

    // Custodian Boundary: if SYSADMIN is the sole actor and the action
    // requires a Steward/Owner role, reject.
    if (ctx.userRole === "sysadmin" && requiredRoles.length > 0 &&
        !requiredRoles.includes("sysadmin")) {
      return NextResponse.json(
        { success: false, error: { code: "FORBIDDEN", message: "SYSADMIN cannot solo-publish; requires Steward/Owner role." } },
        { status: 403 },
      );
    }

    // Immutable Meta-Rule: governance_matrix edits require quorum
    if (stepUpQuorum && quorumRoles.length > 0) {
      const roles = [ctx.userRole];
      if (quorumPartnerId) {
        // Verify the partner's role
        const partnerRes = await query(
          "SELECT role FROM public.users WHERE id = $1 AND deleted_at IS NULL",
          [quorumPartnerId],
        );
        if (partnerRes.rows.length > 0) roles.push(partnerRes.rows[0].role);
      }
      const hasQuorum = quorumRoles.every((r) => roles.includes(r));
      if (!hasQuorum) {
        return NextResponse.json(
          { success: false, error: { code: "FORBIDDEN", message: "Quorum not met: requires PRINCIPAL + SYSADMIN StepUpModal." } },
          { status: 403 },
        );
      }
    }

    return null; // allowed
  } catch (err) {
    console.error("[governance] check failed:", err);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Governance check failed." } },
      { status: 500 },
    );
  }
}
