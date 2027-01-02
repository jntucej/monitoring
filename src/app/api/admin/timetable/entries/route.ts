import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { invalidateCatalogCache } from "@/lib/kernel/catalog-cache";
import { checkEntryConflicts } from "@/server/services/autonomous/timetable-studio";
import {
  TIMETABLE_MANAGE_ROLES,
  TIMETABLE_VIEW_ROLES,
  TIMETABLE_TENANT_ID,
  canManageTimetable,
  isTimetablePrivileged,
} from "@/lib/timetable-roles";

/**
 * GET /api/admin/timetable/entries — list entries (view roles, tenant-scoped).
 * POST /api/admin/timetable/entries — create a slot (manage roles).
 *
 * Per-entry PATCH/DELETE live in `entries/[id]/route.ts`.
 */

function scopedEntriesWhere(auth: AuthContext): {
  clause: string;
  params: unknown[];
} {
  const privileged = isTimetablePrivileged(auth.role);
  if (auth.departmentId && !privileged) {
    return {
      clause: `tenant_id = $1 AND section_id IN (SELECT id FROM institution.sections WHERE department_id = $2::text)`,
      params: [TIMETABLE_TENANT_ID, auth.departmentId],
    };
  }
  return { clause: `tenant_id = $1`, params: [TIMETABLE_TENANT_ID] };
}

async function handleGet(
  _req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  try {
    const where = scopedEntriesWhere(auth);
    const res = await query(
      `SELECT * FROM institution.timetable_entries
         WHERE ${where.clause}
         ORDER BY day_of_week, start_period`,
      where.params,
    );
    return NextResponse.json({ success: true, data: res.rows });
  } catch {
    // institution schema not accessible to gate_app on this host — degrade to empty.
    return NextResponse.json({ success: true, data: [] });
  }
}

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  if (!canManageTimetable(auth.role)) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "Insufficient role to add a slot",
        },
      },
      { status: 403 },
    );
  }
  const body = await req.json().catch(() => ({}));
  const {
    templateId,
    sectionId,
    dayOfWeek,
    startPeriod,
    spanPeriods = 1,
    allocationId,
    roomCode,
    policyVersion,
  } = body;

  if (
    !templateId ||
    !sectionId ||
    !dayOfWeek ||
    startPeriod === undefined ||
    !allocationId ||
    !roomCode
  ) {
    return NextResponse.json(
      {
        success: false,
        error: {
          message:
            "templateId, sectionId, dayOfWeek, startPeriod, allocationId, roomCode required",
        },
      },
      { status: 400 },
    );
  }

  try {
    // Clash blocker: validate the prospective slot through the kernel linter.
    const blocking = await checkEntryConflicts(TIMETABLE_TENANT_ID, {
      templateId,
      sectionId,
      dayOfWeek,
      startPeriod: Number(startPeriod),
      spanPeriods: Number(spanPeriods) || 1,
      allocationId,
      roomCode,
    });
    if (blocking.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "TIMETABLE_CONFLICT",
            message: blocking.map((d) => `[${d.code}] ${d.message}`).join("; "),
            diagnostics: blocking,
          },
        },
        { status: 409 },
      );
    }

    const created = await withOutboxTransaction(
      async (tx) => {
        const res = await tx.query(
          `INSERT INTO institution.timetable_entries
             (tenant_id, template_id, section_id, department_id, day_of_week,
              start_period, span_periods, allocation_id, room_code, status, policy_version, updated_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'DRAFT', $10, $11)
           RETURNING *`,
          [
            TIMETABLE_TENANT_ID,
            templateId,
            sectionId,
            auth.departmentId ?? null,
            dayOfWeek,
            Number(startPeriod),
            Number(spanPeriods) || 1,
            allocationId,
            roomCode,
            policyVersion ?? "default",
            /^[0-9a-f-]{36}$/i.test(auth.userId) ? auth.userId : null,
          ],
        );
        return res?.rows?.[0] ?? null;
      },
      {
        tenantId: TIMETABLE_TENANT_ID,
        eventType: "timetable_entry_created",
        payload: {
          template_id: templateId,
          section_id: sectionId,
          day_of_week: dayOfWeek,
          start_period: Number(startPeriod),
          span_periods: Number(spanPeriods) || 1,
          allocation_id: allocationId,
          room_code: roomCode,
          actor_id: auth.userId,
          actor_role: auth.role,
        },
      },
      undefined,
      {
        tenantId: TIMETABLE_TENANT_ID,
        actorId: auth.userId,
        actorRole: auth.role,
        actionKey: "timetable_entry_created",
        payloadSnapshot: {
          template_id: templateId,
          section_id: sectionId,
          day_of_week: dayOfWeek,
          start_period: Number(startPeriod),
          span_periods: Number(spanPeriods) || 1,
          allocation_id: allocationId,
          room_code: roomCode,
        },
      },
    );
    await invalidateCatalogCache(TIMETABLE_TENANT_ID).catch(() => undefined);
    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch {
    return NextResponse.json(
      { success: false, error: { message: "Failed to create entry" } },
      { status: 500 },
    );
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: TIMETABLE_VIEW_ROLES,
});
export const POST = withMutationGuard(handlePost, {
  requiredRole: TIMETABLE_MANAGE_ROLES,
});
