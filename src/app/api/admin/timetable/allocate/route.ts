import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import { errMsg } from "@/lib/err-msg";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { invalidateCatalogCache } from "@/lib/kernel/catalog-cache";
import { TIMETABLE_MANAGE_ROLES, TIMETABLE_TENANT_ID, canManageTimetable } from "@/lib/timetable-roles";

class TemplateNotFoundError extends Error {}

/**
 * POST /api/admin/timetable/allocate — bulk allocate subjects/labs to sections.
 * Manage roles only (HOD / principal / admin / OIE / exam_branch / committee).
 *
 * Body: { templateId, allocations: [{ sectionId, sNo, courseCode, shortForm, subjectName, category, workloadLabel, targetPeriods, defaultSpan, defaultRoomCode, facultyIds, departmentId? }] }
 */

async function handleGet(
  _req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  if (!canManageTimetable(auth.role)) {
    return NextResponse.json(
      { success: false, error: { code: "FORBIDDEN", message: "Insufficient role to view faculty roster" } },
      { status: 403 }
    );
  }
  try {
    // Faculty roster for the co-instructor / allocation picker.
    // Scoped to the caller's department when they are a HOD.
    let res;
    try {
      const dept = auth.departmentId ? `AND department_id = $2` : "";
      const params = auth.departmentId ? [TIMETABLE_TENANT_ID, auth.departmentId] : [TIMETABLE_TENANT_ID];
      res = await query(
        `SELECT id, email, name, department_id, status
         FROM public.users
         WHERE role = 'faculty' AND tenant_id = $1 ${dept}
         ORDER BY name`,
        params,
      );
    } catch {
      // tenant_id column may not exist on public.users in some deployments;
      // retry without it so the roster still loads.
      const dept = auth.departmentId ? `AND department_id = $1` : "";
      const params = auth.departmentId ? [auth.departmentId] : [];
      res = await query(
        `SELECT id, email, name, department_id, status
         FROM public.users
         WHERE role = 'faculty' ${dept}
         ORDER BY name`,
        params,
      );
    }
    return NextResponse.json({ success: true, data: res?.rows ?? [] });
  } catch (error) {
    // A query failure is not an empty roster — reporting success:false keeps
    // the UI from rendering a green "no faculty" state when the DB errored.
    return NextResponse.json(
      { success: false, error: { code: "DB_ERROR", message: errMsg(error) } },
      { status: 500 },
    );
  }
}

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  if (!canManageTimetable(auth.role)) {
    return NextResponse.json(
      { success: false, error: { code: "FORBIDDEN", message: "Insufficient role to allocate subjects" } },
      { status: 403 }
    );
  }
  const body = await req.json();

  const { templateId, allocations } = body;

  if (!templateId || !Array.isArray(allocations) || allocations.length === 0) {
    return NextResponse.json(
      { success: false, error: { message: "templateId and allocations array required" } },
      { status: 400 }
    );
  }

  try {
    const inserted = await withOutboxTransaction(
      async (tx) => {
        const tmpl = await tx.query(
          `SELECT id FROM institution.timetable_templates WHERE id = $1 AND tenant_id = $2`,
          [templateId, TIMETABLE_TENANT_ID]
        );
        if (!tmpl?.rows?.[0]) {
          throw new TemplateNotFoundError();
        }

        const rows: unknown[] = [];
        for (const a of allocations) {
          const res = await tx.query(
            `INSERT INTO institution.subject_allocations
               (tenant_id, section_id, department_id, s_no, course_code, short_form, subject_name, category, workload_label, target_periods, default_span, default_room_code, faculty_ids, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, TRUE)
             RETURNING *`,
            [
              TIMETABLE_TENANT_ID,
              a.sectionId,
              a.departmentId ?? auth.departmentId ?? null,
              a.sNo ?? 1,
              a.courseCode,
              a.shortForm,
              a.subjectName,
              a.category ?? "THEORY",
              a.workloadLabel,
              a.targetPeriods ?? 5,
              a.defaultSpan ?? 1,
              a.defaultRoomCode ?? "",
              a.facultyIds ?? [],
            ]
          );
          if (res?.rows?.[0]) rows.push(res.rows[0]);
        }
        return rows;
      },
      {
        tenantId: TIMETABLE_TENANT_ID,
        eventType: "timetable_allocations_created",
        payload: {
          template_id: templateId,
          allocation_count: allocations.length,
          actor_id: auth.userId,
          actor_role: auth.role,
        },
      },
      undefined,
      {
        tenantId: TIMETABLE_TENANT_ID,
        actorId: auth.userId,
        actorRole: auth.role,
        actionKey: "timetable_allocations_created",
        payloadSnapshot: {
          template_id: templateId,
          allocation_count: allocations.length,
        },
      }
    );
    await invalidateCatalogCache(TIMETABLE_TENANT_ID).catch(() => undefined);
    return NextResponse.json({ success: true, data: inserted }, { status: 201 });
  } catch (error) {
    if (error instanceof TemplateNotFoundError) {
      return NextResponse.json(
        { success: false, error: { message: "Template not found" } },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { success: false, error: { message: "Failed to allocate subjects" } },
      { status: 500 }
    );
  }
}

export const GET = withAuthorization(handleGet, { requiredRole: TIMETABLE_MANAGE_ROLES });
export const POST = withMutationGuard(handlePost, {
  requiredRole: TIMETABLE_MANAGE_ROLES,
});
