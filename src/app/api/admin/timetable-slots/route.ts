import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withOutboxTransaction } from "@/lib/cej/outbox";
import { query } from "@/lib/postgres";
import type { PoolClient } from "pg";

/**
 * GET/POST/PATCH /api/admin/timetable-slots
 *
 * Master timetable matrix: (section, offering, day, period, room). The
 * slot grid drives student auto-wiring of weekly schedule + instructors.
 */

function getSlotId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return segments[segments.length - 1];
}

async function handleGet(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const sectionId = searchParams.get("sectionId");
    const offeringId = searchParams.get("offeringId");

    const res = await query(
      `SELECT s.id, s.section_id, s.offering_id, s.day_of_week, s.period_no,
              s.room_code, s.is_active,
              c.course_code, c.course_name, c.credits, c.category,
              cs.section_name, cs.branch_code
       FROM public.timetable_slots s
       LEFT JOIN public.course_offerings c ON c.id = s.offering_id
       LEFT JOIN public.class_sections cs ON cs.section_id = s.section_id
       WHERE ($1::uuid IS NULL OR s.section_id = $1::uuid)
         AND ($2::uuid IS NULL OR s.offering_id = $2::uuid)
       ORDER BY cs.branch_code, s.day_of_week, s.period_no, c.course_code`,
      [sectionId ?? null, offeringId ?? null]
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

    const sectionId: string | null = body.sectionId ? String(body.sectionId) : null;
    const offeringId: string | null = body.offeringId ? String(body.offeringId) : null;
    const dayOfWeek: number = Number(body.dayOfWeek ?? 0);
    const periodNo: number = Number(body.periodNo ?? 0);
    const roomCode: string | null = body.roomCode ? String(body.roomCode) : null;
    const isActive: boolean = body.isActive != null ? Boolean(body.isActive) : true;

    const errors: string[] = [];
    if (dayOfWeek < 1 || dayOfWeek > 7) errors.push("dayOfWeek must be 1–7");
    if (periodNo < 1) errors.push("periodNo must be >= 1");
    if (!sectionId) errors.push("sectionId is required");
    if (!offeringId) errors.push("offeringId is required");
    if (errors.length > 0) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION", message: errors.join("; ") } },
        { status: 422 }
      );
    }

    const idempKey = `cej.tt.create.${sectionId}.${offeringId}.${dayOfWeek}.${periodNo}`;

    const result = await withOutboxTransaction(
      async (client: PoolClient) => {
        const ins = await client.query(
          `INSERT INTO public.timetable_slots
             (section_id, offering_id, day_of_week, period_no, room_code, is_active)
           VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6)
           ON CONFLICT (section_id, day_of_week, period_no) DO NOTHING
           RETURNING id`,
          [sectionId, offeringId, dayOfWeek, periodNo, roomCode ?? null, isActive]
        );
        return { id: ins.rows[0]?.id };
      },
      [
        {
          idempotencyKey: idempKey,
          source: "cej_timetable",
          eventType: "CEJ_TIMETABLE_SLOT_CREATED",
          entityRef: sectionId ?? undefined,
          payload: { sectionId, offeringId, dayOfWeek, periodNo, roomCode, isActive },
          actorId: actor.userId,
          actorRole: actor.role,
        },
      ],
      { currentUserId: actor.userId }
    );

    return NextResponse.json({
      success: true,
      data: { id: result.data.id, sectionId, offeringId, dayOfWeek, periodNo, roomCode },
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
    const slotId = getSlotId(req);
    const body = await req.json().catch(() => ({}));

    const currentRes = await query(
      `SELECT * FROM public.timetable_slots WHERE id = $1::uuid LIMIT 1`,
      [slotId]
    );
    if (currentRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Slot not found" } },
        { status: 404 }
      );
    }
    const current: any = currentRes.rows[0];

    const errors: string[] = [];
    const nextDay = body.dayOfWeek != null ? Number(body.dayOfWeek) : current.day_of_week;
    const nextPeriod = body.periodNo != null ? Number(body.periodNo) : current.period_no;
    if (nextDay < 1 || nextDay > 7) errors.push("dayOfWeek must be 1–7");
    if (nextPeriod < 1) errors.push("periodNo must be >= 1");
    if (errors.length > 0) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION", message: errors.join("; ") } },
        { status: 422 }
      );
    }

    const result = await withOutboxTransaction(
      async (client: PoolClient) => {
        const upd = await client.query(
          `UPDATE public.timetable_slots
           SET day_of_week = $2, period_no = $3, room_code = $4,
               is_active = $5, updated_at = now()
           WHERE id = $1::uuid
           RETURNING *`,
          [slotId, nextDay, nextPeriod,
           body.roomCode != null ? String(body.roomCode) : current.room_code,
           body.isActive != null ? Boolean(body.isActive) : current.is_active]
        );
        return { row: upd.rows[0] };
      },
      [
        {
          idempotencyKey: `cej.tt.patch.${slotId}.${Date.now()}`,
          source: "cej_timetable",
          eventType: "CEJ_TIMETABLE_SLOT_UPDATED",
          entityRef: slotId,
          payload: { slotId, changes: { dayOfWeek: nextDay, periodNo: nextPeriod } },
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
  requiredRole: ["sysadmin", "admin", "hod", "faculty", "principal", "student"],
});
export const POST = withMutationGuard(handlePost, {
  requiredRole: ["sysadmin", "admin", "hod", "principal"],
});
export const PATCH = withMutationGuard(handlePatch, {
  requiredRole: ["sysadmin", "admin", "hod", "principal"],
});
