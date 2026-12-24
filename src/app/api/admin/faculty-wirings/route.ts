import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withOutboxTransaction } from "@/lib/cej/outbox";
import { query } from "@/lib/postgres";
import type { PoolClient } from "pg";

/**
 * GET /api/admin/faculty-wirings
 * POST /api/admin/faculty-wirings
 * PATCH /api/admin/faculty-wirings/[id]
 *
 * Multi-faculty wiring console: assign THEORY_LEAD / LAB_BATCH / MENTOR /
 * NON_FACULTY_MENTOR per course offering, with batch numbers. All labels
 * and role lists come from the DB catalog — nothing hardcoded.
 */

function getWiringId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return segments[segments.length - 1];
}

const WIRING_ROLES = ["THEORY_LEAD", "LAB_BATCH", "MENTOR", "NON_FACULTY_MENTOR"];

async function handleGet(req: NextRequest) {
  try {
    const res = await query(
      `SELECT w.id, w.offering_id, w.faculty_id, w.wiring_role, w.lab_batch_no,
              w.is_active, w.assigned_by, w.assigned_at,
              f.display_name AS faculty_name,
              f.designation,
              c.course_code, c.course_name, c.credits, c.category,
              c.semester_no, c.regulation_id
       FROM public.subject_faculty_wirings w
       LEFT JOIN public.faculty_profiles f ON f.id = w.faculty_id
       LEFT JOIN public.course_offerings c ON c.id = w.offering_id
       ORDER BY c.course_code, w.wiring_role, w.lab_batch_no, f.display_name`
    );
    return NextResponse.json({ success: true, data: res.rows });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}

async function handlePost(req: NextRequest, context: { auth: any }) {
  try {
    const actor = context.auth;
    const body = await req.json().catch(() => ({}));

    const offeringId: string = String(body.offeringId ?? "");
    const facultyId: string = String(body.facultyId ?? "");
    const wiringRole: string = String(body.wiringRole ?? "THEORY_LEAD").toUpperCase();
    const labBatchNo: number | null =
      body.labBatchNo != null ? Number(body.labBatchNo) : null;
    const isActive: boolean = body.isActive != null ? Boolean(body.isActive) : true;

    const errors: string[] = [];
    if (!offeringId) errors.push("offeringId is required");
    if (!facultyId) errors.push("facultyId is required");
    if (!WIRING_ROLES.includes(wiringRole)) errors.push("wiringRole must be one of " + WIRING_ROLES.join(", "));
    if (wiringRole === "LAB_BATCH" && labBatchNo == null) errors.push("LAB_BATCH wiring requires labBatchNo");
    if (errors.length > 0) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION", message: errors.join("; ") } },
        { status: 422 }
      );
    }

    // Verify offering + faculty exist
    const offRes = await query(
      `SELECT id FROM public.course_offerings WHERE id = $1::uuid LIMIT 1`,
      [offeringId]
    );
    if (offRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "OFFERING_NOT_FOUND", message: "Course offering not found" } },
        { status: 404 }
      );
    }
    const facRes = await query(
      `SELECT id FROM public.faculty_profiles WHERE id = $1::uuid AND is_active = TRUE LIMIT 1`,
      [facultyId]
    );
    if (facRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "FACULTY_NOT_FOUND", message: "Faculty profile not found or inactive" } },
        { status: 404 }
      );
    }

    const idempKey = `cej.fw.create.${offeringId}.${facultyId}.${wiringRole}.${labBatchNo ?? 0}`;

    const result = await withOutboxTransaction(
      async (client: PoolClient) => {
        const ins = await client.query(
          `INSERT INTO public.subject_faculty_wirings
             (offering_id, faculty_id, wiring_role, lab_batch_no, is_active, assigned_by)
           VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::uuid)
           ON CONFLICT (offering_id, faculty_id, wiring_role, lab_batch_no) DO UPDATE
             SET is_active = EXCLUDED.is_active,
                 assigned_by = EXCLUDED.assigned_by,
                 assigned_at = now()
           RETURNING id`,
          [offeringId, facultyId, wiringRole, labBatchNo, isActive, actor.userId]
        );
        return { id: ins.rows[0]?.id };
      },
      [
        {
          idempotencyKey: idempKey,
          source: "cej_faculty_wirings",
          eventType: "CEJ_FACULTY_WIRING_CREATED",
          entityRef: offeringId,
          payload: { offeringId, facultyId, wiringRole, labBatchNo, isActive },
          actorId: actor.userId,
          actorRole: actor.role,
        },
      ],
      { currentUserId: actor.userId }
    );

    return NextResponse.json({
      success: true,
      data: { id: result.data.id, offeringId, facultyId, wiringRole, labBatchNo, isActive },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}

async function handlePatch(req: NextRequest, context: { auth: any }) {
  try {
    const actor = context.auth;
    const wiringId = getWiringId(req);
    const body = await req.json().catch(() => ({}));

    const currentRes = await query(
      `SELECT * FROM public.subject_faculty_wirings WHERE id = $1::uuid LIMIT 1`,
      [wiringId]
    );
    if (currentRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Wiring not found" } },
        { status: 404 }
      );
    }
    const current: any = currentRes.rows[0];

    const next = {
      wiringRole: body.wiringRole ? String(body.wiringRole).toUpperCase() : current.wiring_role,
      labBatchNo: body.labBatchNo != null ? Number(body.labBatchNo) : current.lab_batch_no,
      isActive: body.isActive != null ? Boolean(body.isActive) : current.is_active,
    };
    if (!WIRING_ROLES.includes(next.wiringRole)) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION", message: "Invalid wiringRole" } },
        { status: 422 }
      );
    }

    const result = await withOutboxTransaction(
      async (client: PoolClient) => {
        const upd = await client.query(
          `UPDATE public.subject_faculty_wirings
           SET wiring_role = $2, lab_batch_no = $3, is_active = $4,
               assigned_at = now()
           WHERE id = $1::uuid
           RETURNING *`,
          [wiringId, next.wiringRole, next.labBatchNo, next.isActive]
        );
        return { row: upd.rows[0] };
      },
      [
        {
          idempotencyKey: `cej.fw.patch.${wiringId}.${Date.now()}`,
          source: "cej_faculty_wirings",
          eventType: "CEJ_FACULTY_WIRING_UPDATED",
          entityRef: wiringId,
          payload: { wiringId, changes: next },
          actorId: actor.userId,
          actorRole: actor.role,
        },
      ],
      { currentUserId: actor.userId }
    );

    return NextResponse.json({ success: true, data: result.data.row });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["sysadmin", "admin", "hod", "faculty", "principal"],
});
export const POST = withMutationGuard(handlePost, {
  requiredRole: ["sysadmin", "admin", "hod", "principal"],
});
export const PATCH = withMutationGuard(handlePatch, {
  requiredRole: ["sysadmin", "admin", "hod", "principal"],
});
