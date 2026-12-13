import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withAdminMutation } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

/**
 * /api/admin/staff — the 3-layer staff & personnel CRUD.
 *
 * The single source of truth for staff is public.staff_profiles
 * (migration 20271230000005). This endpoint is the Steward-tier write
 * surface: admin/sysadmin create + patch the LAYER 1 baseline. The staff
 * member's own LAYER 2 self-service fields are written by the same table's
 * RLS policy (staff_profiles_self_service), not by this endpoint.
 *
 *   GET   — list staff (filtered by ?department= ?role= ?employment=).
 *   POST  — create a staff_profile (LAYER 1).
 */

const STAFF_CATEGORY = [
  "TEACHING", "ADMINISTRATIVE", "TECHNICAL",
  "HOSTEL_ESTATE_SECURITY", "LIBRARY", "OUTSOURCED",
] as const;
const EMPLOYMENT_TYPE = [
  "PERMANENT", "ADHOC", "PART_TIME", "VISITING", "OUTSOURCED",
] as const;
const MAP_VISIBILITY = [
  "static_wayfinding", "block_occupancy", "live_gps_readers",
] as const;

const CreateStaffSchema = z.object({
  staff_id: z.string().uuid(),
  employee_code: z.string().min(1).max(64),
  full_name: z.string().min(1).max(120),
  staff_category: z.enum(STAFF_CATEGORY),
  designation: z.string().min(1).max(120),
  system_role_key: z.string().min(1).max(32),
  employment_type: z.enum(EMPLOYMENT_TYPE),
  primary_department: z.string().max(64).optional(),
  desk_unit: z.string().max(64).optional(),
  block_or_zone: z.string().max(64).optional(),
  reporting_to_role: z.string().max(32).optional(),
  reporting_to_staff_id: z.string().uuid().optional(),
  escalation_sla_hours: z.number().int().positive().optional(),
  shift_or_working_hours: z.string().max(64).optional(),
  allowed_campus_zones: z.array(z.string()).default([]),
  map_visibility_mode: z.enum(MAP_VISIBILITY).default("static_wayfinding"),
  vendor_contract_ref: z.string().max(64).optional(),
  vendor_contract_expires_at: z.string().datetime().optional(),
});

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> {
  const department = req.nextUrl.searchParams.get("department");
  const role = req.nextUrl.searchParams.get("role");
  const employment = req.nextUrl.searchParams.get("employment");

  const where: string[] = [];
  const params: unknown[] = [];
  if (department) { params.push(department); where.push(`sp.primary_department = $${params.length}`); }
  if (role) { params.push(role); where.push(`sp.system_role_key = $${params.length}`); }
  if (employment) { params.push(employment); where.push(`sp.employment_type = $${params.length}`); }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const { rows } = await query(
    `SELECT sp.staff_id, sp.employee_code, sp.full_name, sp.staff_category,
            sp.designation, sp.system_role_key, sp.employment_type,
            sp.primary_department, sp.desk_unit, sp.block_or_zone,
            sp.reporting_to_role, sp.reporting_to_staff_id, sp.escalation_sla_hours,
            sp.shift_or_working_hours, sp.allowed_campus_zones, sp.map_visibility_mode,
            sp.vendor_contract_ref, sp.vendor_contract_expires_at,
            sp.verified_phone, sp.verified_email, sp.emergency_contact,
            sp.notification_channel, sp.shift_acknowledged_at,
            sp.active_policy_version, sp.steward_id, sp.owner_role, sp.lock_reason,
            sp.created_at, sp.updated_at
       FROM public.staff_profiles sp
       ${whereSql}
      ORDER BY sp.full_name
      LIMIT 500`,
    params
  );

  return ok({ items: rows, total: rows.length, meta: { request_id: crypto.randomUUID() } });
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> {
  const parsed = CreateStaffSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return fail("VALIDATION", "Invalid staff payload", 400, { issues: parsed.error.issues });
  }
  const s = parsed.data;

  // OUTSOURCED staff MUST carry a vendor contract (the DB CHECK enforces this;
  // surface it early with a clean 400).
  if (s.employment_type === "OUTSOURCED" && !(s.vendor_contract_ref && s.vendor_contract_expires_at)) {
    return fail("MISSING_VENDOR_CONTRACT", "OUTSOURCED staff require vendor_contract_ref + vendor_contract_expires_at", 400);
  }

  let inserted: { staff_id: string } | undefined;
  try {
    const { rows } = await query(
      `INSERT INTO public.staff_profiles
         (staff_id, employee_code, full_name, staff_category, designation,
          system_role_key, employment_type, primary_department, desk_unit,
          block_or_zone, reporting_to_role, reporting_to_staff_id,
          escalation_sla_hours, shift_or_working_hours, allowed_campus_zones,
          map_visibility_mode, vendor_contract_ref, vendor_contract_expires_at,
          steward_id, owner_role)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
       RETURNING staff_id`,
      [
        s.staff_id, s.employee_code, s.full_name, s.staff_category, s.designation,
        s.system_role_key, s.employment_type, s.primary_department ?? null,
        s.desk_unit ?? null, s.block_or_zone ?? null, s.reporting_to_role ?? null,
        s.reporting_to_staff_id ?? null, s.escalation_sla_hours ?? null,
        s.shift_or_working_hours ?? null, s.allowed_campus_zones, s.map_visibility_mode,
        s.vendor_contract_ref ?? null, s.vendor_contract_expires_at ?? null,
        ctx.auth.userId, "admin",
      ]
    );
    inserted = rows[0] as { staff_id: string };
  } catch (e) {
    // A duplicate employee_code or a FK violation (reporting_to_staff_id not
    // found, staff_id not a real user) — surface a clean 409, not a 500.
    const message = e instanceof Error ? e.message : "constraint violation";
    return fail("CONFLICT", `Could not create staff profile: ${message}`, 409);
  }
  if (!inserted) {
    return fail("NOT_CREATED", "Staff profile was not created", 500);
  }

  return ok({
    staff_id: inserted.staff_id,
    employee_code: s.employee_code,
  }, 201);
}

export const GET = withAdminMutation(handleGet);
export const POST = withAdminMutation(handlePost);
