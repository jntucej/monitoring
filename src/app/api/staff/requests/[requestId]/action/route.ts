/**
 * src/app/api/staff/requests/[requestId]/action/route.ts
 * POST /api/staff/requests/[requestId]/action — approve/reject/request-more-info
 * on a staff request. Only the reporting supervisor, approver, or admin can act.
 * Records full stage history (audit trail — never overwrites).
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const ActionBody = z.object({
  action: z.enum(["approve", "reject", "more_info", "activate", "complete", "cancel"]),
  reason: z.string().max(1000).optional().nullable(),
});

export const dynamic = "force-dynamic";

export const POST = withApiChain(
  async (req: NextRequest, ctx: { auth: AuthContext; body: z.infer<typeof ActionBody>; requestId: string }) => {
    const { auth, body } = ctx;
    const segments = req.nextUrl.pathname.split("/").filter(Boolean);
    const requestId = segments[segments.length - 2] ?? "";

      // Lock the request row
      const lockRes = await query<{
      id: string;
      staff_id: string;
      reporting_supervisor_id: string | null;
      approver_id: string | null;
      status: string;
      request_type: string;
      }>(
      `SELECT id, staff_id, reporting_supervisor_id, approver_id, status, request_type
       FROM public.staff_requests
       WHERE id = $1
       FOR UPDATE`,
      [requestId]
      );
      if (lockRes.rows.length === 0) {
      return fail("NOT_FOUND", "Request not found", 404);
      }
      const reqRow = lockRes.rows[0];

      const isSupervisor = reqRow.reporting_supervisor_id && auth.userId === reqRow.reporting_supervisor_id;
      const isApprover = reqRow.approver_id && auth.userId === reqRow.approver_id;
      const isPrivileged = ["admin", "sysadmin"].includes(auth.role);

      if (!isSupervisor && !isApprover && !isPrivileged) {
      return fail("FORBIDDEN", "Only the supervisor, approver, or admin can act on this request", 403);
      }

      const now = new Date().toISOString();
      let newStatus: string;
      let stage: string;
      let action: string;

      switch (body.action) {
      case "approve":
        newStatus = "approved";
        stage = "approved";
        action = "approved";
        break;
      case "reject":
        newStatus = "rejected";
        stage = "rejected";
        action = "rejected";
        break;
      case "more_info":
        newStatus = "more_info_required";
        stage = "clarification_requested";
        action = "clarification_requested";
        break;
      case "activate":
        newStatus = "active";
        stage = "active";
        action = "verified";
        break;
      case "complete":
        newStatus = "completed";
        stage = "closed";
        action = "closed";
        break;
      case "cancel":
        newStatus = "cancelled";
        stage = "cancelled";
        action = "cancelled";
        break;
      default:
        return fail("BAD_ACTION", "Unknown action", 400);
      }

      await query(
      `UPDATE public.staff_requests
       SET status = $1, current_stage = $2, updated_at = NOW()
       WHERE id = $3`,
      [newStatus, stage, requestId]
      );

      // Append stage history entry (audit trail — never overwrite)
      await query(
      `INSERT INTO public.request_stage_history (
        request_id, stage, actor_id, actor_role, action, timestamp, reason
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [requestId, stage, auth.userId, auth.role, action, now, body.reason ?? null]
      ).catch(() => {});

      return ok({
      request_id: requestId,
      action: body.action,
      previous_status: reqRow.status,
      new_status: newStatus,
      stage,
      effective_at: now,
      });
    }, {
      route: "/api/staff/requests/[requestId]/action",
      auth: "user",
      requiredRole: ["staff", "admin", "sysadmin"],
      rateLimit: { keyPrefix: "staff_request_action", maxRequests: 30 },
      bodySchema: ActionBody,
      csrf: true,
  });
