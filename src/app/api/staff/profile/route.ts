/**
 * src/app/api/staff/profile/route.ts
 * GET /api/staff/profile — returns the authenticated staff member's profile
 * plus computed performance metrics from tasks and attendance.
 * PUT /api/staff/profile — update self-service fields (phone, email,
 * emergency contact, notification channel).
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

export const dynamic = "force-dynamic";

export const GET = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: unknown; requestId: string }) => {
  const { auth } = ctx;

  const profileRes = await query<{
    staff_id: string;
    employee_code: string;
    full_name: string;
    staff_category: string;
    designation: string;
    system_role_key: string;
    employment_type: string;
    primary_department: string | null;
    desk_unit: string | null;
    block_or_zone: string | null;
    reporting_to_role: string | null;
    reporting_to_staff_id: string | null;
    escalation_sla_hours: number | null;
    shift_or_working_hours: string | null;
    allowed_campus_zones: string[];
    map_visibility_mode: string;
    verified_phone: string | null;
    verified_email: string | null;
    emergency_contact: string | null;
    notification_channel: string | null;
    shift_acknowledged_at: string | null;
    self_service_updated_at: string | null;
    role_responsibilities: string | null;
    performance_rating: number | null;
    attendance_score: number | null;
    disciplinary_flags: string[];
    last_audit_at: string | null;
    created_at: string;
    updated_at: string;
  }[]>(
    `SELECT staff_id, employee_code, full_name, staff_category, designation,
            system_role_key, employment_type, primary_department, desk_unit,
            block_or_zone, reporting_to_role, reporting_to_staff_id,
            escalation_sla_hours, shift_or_working_hours, allowed_campus_zones,
            map_visibility_mode, verified_phone, verified_email,
            emergency_contact, notification_channel, shift_acknowledged_at,
            self_service_updated_at, role_responsibilities, performance_rating,
            attendance_score, disciplinary_flags, last_audit_at,
            created_at, updated_at
     FROM public.staff_profiles
     WHERE staff_id = $1`,
    [auth.userId]
  );
  if (profileRes.rows.length === 0) {
    return fail("NOT_FOUND", "Staff profile not found", 404);
  }
  const profile = profileRes.rows[0];

  // ── Performance metrics from staff_tasks ─────────────────────────────
  const perfRes = await query<{
    total_tasks: number;
    completed_tasks: number;
    overdue_tasks: number;
    avg_completion_minutes: number | null;
    on_time_rate: number | null;
  }[]>(
    `SELECT COUNT(*)::int AS total_tasks,
            COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_tasks,
            COUNT(*) FILTER (WHERE status <> 'completed'
              AND deadline IS NOT NULL AND deadline < NOW())::int AS overdue_tasks,
            AVG(EXTRACT(EPOCH FROM (actual_completed_at - actual_started_at)) / 60)
              FILTER (WHERE actual_completed_at IS NOT NULL AND actual_started_at IS NOT NULL)
              AS avg_completion_minutes,
            COUNT(*) FILTER (WHERE actual_completed_at IS NOT NULL AND deadline IS NOT NULL
              AND actual_completed_at <= deadline)::float /
            NULLIF(COUNT(*) FILTER (WHERE deadline IS NOT NULL AND actual_completed_at IS NOT NULL), 0)
              AS on_time_rate
     FROM public.staff_tasks
     WHERE assigned_to = $1`,
    [auth.userId]
  );
  const metrics = perfRes.rows[0];

  return ok({
    profile,
    performance: {
      total_tasks: metrics.total_tasks,
      completed_tasks: metrics.completed_tasks,
      overdue_tasks: metrics.overdue_tasks,
      avg_completion_minutes: metrics.avg_completion_minutes,
      on_time_rate: metrics.on_time_rate,
    },
  });
}, {
  route: "/api/staff/profile",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: false,
  csrf: false,
});

const ProfileUpdateBody = z.object({
  verified_phone: z.string().max(50).optional().nullable(),
  verified_email: z.string().email().max(200).optional().nullable(),
  emergency_contact: z.string().max(200).optional().nullable(),
  notification_channel: z.string().max(100).optional().nullable(),
});

export const PUT = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: z.infer<typeof ProfileUpdateBody>; requestId: string }) => {
  const { auth, body } = ctx;

  const fields: string[] = [];
  const params: (string | null)[] = [auth.userId];
  let pidx = 2;

  for (const [key, val] of Object.entries(body)) {
    if (val === undefined) continue;
    fields.push(`${key} = $${pidx}`);
    params.push(val ?? null);
    pidx++;
  }
  if (fields.length === 0) {
    return fail("BAD_REQUEST", "No fields to update", 400);
  }
  fields.push("self_service_updated_at = NOW()");

  await query(
    `UPDATE public.staff_profiles SET ${fields.join(", ")}
     WHERE staff_id = $1`,
    params
  );

  return ok({ updated: fields.length - 1 });
}, {
  route: "/api/staff/profile",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "staff_profile", maxRequests: 20 },
  bodySchema: ProfileUpdateBody,
  csrf: true,
});
