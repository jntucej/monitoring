/**
 * src/app/api/staff/tasks/list/route.ts
 * GET /api/staff/tasks/list — returns tasks assigned to the authenticated
 * staff member, plus tasks they administer. Read-only.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const TaskListQuery = z.object({
  status: z.string().optional(),
  workplace_id: z.string().uuid().optional(),
  limit: z.coerce.number().min(1).max(200).default(50),
  offset: z.coerce.number().min(0).default(0),
});

export const dynamic = "force-dynamic";

export const GET = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: unknown; requestId: string }) => {
  const { auth } = ctx;

  const search = Object.fromEntries(req.nextUrl.searchParams.entries());
  const q = TaskListQuery.parse({
    status: search.status ?? undefined,
    workplace_id: search.workplace_id ?? undefined,
    limit: search.limit ?? undefined,
    offset: search.offset ?? undefined,
  });

  const conditions: string[] = ["assigned_to = $1 OR assigned_by = $1"];
  const params: (string | number)[] = [auth.userId];
  let paramIndex = 2;

  if (q.status) {
    conditions.push(`status = $${paramIndex}`);
    params.push(q.status);
    paramIndex++;
  }
  if (q.workplace_id) {
    conditions.push(`workplace_id = $${paramIndex}`);
    params.push(q.workplace_id);
    paramIndex++;
  }

  params.push(q.limit, q.offset);

  const rows = await query<{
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
  }[]>(
    `SELECT id, title, description, task_id, priority, status, assigned_to,
            assigned_by, workplace_id, workplace_name, shift_id, deadline,
            estimated_duration_minutes, actual_started_at, actual_completed_at,
            required_evidence, verification_required, completion_description,
            evidence_urls, created_at, updated_at
     FROM public.staff_tasks
     WHERE ${conditions.join(" AND ")}
     ORDER BY created_at DESC
     LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
    params
  );

  return ok({
    tasks: rows.rows,
    count: rows.rows.length,
  });
}, {
  route: "/api/staff/tasks/list",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: false,
  csrf: false,
});
