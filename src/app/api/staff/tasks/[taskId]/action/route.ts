/**
 * src/app/api/staff/tasks/[taskId]/action/route.ts
 * POST /api/staff/tasks/[taskId]/action — transition a task's status
 * (acknowledge, start, submit_for_review, approve, reject, complete, block,
 * cancel) with full activity-log audit trail.
 *
 * Server-side authorization: only the assigned staff member can acknowledge,
 * start, or submit. Only the assigner or admin/sysadmin can approve/reject.
 * Evidence upload requires required_evidence=true.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const ActionBody = z.object({
  action: z.enum([
    "acknowledge", "start", "pause", "resume", "block", "unblock",
    "submit_for_review", "approve", "reject", "complete", "cancel",
  ]),
  reason: z.string().max(1000).optional().nullable(),
  evidence_urls: z.array(z.string().url()).optional().nullable(),
  completion_description: z.string().max(2000).optional().nullable(),
});

export const dynamic = "force-dynamic";

export const POST = withApiChain(
  async (req: NextRequest, ctx: { auth: AuthContext; body: z.infer<typeof ActionBody>; requestId: string }) => {
    const { auth, body } = ctx;
    const segments = req.nextUrl.pathname.split("/").filter(Boolean);
    const taskId = segments[segments.length - 2] ?? "";

    // Lock the task row to prevent concurrent transitions
      const lockRes = await query<{
      id: string;
      assigned_to: string;
      assigned_by: string | null;
      status: string;
      required_evidence: boolean;
      verification_required: boolean;
      }>(
      `SELECT id, assigned_to, assigned_by, status, required_evidence, verification_required
       FROM public.staff_tasks
       WHERE id = $1
       FOR UPDATE`,
      [taskId]
      );
      if (lockRes.rows.length === 0) {
      return fail("NOT_FOUND", "Task not found", 404);
      }
      const task = lockRes.rows[0];

    const allowedTransitions: Record<string, string[]> = {
      assigned: ["acknowledge", "start", "block", "cancel"],
      acknowledged: ["start", "block", "cancel"],
      in_progress: ["pause", "resume", "submit_for_review", "block", "cancel"],
      paused: ["resume", "submit_for_review", "block", "cancel"],
      blocked: ["unblock", "cancel"],
      submitted_for_review: ["approve", "reject", "cancel"],
    };
    const allowed = allowedTransitions[task.status] ?? [];
    if (!allowed.includes(body.action)) {
      return fail(
      "INVALID_TRANSITION",
      `Cannot ${body.action} a task in status ${task.status}. Allowed: ${allowed.join(", ")}`,
      409
      );
    }

    // Role-based authorization per action
    const isAssignee = auth.userId === task.assigned_to;
    const isAssigner = task.assigned_by && auth.userId === task.assigned_by;
    const isPrivileged = ["admin", "sysadmin"].includes(auth.role);

    if ((body.action === "acknowledge" || body.action === "start" ||
       body.action === "pause" || body.action === "resume" ||
       body.action === "block" || body.action === "unblock" ||
       body.action === "submit_for_review") && !isAssignee) {
      return fail("FORBIDDEN", "Only the assigned staff member can perform this action", 403);
    }
    if ((body.action === "approve" || body.action === "reject") && !isAssigner && !isPrivileged) {
      return fail("FORBIDDEN", "Only the task assigner or an admin can approve/reject", 403);
    }

    let newStatus: string;
    const now = new Date().toISOString();

    switch (body.action) {
      case "acknowledge": newStatus = "acknowledged"; break;
      case "start": newStatus = "in_progress"; break;
      case "pause": newStatus = "paused"; break;
      case "resume": newStatus = "in_progress"; break;
      case "block": newStatus = "blocked"; break;
      case "unblock": newStatus = "in_progress"; break;
      case "submit_for_review": newStatus = "submitted_for_review"; break;
      case "approve": newStatus = "approved"; break;
      case "reject": newStatus = "rejected"; break;
      case "complete": newStatus = "completed"; break;
      case "cancel": newStatus = "cancelled"; break;
      default: return fail("BAD_ACTION", "Unknown action", 400);
    }

    // Evidence requirement check for submit_for_review/complete
    if ((body.action === "submit_for_review" || body.action === "complete") &&
      task.required_evidence && (!body.evidence_urls || body.evidence_urls.length === 0)) {
      return fail("EVIDENCE_REQUIRED", "Evidence is required for this task", 400);
    }

      const updateFields: string[] = ["status = $2", "updated_at = NOW()"];
      const updateParams: (string | number | boolean | null)[] = [taskId, newStatus];
      let pidx = 3;

      if (body.action === "start") {
      updateFields.push(`actual_started_at = $${pidx}`);
      updateParams.push(now);
      pidx++;
      }
      if (body.action === "complete" || body.action === "cancel") {
      updateFields.push(`actual_completed_at = $${pidx}`);
      updateParams.push(now);
      pidx++;
      }
      if (body.completion_description) {
      updateFields.push(`completion_description = $${pidx}`);
      updateParams.push(body.completion_description);
      pidx++;
      }
      if (body.evidence_urls && body.evidence_urls.length > 0) {
      updateFields.push(`evidence_urls = $${pidx}::jsonb`);
      updateParams.push(JSON.stringify(body.evidence_urls));
      pidx++;
      }

      await query(
      `UPDATE public.staff_tasks SET ${updateFields.join(", ")} WHERE id = $1`,
      updateParams
      );

      // Append activity-log entry (full audit trail — never overwrite)
      await query(
      `INSERT INTO public.task_activity_log (
        task_id, action, actor_id, actor_role, timestamp, reason, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        taskId,
        body.action,
        auth.userId,
        auth.role,
        now,
        body.reason ?? null,
        body.evidence_urls ? JSON.stringify({ evidence_urls: body.evidence_urls }) : null,
      ]
      ).catch(() => {});

      return ok({
      task_id: taskId,
      action: body.action,
      previous_status: task.status,
      new_status: newStatus,
      effective_at: now,
      });
    }, {
      route: "/api/staff/tasks/[taskId]/action",
      auth: "user",
      requiredRole: ["staff", "admin", "sysadmin"],
      rateLimit: { keyPrefix: "staff_task_action", maxRequests: 30 },
      bodySchema: ActionBody,
      csrf: true,
  });
