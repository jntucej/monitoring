/**
 * src/app/api/staff/tasks/[taskId]/route.ts
 * GET /api/staff/tasks/[taskId] — returns a single task with its checklist
 * items and activity log. Read-only.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

export const dynamic = "force-dynamic";

export const GET = withApiChain(
  async (req: NextRequest, ctx: { auth: AuthContext; requestId: string }) => {
    const { auth } = ctx;
    const segments = req.nextUrl.pathname.split("/").filter(Boolean);
    const taskId = segments[segments.length - 2] ?? "";

    const taskRes = await query<{
      id: string;
      title: string;
      description: string | null;
      task_id: string;
      priority: string;
      status: string;
      assigned_to: string;
      assigned_by: string | null;
      workplace_id: string | null;
      workplace_name: string | null;
      shift_id: string | null;
      deadline: string | null;
      estimated_duration_minutes: number | null;
      actual_started_at: string | null;
      actual_completed_at: string | null;
      required_evidence: boolean;
      verification_required: boolean;
      completion_description: string | null;
      evidence_urls: string[];
      created_at: string;
      updated_at: string;
    }>(
      `SELECT id, title, description, task_id, priority, status, assigned_to,
            assigned_by, workplace_id, workplace_name, shift_id, deadline,
            estimated_duration_minutes, actual_started_at, actual_completed_at,
            required_evidence, verification_required, completion_description,
            evidence_urls, created_at, updated_at
     FROM public.staff_tasks
     WHERE id = $1
       AND (assigned_to = $2 OR assigned_by = $2 OR current_setting('app.current_user_role', true) IN ('admin','sysadmin'))`,
      [taskId, auth.userId]
    );
      if (taskRes.rows.length === 0) {
      return fail("NOT_FOUND", "Task not found", 404);
      }
      const task = taskRes.rows[0];

      const checklistRes = await query<{
      id: string;
      text: string;
      required: boolean;
      checked: boolean;
      checked_at: string | null;
      }>(
      `SELECT id, text, required, checked, checked_at::text AS checked_at
       FROM public.task_checklist_items
       WHERE task_id = $1
       ORDER BY id ASC`,
      [taskId]
      );

      const activityRes = await query<{
      id: string;
      action: string;
      actor_id: string | null;
      actor_role: string | null;
      timestamp: string;
      reason: string | null;
      metadata: Record<string, unknown> | null;
      }>(
      `SELECT id, action, actor_id, actor_role, timestamp::text AS timestamp,
              reason, metadata
       FROM public.task_activity_log
       WHERE task_id = $1
       ORDER BY timestamp ASC`,
      [taskId]
      );

      return ok({
      ...task,
      checklist_items: checklistRes.rows,
      activity_log: activityRes.rows,
      });
    }, {
      route: "/api/staff/tasks/[taskId]",
      auth: "user",
      requiredRole: ["staff", "admin", "sysadmin"],
      rateLimit: false,
      csrf: false,
  });
