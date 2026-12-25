// /api/tpo/drives/route.ts
import { NextRequest } from "next/server";
import { z } from "zod";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

const DriveBody = z.object({
  company_id: z.string().uuid(),
  job_title: z.string().min(2),
  job_description: z.string().optional(),
  job_location: z.string().optional(),
  employment_type: z.enum(["FULL_TIME", "INTERNSHIP", "PART_TIME", "CONTRACT"]),
  package_min: z.number().optional(),
  package_max: z.number().optional(),
  currency: z.string().optional(),
  internship_stipend: z.number().optional(),
  application_url: z.string().url().optional(),
  application_opens_at: z.string().datetime().optional(),
  application_deadline: z.string().datetime().optional(),
  eligible_batches: z.array(z.number().int()).optional(),
  eligible_departments: z.array(z.string()).optional(),
  eligible_branches: z.array(z.string()).optional(),
  min_cgpa: z.number().optional(),
  active_backlogs_allowed: z.boolean().optional(),
  historical_backlogs_allowed: z.boolean().optional(),
  education_gap_allowed: z.boolean().optional(),
  required_documents: z.array(z.string()).optional(),
  full_time_conversion: z.string().optional(),
  application_form_fields: z.any().optional(),
  status: z.enum(["DRAFT", "PROCESSING", "PENDING_REVIEW", "APPROVED", "PUBLISHED", "CLOSED", "CANCELLED"]).optional(),
});

async function implGet(_req: NextRequest, _ctx: { auth: AuthContext; body: unknown; requestId: string }) {
  const { rows } = await query(
    `SELECT d.id, d.company_id, c.name AS company_name, d.job_title, d.employment_type,
            d.package_min, d.package_max, d.currency, d.application_url, d.application_deadline,
            d.eligible_batches, d.eligible_departments, d.eligible_branches, d.min_cgpa,
            d.active_backlogs_allowed, d.historical_backlogs_allowed, d.status, d.created_at, d.updated_at,
            d.job_description, d.job_location, d.required_documents, d.application_form_fields
       FROM public.tpo_placement_drives d JOIN public.tpo_companies c ON c.id = d.company_id
      ORDER BY d.created_at DESC`
  );
  return ok({ drives: rows });
}

async function implPost(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const { auth, body } = ctx;
  const parsed = DriveBody.safeParse(body);
  if (!parsed.success) return fail("VALIDATION_ERROR", parsed.error.issues[0].message, 400);
  const b = parsed.data;
  const canPublish = ["tpo", "admin", "sysadmin"].includes(auth.role);
  const driveStatus = b.status ?? "DRAFT";
  if (!canPublish && driveStatus === "PUBLISHED") return fail("FORBIDDEN", "Only TPO admins can publish drives", 403);
  if (!canPublish && driveStatus === "APPROVED") return fail("FORBIDDEN", "Only TPO admins can approve drives", 403);

  const { rows } = await query(
    `INSERT INTO public.tpo_placement_drives
       (company_id, job_title, job_description, job_location, employment_type,
        package_min, package_max, currency, internship_stipend, application_url,
        application_opens_at, application_deadline, eligible_batches, eligible_departments,
        eligible_branches, min_cgpa, active_backlogs_allowed, historical_backlogs_allowed,
        education_gap_allowed, status, created_by, required_documents, full_time_conversion, application_form_fields)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
     RETURNING *`,
    [b.company_id, b.job_title, b.job_description ?? null, b.job_location ?? null, b.employment_type,
     b.package_min ?? null, b.package_max ?? null, b.currency ?? "INR", b.internship_stipend ?? null,
     b.application_url ?? null, b.application_opens_at ?? null, b.application_deadline ?? null,
     b.eligible_batches ?? [], b.eligible_departments ?? [], b.eligible_branches ?? [],
     b.min_cgpa ?? null, b.active_backlogs_allowed ?? false, b.historical_backlogs_allowed ?? true,
     b.education_gap_allowed ?? true, driveStatus, auth.userId,
     b.required_documents ?? [], b.full_time_conversion ?? null, b.application_form_fields ?? {}]
  );
  const d = rows[0];
  await recordMutationAudit({ actorId: auth.userId, roleContext: auth.role, action: "tpo_drive_create", resource: "tpo_placement_drives", resourceId: d.id, afterState: d });
  if (d.status === "PUBLISHED" || d.status === "APPROVED") {
    await query(`UPDATE public.tpo_placement_drives SET updated_at = now() WHERE id = $1`, [d.id]);
  }
  return ok({ drive: d }, 201);
}

export const GET = withApiChain(implGet, {
  route: "/api/tpo/drives",
  auth: "user",
  requiredRole: ["tpo", "tpo", "tpo", "tpo", "admin", "sysadmin"] as any,
  rateLimit: { keyPrefix: "tpo-drives-get", maxRequests: 60, windowMs: 60_000 },
});

export const POST = withApiChain(implPost, {
  route: "/api/tpo/drives",
  auth: "user",
  requiredRole: ["tpo", "tpo", "admin", "sysadmin"] as any,
  bodySchema: DriveBody,
  rateLimit: { keyPrefix: "tpo-drives-post", maxRequests: 20, windowMs: 60_000 },
});
