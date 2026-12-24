/**
 * src/app/api/staff/workplace/route.ts
 * GET /api/staff/workplace — returns the authenticated staff member's
 * workplace assignments with workplace details.
 * POST /api/staff/workplace — create a workplace assignment (admin only).
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const AssignmentBody = z.object({
  staff_id: z.string().uuid().optional(), // admin can assign to another staff
  workplace_id: z.string().uuid(),
  assignment_type: z.enum(["primary", "secondary", "temporary"]).default("secondary"),
  reporting_supervisor_id: z.string().uuid().optional().nullable(),
  duty_category: z.string().min(1).max(100).optional().nullable(),
  effective_from: z.string().refine(
    (d) => /^\d{4}-\d{2}-\d{2}$/.test(d),
    { message: "Date must be YYYY-MM-DD" }
  ),
  effective_to: z.string().refine(
    (d) => /^\d{4}-\d{2}-\d{2}$/.test(d),
    { message: "Date must be YYYY-MM-DD" }
  ).optional().nullable(),
  assigned_shift: z.string().uuid().optional().nullable(),
});

export const dynamic = "force-dynamic";

export const GET = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: unknown; requestId: string }) => {
  const { auth } = ctx;

  const rows = await query<{
    id: string;
    staff_id: string;
    workplace_id: string;
    workplace_name: string | null;
    assignment_type: string;
    reporting_supervisor_id: string | null;
    duty_category: string | null;
    effective_from: string;
    effective_to: string | null;
    assigned_shift: string | null;
    assigned_at: string;
    assigned_by: string | null;
    active: boolean;
  }[]>(
    `SELECT wa.id, wa.staff_id, wa.workplace_id, w.name AS workplace_name,
            wa.assignment_type, wa.reporting_supervisor_id, wa.duty_category,
            wa.effective_from, wa.effective_to, wa.assigned_shift,
            wa.assigned_at, wa.assigned_by, wa.active
     FROM public.workplace_assignments wa
     JOIN public.workplaces w ON w.id = wa.workplace_id
     WHERE wa.staff_id = $1
     ORDER BY CASE WHEN wa.assignment_type = 'primary' THEN 0 ELSE 1 END,
              wa.effective_from DESC`,
    [auth.userId]
  );

  return ok({
    assignments: rows.rows,
    count: rows.rows.length,
  });
}, {
  route: "/api/staff/workplace",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: false,
  csrf: false,
});

export const POST = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: z.infer<typeof AssignmentBody>; requestId: string }) => {
  const { auth, body } = ctx;

  // Only admin/sysadmin can create assignments for others; staff can request
  // their own but must be approved. For simplicity here, admin/sysadmin only.
  if (!["admin", "sysadmin"].includes(auth.role)) {
    return fail("FORBIDDEN", "Only admin/sysadmin can create workplace assignments", 403);
  }

  const insertRes = await query<{ id: string }>(
    `INSERT INTO public.workplace_assignments (
      staff_id, workplace_id, assignment_type, reporting_supervisor_id,
      duty_category, effective_from, effective_to, assigned_shift, assigned_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9
    ) RETURNING id`,
    [
      body.staff_id ?? auth.userId,
      body.workplace_id,
      body.assignment_type,
      body.reporting_supervisor_id ?? null,
      body.duty_category ?? null,
      body.effective_from,
      body.effective_to ?? null,
      body.assigned_shift ?? null,
      auth.userId,
    ]
  );

  return ok({
    id: insertRes.rows[0].id,
    message: "Workplace assignment created",
  });
}, {
  route: "/api/staff/workplace",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "staff_workplace", maxRequests: 20 },
  bodySchema: AssignmentBody,
  csrf: true,
});
