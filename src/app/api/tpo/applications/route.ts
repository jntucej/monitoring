import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

// Field types supported by the dynamic form system.
type FieldType = "text" | "textarea" | "email" | "number" | "select" | "radio" | "checkbox" | "url" | "date";

interface FormField {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  help?: string;
  options?: string[];
  min?: number;
  max?: number;
  maxLength?: number;
}

interface FormConfig {
  fields?: FormField[];
}

function validateFormData(config: FormConfig, data: any): { valid: boolean; errors: Record<string, string>; cleaned: Record<string, any> } {
  const errors: Record<string, string> = {};
  const cleaned: Record<string, any> = {};
  const fields = Array.isArray(config?.fields) ? config.fields : [];
  const allowed = new Set(fields.map(f => f.name));

  // Reject unknown fields
  for (const k of Object.keys(data || {})) {
    if (!allowed.has(k)) errors[k] = "unknown field";
  }

  for (const f of fields) {
    const v = data?.[f.name];
    const has = v !== undefined && v !== null && v !== "";
    if (f.required && !has) { errors[f.name] = "required"; continue; }
    if (!has) { cleaned[f.name] = null; continue; }

    switch (f.type) {
      case "email": {
        if (typeof v !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) errors[f.name] = "invalid email"; else cleaned[f.name] = v; break;
      }
      case "url": {
        if (typeof v !== "string") { errors[f.name] = "invalid url"; break; }
        try { new URL(v); cleaned[f.name] = v; } catch { errors[f.name] = "invalid url"; } break;
      }
      case "number": {
        const n = typeof v === "number" ? v : Number(v);
        if (isNaN(n)) { errors[f.name] = "must be a number"; break; }
        if (f.min != null && n < f.min) { errors[f.name] = `minimum ${f.min}`; break; }
        if (f.max != null && n > f.max) { errors[f.name] = `maximum ${f.max}`; break; }
        cleaned[f.name] = n; break;
      }
      case "select":
      case "radio": {
        if (!f.options || !f.options.includes(v)) { errors[f.name] = "invalid option"; break; }
        cleaned[f.name] = v; break;
      }
      case "checkbox": {
        if (v !== true && v !== "true" && v !== 1) { errors[f.name] = "must be checked"; break; }
        cleaned[f.name] = true; break;
      }
      case "date": {
        const d = new Date(v);
        if (isNaN(d.getTime())) { errors[f.name] = "invalid date"; break; }
        cleaned[f.name] = v; break;
      }
      default: {
        if (typeof v !== "string") { errors[f.name] = "invalid text"; break; }
        if (f.maxLength != null && v.length > f.maxLength) { errors[f.name] = `max ${f.maxLength} chars`; break; }
        cleaned[f.name] = v; break;
      }
    }
  }
  return { valid: Object.keys(errors).length === 0, errors, cleaned };
}

async function implGet(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const { auth } = ctx as { auth: AuthContext };
  const driveId = req.nextUrl.searchParams.get("drive_id");
  if (driveId) {
    const { rows } = await query(
      `SELECT a.*, u.name, u.roll FROM public.tpo_applications a JOIN public.users u ON u.id = a.student_id WHERE a.drive_id = $1 ORDER BY a.created_at DESC`,
      [driveId]
    );
    return ok({ applications: rows });
  }
  const { rows } = await query(
    `SELECT a.*, u.name FROM public.tpo_applications a JOIN public.users u ON u.id = a.student_id WHERE a.student_id = $1 ORDER BY a.created_at DESC`,
    [auth.userId]
  );
  return ok({ applications: rows });
}

async function implPost(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const { auth, body } = ctx as { auth: AuthContext; body: any };
  const driveId = body?.drive_id;
  const formData = body?.form_data ?? {};
  if (!driveId) return fail("VALIDATION_ERROR", "drive_id required", 400);

  // Verify drive is published
  const d = await query<{ status: string; application_deadline: string | null; application_form_fields: any; application_url: string | null }>(
    `SELECT status, application_deadline::text, application_form_fields, application_url FROM public.tpo_placement_drives WHERE id = $1`, [driveId]
  );
  if (d.rows.length === 0) return fail("NOT_FOUND", "drive not found", 404);
  if (d.rows[0].status !== "PUBLISHED") return fail("FORBIDDEN", "Drive not published", 403);
  if (d.rows[0].application_deadline && new Date(d.rows[0].application_deadline) < new Date()) {
    return fail("FORBIDDEN", "Application deadline has passed", 403);
  }

  // Verify student is eligible
  const ev = await query<{ status: string }>(
    `SELECT status FROM public.tpo_eligibility_evaluations WHERE drive_id = $1 AND student_id = $2 AND status = 'ELIGIBLE'`,
    [driveId, auth.userId]
  );
  if (ev.rows.length === 0) return fail("FORBIDDEN", "Not eligible for this drive", 403);

  // Route guard: this endpoint is the INTERNAL application path only.
  // External-URL drives must use the external_open action; they never mark APPLIED here.
  if (d.rows[0].application_url) return fail("FORBIDDEN", "This drive accepts applications externally only", 403);

  // Load authoritative form config from DB
  const config: FormConfig = d.rows[0].application_form_fields ?? {};
  const hasForm = Array.isArray(config?.fields) && config.fields.length > 0;
  if (!hasForm) return fail("FORBIDDEN", "No application form configured for this drive", 403);

  // If form is configured, validate form_data against it
  let validatedData: Record<string, any> = {};
  if (hasForm) {
    const { valid, errors, cleaned } = validateFormData(config, formData);
    if (!valid) return fail("VALIDATION_ERROR", JSON.stringify(errors), 400);
    validatedData = cleaned;
  }

  // Duplicate prevention: unique(drive_id, student_id) + transactional insert
  const { rows } = await query(
    `INSERT INTO public.tpo_applications (drive_id, student_id, status, applied_at, form_data)
     VALUES ($1,$2,'APPLIED',NOW(),$3::jsonb)
     ON CONFLICT (drive_id, student_id) DO UPDATE
       SET status = 'APPLIED', applied_at = COALESCE(public.tpo_applications.applied_at, NOW()),
           form_data = EXCLUDED.form_data, updated_at = NOW()
     RETURNING *`,
    [driveId, auth.userId, JSON.stringify(validatedData)]
  );
  await recordMutationAudit({ actorId: auth.userId, roleContext: auth.role, action: "tpo_application_submit", resource: "tpo_applications", resourceId: rows[0].id, afterState: rows[0] });
  return ok({ application: rows[0] }, 201);
}

export const GET = withApiChain(implGet, { route: "/api/tpo/applications", auth: "user", requiredRole: ["tpo", "admin", "sysadmin", "student"] as any, rateLimit: { keyPrefix: "tpo-apps-get", maxRequests: 60, windowMs: 60000 } });
export const POST = withApiChain(implPost, { route: "/api/tpo/applications", auth: "user", requiredRole: ["student", "tpo", "admin", "sysadmin"] as any, rateLimit: { keyPrefix: "tpo-apps-post", maxRequests: 20, windowMs: 60000 } });
