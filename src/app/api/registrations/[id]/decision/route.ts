import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withOutboxTransaction, forwardContextBundle } from "@/lib/cej/outbox";
import { query } from "@/lib/postgres";
import type { PoolClient } from "pg";

/**
 * POST /api/registrations/[id]/decision
 *
 * Decision endpoint for the approval chain:
 *   PENDING_ADVISOR -> PENDING_HOD   (mentor / advisor)
 *   PENDING_HOD     -> APPROVED_GROUPED (HoD)
 *   PENDING_HOD / PENDING_ADVISOR -> REJECTED (HoD or Academic Section)
 *
 * Unauthorized decisions (e.g. faculty approving past their authority) do
 * NOT fail silently: a full-context bundle is forwarded to the authorized
 * role via routed_governance_tickets.
 */

function getRegistrationId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  // /api/registrations/:id/decision
  return segments[segments.length - 3];
}

async function handlePost(req: NextRequest, context: { auth: any }) {
  try {
    const actor = context.auth;
    const regId = getRegistrationId(req);
    const body = await req.json().catch(() => ({}));

    const decision: string = String(body.decision ?? "").toUpperCase();
    const allowedDecisions = ["APPROVE", "REJECT"];
    if (!allowedDecisions.includes(decision)) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION", message: "decision must be APPROVE or REJECT" } },
        { status: 422 }
      );
    }
    const reason: string | null = body.reason ? String(body.reason) : null;

    // Load current registration
    const regRes = await query(
      `SELECT * FROM public.course_registrations WHERE id = $1::uuid LIMIT 1`,
      [regId]
    );
    if (regRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Registration not found" } },
        { status: 404 }
      );
    }
    const reg: any = regRes.rows[0];
    const currentStatus = reg.status;

    const validTransitions: Record<string, string[]> = {
      PENDING_ADVISOR: ["PENDING_HOD", "REJECTED"],
      PENDING_HOD: ["APPROVED_GROUPED", "REJECTED"],
      DRAFT: [],
      APPROVED_GROUPED: [],
      REJECTED: [],
      CANCELLED: [],
    };
    const targetStatus = decision === "APPROVE"
      ? currentStatus === "PENDING_ADVISOR" ? "PENDING_HOD" : "APPROVED_GROUPED"
      : "REJECTED";
    const validTargets = validTransitions[currentStatus] ?? [];
    if (!validTargets.includes(targetStatus)) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "INVALID_TRANSITION",
            message: `Cannot move from ${currentStatus} to ${targetStatus}`,
          },
        },
        { status: 409 }
      );
    }

    // Authority check per stage
    let authorityOk = true;
    if (targetStatus === "PENDING_HOD" && !["faculty", "sysadmin", "admin", "hod", "principal"].includes(actor.role)) {
      authorityOk = false;
    }
    if (targetStatus === "APPROVED_GROUPED" && !["hod", "sysadmin", "admin", "principal"].includes(actor.role)) {
      authorityOk = false;
    }

    if (!authorityOk) {
      // Forward full context to the authorized role — no silent drop
      const requiredOwner =
        targetStatus === "APPROVED_GROUPED" ? "hod" : "faculty";
      const fwdRes = await withOutboxTransaction(
        async (client: PoolClient) => {
          await forwardContextBundle(client, {
            entity_id: regId,
            role_key: requiredOwner,
            scope_filter: {
              registrationId: regId,
              studentId: reg.student_id,
              regulationId: reg.regulation_id,
              semesterNo: reg.semester_no,
            },
            policy_version: "cej_registration_decision_v1",
            dry_run_diff: { decision, reason, requestedStatus: targetStatus },
            outbox_ref: undefined,
            audit_trail_ref: undefined,
            requested_by: actor.userId,
            action_key: "CEJ_REGISTRATION_DECISION_FORWARDED",
          });
          return { forwarded: true };
        },
        [
          {
            idempotencyKey: `cej.reg.decision.forward.${regId}.${actor.userId}`,
            source: "cej_registrations",
            eventType: "CEJ_REGISTRATION_DECISION_FORWARDED",
            entityRef: regId,
            payload: {
              registrationId: regId,
              decision,
              reason,
              requestedBy: actor.userId,
              actorRole: actor.role,
              requiredOwner,
              fromStatus: currentStatus,
              toStatus: targetStatus,
            },
            actorId: actor.userId,
            actorRole: actor.role,
          },
        ],
        { currentUserId: actor.userId }
      );
      return NextResponse.json({
        success: false,
        forwarded: true,
        error: {
          code: "FORWARDED",
          message: `Decision requires ${requiredOwner} authority — forwarded with full context`,
        },
        data: fwdRes.data,
      });
    }

    const result = await withOutboxTransaction(
      async (client: PoolClient) => {
        const ts = new Date().toISOString();
        let row;
        if (targetStatus === "PENDING_HOD") {
          row = await client.query(
            `UPDATE public.course_registrations
             SET status = 'PENDING_HOD', advisor_approved_at = $2::timestamptz,
                 updated_at = now()
             WHERE id = $1::uuid RETURNING *`,
            [regId, ts]
          );
        } else if (targetStatus === "APPROVED_GROUPED") {
          row = await client.query(
            `UPDATE public.course_registrations
             SET status = 'APPROVED_GROUPED', hod_approved_at = $2::timestamptz,
                 updated_at = now()
             WHERE id = $1::uuid RETURNING *`,
            [regId, ts]
          );
        } else {
          row = await client.query(
            `UPDATE public.course_registrations
             SET status = 'REJECTED', updated_at = now()
             WHERE id = $1::uuid RETURNING *`,
            [regId]
          );
        }
        if (row.rows.length === 0) throw new Error("Registration not updatable");
        return { row: row.rows[0] };
      },
      [
        {
          idempotencyKey: `cej.reg.decision.${regId}.${targetStatus}`,
          source: "cej_registrations",
          eventType: decision === "APPROVE" ? "CEJ_REGISTRATION_ADVANCED" : "CEJ_REGISTRATION_REJECTED",
          entityRef: regId,
          payload: {
            registrationId: regId,
            decision,
            reason,
            fromStatus: currentStatus,
            toStatus: targetStatus,
            decidedBy: actor.userId,
          },
          actorId: actor.userId,
          actorRole: actor.role,
        },
      ],
      { currentUserId: actor.userId }
    );

    return NextResponse.json({
      success: true,
      data: {
        registrationId: result.data.row.id,
        status: result.data.row.status,
        advisorApprovedAt: result.data.row.advisor_approved_at,
        hodApprovedAt: result.data.row.hod_approved_at,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}

export const POST = withMutationGuard(handlePost, {
  requiredRole: ["sysadmin", "admin", "hod", "faculty", "principal"],
});
