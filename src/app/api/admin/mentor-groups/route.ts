import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withOutboxTransaction, forwardContextBundle } from "@/lib/cej/outbox";
import { query } from "@/lib/postgres";
import type { PoolClient } from "pg";

/**
 * GET/POST /api/admin/mentor-groups
 * POST /api/admin/mentor-groups/auto-assign
 * PATCH /api/admin/mentor-groups/[id]
 *
 * Configurable mentor-group management: target size 4–5 (or custom),
 * cross-class toggle, faculty/non-faculty mentor type, safe membership
 * transfers. Unauthorized mutations forward a full-context bundle to
 * the required owner instead of failing silently.
 */

function getGroupId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  // /api/admin/mentor-groups/:id
  return segments[segments.length - 1];
}

// ---------------------------------------------------------------- GET / POST
async function handleGet(req: NextRequest) {
  try {
    const res = await query(
      `SELECT g.id, g.label, g.mentor_id, g.mentor_type, g.target_size,
              g.allow_cross_class, g.base_section_id, g.status, g.version,
              f.display_name AS mentor_name,
              COALESCE(
                (SELECT count(*) FROM public.mentor_group_members m
                 WHERE m.group_id = g.id AND m.removed_at IS NULL), 0
              ) AS member_count
       FROM public.mentor_groups g
       LEFT JOIN public.faculty_profiles f ON f.id = g.mentor_id
       WHERE g.status IN ('DRAFT','ACTIVE','LOCKED')
       ORDER BY g.label`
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

    const label: string = String(body.label ?? "").trim();
    const mentorId: string = String(body.mentorId ?? "").trim();
    const mentorType: string = String(body.mentorType ?? "FACULTY").toUpperCase();
    const targetSize: number = Number(body.targetSize ?? 5);
    const allowCrossClass: boolean = Boolean(body.allowCrossClass ?? true);
    const baseSectionId: string | null = body.baseSectionId ? String(body.baseSectionId) : null;
    const status: string = String(body.status ?? "DRAFT").toUpperCase();

    const errors: string[] = [];
    if (!label) errors.push("label is required");
    if (!mentorId) errors.push("mentorId is required");
    if (![4, 5].includes(targetSize) && targetSize < 2 || targetSize > 30) {
      errors.push(`targetSize ${targetSize} out of supported range (2–30; 4–5 typical)`);
    }
    if (!["FACULTY", "NON_FACULTY_STAFF"].includes(mentorType)) {
      errors.push("mentorType must be FACULTY or NON_FACULTY_STAFF");
    }
    if (!["DRAFT", "ACTIVE"].includes(status)) {
      errors.push("status must be DRAFT or ACTIVE on create");
    }
    if (errors.length > 0) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION", message: errors.join("; ") } },
        { status: 422 }
      );
    }

    // Verify mentor exists
    const mentorRes = await query(
      `SELECT id, display_name FROM public.faculty_profiles
       WHERE id = $1::uuid AND is_active = TRUE LIMIT 1`,
      [mentorId]
    );
    if (mentorRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "MENTOR_NOT_FOUND", message: "Mentor profile not found or inactive" } },
        { status: 404 }
      );
    }

    const idempKey = `cej.mentor.create.${label}.${mentorId}`;

    const result = await withOutboxTransaction(
      async (client: PoolClient) => {
        const ins = await client.query(
          `INSERT INTO public.mentor_groups
             (label, mentor_id, mentor_type, target_size, allow_cross_class,
              base_section_id, status, created_by)
           VALUES ($1::text, $2::uuid, $3, $4, $5, $6::uuid, $7, $8::uuid)
           ON CONFLICT (tenant_id, label) DO UPDATE
             SET mentor_id = EXCLUDED.mentor_id,
                 mentor_type = EXCLUDED.mentor_type,
                 target_size = EXCLUDED.target_size,
                 allow_cross_class = EXCLUDED.allow_cross_class,
                 base_section_id = EXCLUDED.base_section_id,
                 status = EXCLUDED.status,
                 version = mentor_groups.version + 1,
                 updated_at = now()
           RETURNING id`,
          [
            label, mentorId, mentorType, targetSize, allowCrossClass,
            baseSectionId, status, actor.userId
          ]
        );
        return { id: ins.rows[0]?.id };
      },
      [
        {
          idempotencyKey: idempKey,
          source: "cej_mentor_groups",
          eventType: "CEJ_MENTOR_GROUP_CREATED",
          entityRef: label,
          payload: { label, mentorId, mentorType, targetSize, allowCrossClass, status },
          actorId: actor.userId,
          actorRole: actor.role,
        },
      ],
      { currentUserId: actor.userId }
    );

    const createdId = result.data.id;
    if (!createdId) {
      return NextResponse.json(
        { success: false, error: { code: "CREATE_FAILED", message: "Group could not be created" } },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { id: createdId, label, mentorId, mentorType, targetSize, allowCrossClass, status },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------- PATCH
async function handlePatch(req: NextRequest, context: { auth: any }) {
  try {
    const actor = context.auth;
    const groupId = getGroupId(req);
    const body = await req.json().catch(() => ({}));

    const currentRes = await query(
      `SELECT * FROM public.mentor_groups WHERE id = $1::uuid LIMIT 1`,
      [groupId]
    );
    if (currentRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Mentor group not found" } },
        { status: 404 }
      );
    }
    const current: any = currentRes.rows[0];

    // LOCKED groups: only principal/sysadmin may touch
    if (current.status === "LOCKED" && !["principal", "sysadmin"].includes(actor.role)) {
      await withOutboxTransaction(
        async (client: PoolClient) => {
          await forwardContextBundle(client, {
            entity_id: groupId,
            role_key: "hod",
            scope_filter: { mentor_group: groupId, status: current.status },
            policy_version: String(current.version),
            dry_run_diff: body,
            outbox_ref: undefined,
            audit_trail_ref: undefined,
            requested_by: actor.userId,
            action_key: "CEJ_MENTOR_GROUP_PATCH_FORWARDED",
          });
          return {};
        },
        [
          {
            idempotencyKey: `cej.mentor.forward.${groupId}`,
            source: "cej_mentor_groups",
            eventType: "CEJ_MENTOR_GROUP_PATCH_FORWARDED",
            entityRef: groupId,
            payload: { groupId, requestedBy: actor.userId, role: actor.role, body },
            actorId: actor.userId,
            actorRole: actor.role,
          },
        ],
        { currentUserId: actor.userId }
      );
      return NextResponse.json({
        success: false,
        forwarded: true,
        error: { code: "FORWARDED", message: "Locked group patch forwarded to authorized role" },
      });
    }

    const next = {
      label: typeof body.label === "string" ? body.label : current.label,
      mentorType: body.mentorType ? String(body.mentorType).toUpperCase() : current.mentor_type,
      targetSize: body.targetSize != null ? Number(body.targetSize) : current.target_size,
      allowCrossClass: body.allowCrossClass != null ? Boolean(body.allowCrossClass) : current.allow_cross_class,
      status: body.status ? String(body.status).toUpperCase() : current.status,
    };

    const result = await withOutboxTransaction(
      async (client: PoolClient) => {
        // Non-destructive status history append
        const historyUpdate = Array.isArray(current.status_history) ? current.status_history : [];
        const newHistory =
          current.status !== next.status
            ? [...historyUpdate, {
                from: current.status,
                to: next.status,
                at: new Date().toISOString(),
                by: actor.userId,
              }]
            : historyUpdate;

        const upd = await client.query(
          `UPDATE public.mentor_groups
           SET label = $2, mentor_type = $3, target_size = $4,
               allow_cross_class = $5, status = $6,
               status_history = $7, version = version + 1, updated_at = now()
           WHERE id = $1::uuid
           RETURNING id, label, mentor_type, target_size, allow_cross_class, status, version`,
          [
            groupId, next.label, next.mentorType, next.targetSize,
            next.allowCrossClass, next.status,
            JSON.stringify(newHistory)
          ]
        );
        return { row: upd.rows[0] };
      },
      [
        {
          idempotencyKey: `cej.mentor.patch.${groupId}.${Date.now()}`,
          source: "cej_mentor_groups",
          eventType: "CEJ_MENTOR_GROUP_UPDATED",
          entityRef: groupId,
          payload: { groupId, changes: next, fromStatus: current.status },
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
  requiredRole: ["sysadmin", "admin", "hod", "faculty", "principal"],
});
export const PATCH = withMutationGuard(handlePatch, {
  requiredRole: ["sysadmin", "admin", "hod", "faculty", "principal"],
});
