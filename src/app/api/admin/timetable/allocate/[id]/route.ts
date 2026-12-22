import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { invalidateCatalogCache } from "@/lib/kernel/catalog-cache";
import {
  TIMETABLE_MANAGE_ROLES,
  TIMETABLE_TENANT_ID,
  canManageTimetable,
} from "@/lib/timetable-roles";

/**
 * PATCH /api/admin/timetable/allocate/[id] — edit a single subject allocation:
 * faculty_ids (lead + co-instructors), workload (target_periods), room, category.
 * Manage roles only.
 *
 * Commits atomically through withOutboxTransaction: allocation update +
 * domain_outbox event + audit_trail row in one ACID transaction.
 *
 * Body: { facultyIds?: string[], targetPeriods?: number, defaultRoomCode?: string,
 *         category?: string, workloadLabel?: string }
 */

class AllocationNotFoundError extends Error {}

function allocationIdFromPath(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 1] ?? "");
}

async function handlePatch(
  req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  if (!canManageTimetable(auth.role)) {
    return NextResponse.json(
      { success: false, error: { code: "FORBIDDEN", message: "Insufficient role to edit an allocation" } },
      { status: 403 }
    );
  }
  const id = allocationIdFromPath(req);
  if (!id) {
    return NextResponse.json(
      { success: false, error: { message: "Allocation id is required" } },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const { facultyIds, targetPeriods, defaultRoomCode, category, workloadLabel } = body;

  const updates: string[] = [];
  const values: unknown[] = [];
  const changedFields: string[] = [];
  let param = 1;

  if (facultyIds !== undefined) {
    if (!Array.isArray(facultyIds)) {
      return NextResponse.json(
        { success: false, error: { message: "facultyIds must be an array" } },
        { status: 400 }
      );
    }
    updates.push(`faculty_ids = $${param++}::uuid[]`);
    values.push(facultyIds);
    changedFields.push("faculty_ids");
  }
  if (targetPeriods !== undefined) {
    updates.push(`target_periods = $${param++}`);
    values.push(targetPeriods);
    changedFields.push("target_periods");
  }
  if (defaultRoomCode !== undefined) {
    updates.push(`default_room_code = $${param++}`);
    values.push(defaultRoomCode);
    changedFields.push("default_room_code");
  }
  if (category !== undefined) {
    updates.push(`category = $${param++}`);
    values.push(category);
    changedFields.push("category");
  }
  if (workloadLabel !== undefined) {
    updates.push(`workload_label = $${param++}`);
    values.push(workloadLabel);
    changedFields.push("workload_label");
  }

  if (updates.length === 0) {
    return NextResponse.json(
      { success: false, error: { message: "No updatable fields provided" } },
      { status: 400 }
    );
  }

  values.push(id);
  const idParam = param;
  values.push(TIMETABLE_TENANT_ID);
  const tenantParam = param + 1;

  try {
    const updated = await withOutboxTransaction(
      async (tx) => {
        const res = await tx.query(
          `UPDATE institution.subject_allocations
           SET ${updates.join(", ")}, updated_at = NOW()
           WHERE id = $${idParam} AND tenant_id = $${tenantParam}
           RETURNING *`,
          values
        );
        const row = res?.rows?.[0];
        if (!row) throw new AllocationNotFoundError("Allocation not found");
        return row;
      },
      {
        tenantId: TIMETABLE_TENANT_ID,
        eventType: "timetable_allocation_updated",
        payload: {
          allocation_id: id,
          actor_id: auth.userId,
          actor_role: auth.role,
          changed_fields: changedFields,
          target_periods: targetPeriods ?? null,
          faculty_ids: facultyIds ?? null,
        },
      },
      undefined,
      {
        tenantId: TIMETABLE_TENANT_ID,
        actorId: auth.userId,
        actorRole: auth.role,
        actionKey: "timetable_allocation_updated",
        payloadSnapshot: {
          allocation_id: id,
          changed_fields: changedFields,
          target_periods: targetPeriods ?? null,
          faculty_ids: facultyIds ?? null,
          default_room_code: defaultRoomCode ?? null,
        },
      }
    );
    await invalidateCatalogCache(TIMETABLE_TENANT_ID).catch(() => undefined);
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof AllocationNotFoundError) {
      return NextResponse.json(
        { success: false, error: { message: "Allocation not found" } },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { success: false, error: { message: "Failed to update allocation" } },
      { status: 500 }
    );
  }
}

export const PATCH = withMutationGuard(handlePatch, {
  requiredRole: TIMETABLE_MANAGE_ROLES,
});
