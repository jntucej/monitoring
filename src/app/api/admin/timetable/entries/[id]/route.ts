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
  TIMETABLE_TENANT_ID,
  canManageTimetable,
} from "@/lib/timetable-roles";

/**
 * PATCH /api/admin/timetable/entries/[id] — edit a slot (move day/period, change
 * span, room, allocation or status). Manage roles only. Runs the clash blocker
 * on the prospective state, then commits the update + outbox + audit atomically.
 *
 * DELETE /api/admin/timetable/entries/[id] — remove a slot atomically.
 *
 * NOTE: `withAuthorization` drops dynamic route params, so the id is derived
 * from the request pathname.
 */

function entryIdFromPath(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 1] ?? "");
}

const VALID_STATUSES = new Set(["DRAFT", "DRY_RUN_VERIFIED", "PUBLISHED", "ARCHIVED"]);

async function handlePatch(
  req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  if (!canManageTimetable(auth.role)) {
    return NextResponse.json(
      { success: false, error: { code: "FORBIDDEN", message: "Insufficient role to update a slot" } },
      { status: 403 }
    );
  }
  const id = entryIdFromPath(req);
  if (!id) {
    return NextResponse.json(
      { success: false, error: { message: "Entry id is required" } },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const updates: string[] = [];
  const values: unknown[] = [];
  const changedFields: string[] = [];

  const push = (col: string, field: string, val: unknown) => {
    values.push(val);
    updates.push(`${col} = $${values.length}`);
    changedFields.push(field);
  };

  if (body.status !== undefined) {
    if (!VALID_STATUSES.has(String(body.status))) {
      return NextResponse.json(
        { success: false, error: { message: "Invalid status" } },
        { status: 400 }
      );
    }
    push("status", "status", body.status);
  }
  if (body.dayOfWeek !== undefined) push("day_of_week", "dayOfWeek", body.dayOfWeek);
  if (body.startPeriod !== undefined) push("start_period", "startPeriod", Number(body.startPeriod));
  if (body.spanPeriods !== undefined) push("span_periods", "spanPeriods", Number(body.spanPeriods));
  if (body.roomCode !== undefined) push("room_code", "roomCode", body.roomCode);
  if (body.allocationId !== undefined) push("allocation_id", "allocationId", body.allocationId);
  if (body.sectionId !== undefined) push("section_id", "sectionId", body.sectionId);

  if (updates.length === 0) {
    return NextResponse.json(
      { success: false, error: { message: "No fields to update" } },
      { status: 400 }
    );
  }

  try {
    const current = await query(
      `SELECT * FROM institution.timetable_entries WHERE id = $1 AND tenant_id = $2`,
      [id, TIMETABLE_TENANT_ID]
    );
    const existing = current?.rows?.[0] as Record<string, unknown> | undefined;
    if (!existing) {
      return NextResponse.json(
        { success: false, error: { message: "Entry not found" } },
        { status: 404 }
      );
    }

    // Clash blocker only when scheduling fields change.
    const schedulingChanged = ["dayOfWeek", "startPeriod", "spanPeriods", "roomCode", "allocationId", "sectionId"]
      .some((f) => changedFields.includes(f));
    if (schedulingChanged) {
      const blocking = await checkEntryConflicts(
        TIMETABLE_TENANT_ID,
        {
          templateId: String(existing.template_id),
          sectionId: String(body.sectionId ?? existing.section_id),
          dayOfWeek: String(body.dayOfWeek ?? existing.day_of_week),
          startPeriod: Number(body.startPeriod ?? existing.start_period),
          spanPeriods: Number(body.spanPeriods ?? existing.span_periods),
          allocationId: String(body.allocationId ?? existing.allocation_id),
          roomCode: String(body.roomCode ?? existing.room_code),
          status: String(body.status ?? existing.status),
        },
        id
      );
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
          { status: 409 }
        );
      }
    }

    const idParam = values.length + 1;
    const tenantParam = values.length + 2;
    const actorParam = values.length + 3;
    values.push(id, TIMETABLE_TENANT_ID, /^[0-9a-f-]{36}$/i.test(auth.userId) ? auth.userId : null);

    const updated = await withOutboxTransaction(
      async (tx) => {
        const res = await tx.query(
          `UPDATE institution.timetable_entries
              SET ${updates.join(", ")}, updated_at = NOW(), updated_by = $${actorParam}::uuid
            WHERE id = $${idParam} AND tenant_id = $${tenantParam}
            RETURNING *`,
          values
        );
        const row = res?.rows?.[0] ?? null;
        if (!row) throw new Error("Entry not found");
        return row;
      },
      {
        tenantId: TIMETABLE_TENANT_ID,
        eventType: "timetable_entry_updated",
        payload: {
          entry_id: id,
          changed_fields: changedFields,
          actor_id: auth.userId,
          actor_role: auth.role,
        },
      },
      undefined,
      {
        tenantId: TIMETABLE_TENANT_ID,
        actorId: auth.userId,
        actorRole: auth.role,
        actionKey: "timetable_entry_updated",
        payloadSnapshot: { entry_id: id, changed_fields: changedFields },
      }
    );
    await invalidateCatalogCache(TIMETABLE_TENANT_ID).catch(() => undefined);
    return NextResponse.json({ success: true, data: updated });
  } catch {
    return NextResponse.json(
      { success: false, error: { message: "Failed to update entry" } },
      { status: 500 }
    );
  }
}

async function handleDelete(
  req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  if (!canManageTimetable(auth.role)) {
    return NextResponse.json(
      { success: false, error: { code: "FORBIDDEN", message: "Insufficient role to delete a slot" } },
      { status: 403 }
    );
  }
  const id = entryIdFromPath(req);
  if (!id) {
    return NextResponse.json(
      { success: false, error: { message: "Entry id is required" } },
      { status: 400 }
    );
  }

  try {
    const deleted = await withOutboxTransaction(
      async (tx) => {
        const res = await tx.query(
          `DELETE FROM institution.timetable_entries
            WHERE id = $1 AND tenant_id = $2
            RETURNING *`,
          [id, TIMETABLE_TENANT_ID]
        );
        return res?.rows?.[0] ?? null;
      },
      {
        tenantId: TIMETABLE_TENANT_ID,
        eventType: "timetable_entry_deleted",
        payload: { entry_id: id, actor_id: auth.userId, actor_role: auth.role },
      },
      undefined,
      {
        tenantId: TIMETABLE_TENANT_ID,
        actorId: auth.userId,
        actorRole: auth.role,
        actionKey: "timetable_entry_deleted",
        payloadSnapshot: { entry_id: id },
      }
    );
    await invalidateCatalogCache(TIMETABLE_TENANT_ID).catch(() => undefined);
    return NextResponse.json({ success: true, data: deleted });
  } catch {
    return NextResponse.json(
      { success: false, error: { message: "Failed to delete entry" } },
      { status: 500 }
    );
  }
}

export const PATCH = withMutationGuard(handlePatch, {
  requiredRole: TIMETABLE_MANAGE_ROLES,
});
export const DELETE = withMutationGuard(handleDelete, {
  requiredRole: TIMETABLE_MANAGE_ROLES,
});
