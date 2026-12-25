// /api/tpo/dashboard/route.ts
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function implGet(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const [companies, drives, eligible, applications, notified, failed, pendingApprovals, recentActivity] = await Promise.all([
    query<{ total: string }>(`SELECT COUNT(*) AS total FROM public.tpo_companies`),
    query<{ total: string; active: string }>(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE status IN ('PUBLISHED','APPROVED')) AS active FROM public.tpo_placement_drives`),
    query<{ total: string }>(`SELECT COUNT(*) AS total FROM public.tpo_eligibility_evaluations WHERE status = 'ELIGIBLE'`),
    query<{ total: string; selected: string }>(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE status = 'SELECTED') AS selected FROM public.tpo_applications`),
    query<{ total: string }>(`SELECT COUNT(DISTINCT student_id) AS total FROM public.tpo_notification_recipients WHERE status IN ('SENT','DELIVERED')`),
    query<{ total: string }>(`SELECT COUNT(*) AS total FROM public.tpo_notification_recipients WHERE status = 'FAILED'`),
    query<{ total: string }>(`SELECT COUNT(*) AS total FROM public.tpo_placement_drives WHERE status = 'PENDING_REVIEW'`),
    query<{ id: string; action: string; resource_type: string; created_at: string }>(`SELECT id, action, resource_type, created_at FROM public.tpo_audit_events ORDER BY created_at DESC LIMIT 10`),
  ]);

  const upcomingDrives = await query<{ id: string; company_name: string; job_title: string; application_deadline: string }>(
    `SELECT d.id, c.name AS company_name, d.job_title, d.application_deadline::text
       FROM public.tpo_placement_drives d JOIN public.tpo_companies c ON c.id = d.company_id
      WHERE d.application_deadline >= NOW() AND d.status IN ('PUBLISHED','APPROVED')
      ORDER BY d.application_deadline ASC LIMIT 10`
  );

  const recentCompanies = await query<{ id: string; name: string; created_at: string }>(
    `SELECT id, name, created_at::text FROM public.tpo_companies ORDER BY created_at DESC LIMIT 5`
  );

  const pendingCirculars = await query<{ id: string; document_id: string; status: string; created_at: string }>(
    `SELECT id, document_id, status, created_at::text FROM public.tpo_circular_extractions WHERE status IN ('PENDING','EXTRACTED') ORDER BY created_at DESC LIMIT 10`
  );

  const deadlines = await query<{ drive_id: string; company_name: string; job_title: string; application_deadline: string }>(
    `SELECT d.id AS drive_id, c.name AS company_name, d.job_title, d.application_deadline::text
       FROM public.tpo_placement_drives d JOIN public.tpo_companies c ON c.id = d.company_id
      WHERE d.application_deadline >= NOW() AND d.status IN ('PUBLISHED','APPROVED')
      ORDER BY d.application_deadline ASC LIMIT 10`
  );

  return ok({
    stats: {
      total_companies: Number(companies.rows[0]?.total ?? 0),
      active_drives: Number(drives.rows[0]?.active ?? 0),
      total_drives: Number(drives.rows[0]?.total ?? 0),
      total_eligible_students: Number(eligible.rows[0]?.total ?? 0),
      students_notified: Number(notified.rows[0]?.total ?? 0),
      applications_submitted: Number(applications.rows[0]?.total ?? 0),
      students_selected: Number(applications.rows[0]?.selected ?? 0),
      pending_approvals: Number(pendingApprovals.rows[0]?.total ?? 0),
      failed_deliveries: Number(failed.rows[0]?.total ?? 0),
    },
    upcoming_drives: upcomingDrives.rows,
    recent_companies: recentCompanies.rows,
    pending_circulars: pendingCirculars.rows,
    recent_activity: recentActivity.rows,
    important_deadlines: deadlines.rows,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/tpo/dashboard",
  auth: "user",
  requiredRole: ["tpo", "tpo", "tpo", "tpo", "admin", "sysadmin"] as any,
  rateLimit: { keyPrefix: "tpo-dashboard", maxRequests: 60, windowMs: 60_000 },
});