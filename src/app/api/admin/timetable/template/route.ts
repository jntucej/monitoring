import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { invalidateCatalogCache } from "@/lib/kernel/catalog-cache";
import { buildTimetableCatalog } from "@/server/services/autonomous/timetable-studio";
import {
  TIMETABLE_MANAGE_ROLES,
  TIMETABLE_VIEW_ROLES,
  TIMETABLE_TENANT_ID,
  canManageTimetable,
} from "@/lib/timetable-roles";

/**
 * GET /api/admin/timetable/template — fetch the timetable catalog scoped to the caller.
 * POST /api/admin/timetable/template — create a new DRAFT template (manage roles),
 *   committed atomically with an outbox event + audit_trail row.
 *
 * Multi-role access: the timetable studio is HOD-owned but visible to the
 * academic hierarchy + faculty + student (read-only views) + admin/sysadmin.
 */

async function handleGet(
  _req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  try {
    const catalog = await buildTimetableCatalog(TIMETABLE_TENANT_ID, {
      role: auth.role,
      departmentId: auth.departmentId,
      userId: auth.userId,
    });

    return NextResponse.json({
      success: true,
      data: {
        ...catalog,
        canManage: canManageTimetable(auth.role),
      },
    });
  } catch {
    // institution schema not accessible to gate_app on this host — degrade to empty.
    return NextResponse.json({
      success: true,
      data: { catalog: null, canManage: canManageTimetable(auth.role) },
    });
  }
}

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  if (!canManageTimetable(auth.role)) {
    return NextResponse.json(
      { success: false, error: { code: "FORBIDDEN", message: "Insufficient role to create a template" } },
      { status: 403 }
    );
  }
  const body = await req.json().catch(() => ({}));
  const {
    templateCode,
    regulationCode,
    academicYear,
    workingDays,
    slots,
    effectiveWindow,
    departmentId,
  } = body;

  if (!templateCode || !regulationCode || !academicYear) {
    return NextResponse.json(
      { success: false, error: { message: "templateCode, regulationCode, academicYear required" } },
      { status: 400 }
    );
  }

  const windowArr: string[] = Array.isArray(effectiveWindow)
    ? effectiveWindow.map((v: unknown) => String(v))
    : typeof effectiveWindow === "string" && effectiveWindow.trim()
      ? effectiveWindow.split(",").map((s: string) => s.trim()).filter(Boolean)
      : [];

  try {
    const created = await withOutboxTransaction(
      async (tx) => {
        const res = await tx.query(
          `INSERT INTO institution.timetable_templates
             (tenant_id, department_id, template_code, regulation_code, academic_year,
              working_days, slots_json, effective_window, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'DRAFT')
           RETURNING *`,
          [
            TIMETABLE_TENANT_ID,
            departmentId ?? auth.departmentId ?? null,
            templateCode,
            regulationCode,
            academicYear,
            JSON.stringify(Array.isArray(workingDays) ? workingDays : []),
            JSON.stringify(Array.isArray(slots) ? slots : []),
            JSON.stringify(windowArr),
          ]
        );
        return res?.rows?.[0] ?? null;
      },
      {
        tenantId: TIMETABLE_TENANT_ID,
        eventType: "timetable_template_created",
        payload: {
          template_code: templateCode,
          regulation_code: regulationCode,
          academic_year: academicYear,
          actor_id: auth.userId,
          actor_role: auth.role,
        },
      },
      undefined,
      {
        tenantId: TIMETABLE_TENANT_ID,
        actorId: auth.userId,
        actorRole: auth.role,
        actionKey: "timetable_template_created",
        payloadSnapshot: {
          template_code: templateCode,
          regulation_code: regulationCode,
          academic_year: academicYear,
          department_id: departmentId ?? auth.departmentId ?? null,
        },
      }
    );
    await invalidateCatalogCache(TIMETABLE_TENANT_ID).catch(() => undefined);
    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch {
    return NextResponse.json(
      { success: false, error: { message: "Failed to create template" } },
      { status: 500 }
    );
  }
}

export const GET = withAuthorization(handleGet, { requiredRole: TIMETABLE_VIEW_ROLES });
export const POST = withMutationGuard(handlePost, {
  requiredRole: TIMETABLE_MANAGE_ROLES,
});
