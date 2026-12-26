import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/admin/exceptions/[id]
 *
 * Single movement-log exception (correction / manual / flagged / denied scan)
 * plus its review state. The exception record lives in `movement_logs`; the
 * review lifecycle (reviewed/assigned/investigating/resolved/closed) is a
 * separate `location_exceptions` row keyed by `source_event_id`, so the original
 * movement record is never mutated. `scan_type` is derived server-side from
 * the `is_manual` boolean so consumers can rely on 'manual' | 'device'.
 */
async function handleGet(
  req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  void auth;
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const id = segments[segments.indexOf("exceptions") + 1];
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json(
      { success: false, error: { code: "VALIDATION", message: "Invalid exception id" } },
      { status: 400 }
    );
  }

  try {
    const { rows } = await query(
      `SELECT ml.id,
              u.unique_id AS roll,
              u.name,
              u.role      AS person_type,
              ml.direction,
              ml.reason,
              ml.location_id,
              ml.location_name,
              ml.timestamp,
              (CASE WHEN ml.is_manual THEN 'manual' ELSE 'device' END) AS scan_type,
              ml.is_manual,
              ml.is_correction,
              ml.operator_name,
              ml.correction_reason,
              ml.timestamp AS created_at,
              ge.status        AS review_status,
              ge.assigned_to   AS review_assigned_to,
              ge.resolved_by   AS review_resolved_by,
              ge.resolved_at   AS review_resolved_at,
              ge.root_cause    AS review_root_cause
        FROM public.movement_logs ml
        LEFT JOIN public.users u ON u.id = ml.user_id
        LEFT JOIN LATERAL (
              SELECT ge.status, ge.assigned_to, ge.resolved_by, ge.resolved_at, ge.root_cause
                FROM public.location_exceptions ge
               WHERE ge.source_event_id = ml.id
               ORDER BY ge.created_at DESC
               LIMIT 1
            ) ge ON TRUE
        WHERE ml.id = $1`,
      [id]
    );

    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Exception not found" } },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: rows[0] });
  } catch (error) {
    console.error("Admin exception detail fetch error:", error);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL", message: "Failed to load exception" } },
      { status: 500 }
    );
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/admin/exceptions/[id]",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});

/**
 * POST /api/admin/exceptions/[id]
 *
 * Exception review lifecycle, tracked on a `location_exceptions` row keyed by
 * `source_event_id = movement_logs.id` so the original movement record is
 * never mutated. Body:
 *   { action: "review" | "assign" | "escalate" | "resolve",
 *     assigneeId?: string, note?: string, rootCause?: string }
 *
 * State machine (open -> reviewed -> assigned -> investigating -> resolved):
 *   review   : open -> reviewed
 *   assign   : open|reviewed -> assigned (requires assigneeId)
 *   escalate : open|reviewed|assigned -> investigating
 *   resolve  : any open-ish -> resolved (records rootCause + resolvedBy/At)
 * Invalid transitions return 409; unknown actions 400.
 */
type ExceptionAction = "review" | "assign" | "escalate" | "resolve";

const OPENISH = new Set(["open", "reviewed", "assigned", "investigating"]);

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const id = segments[segments.indexOf("exceptions") + 1];
  if (!/^[0-9a-f-]{36}$/i.test(id ?? "")) {
    return NextResponse.json(
      { success: false, error: { code: "VALIDATION", message: "Invalid exception id" } },
      { status: 400 }
    );
  }

  let body: { action?: string; assigneeId?: string; note?: string; rootCause?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "BAD_REQUEST", message: "Invalid JSON body" } },
      { status: 400 }
    );
  }

  const action = body.action as ExceptionAction | undefined;
  if (!action || !["review", "assign", "escalate", "resolve"].includes(action)) {
    return NextResponse.json(
      {
        success: false,
        error: { code: "UNKNOWN_ACTION", message: "action must be review, assign, escalate, or resolve" },
      },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();

  try {
    // Confirm the movement record exists (404 otherwise) and carry its gate.
    const { rows: mlRows } = await query<{ location_id: string | null }>(
      `SELECT location_id FROM public.movement_logs WHERE id = $1`,
      [id]
    );
    if (mlRows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Exception not found" } },
        { status: 404 }
      );
    }
    const gateId = mlRows[0].location_id;

    // Find the latest review record for this movement event.
    const { rows: exRows } = await query<{ id: string; status: string }>(
      `SELECT id, status FROM public.location_exceptions
        WHERE source_event_id = $1
        ORDER BY created_at DESC
        LIMIT 1`,
      [id]
    );
    const existing = exRows[0];
    const current = existing?.status ?? "open";

    // Transition guard.
    let nextStatus: string;
    if (action === "review") {
      if (current !== "open") {
        return NextResponse.json(
          { success: false, error: { code: "INVALID_STATE", message: `Cannot review an exception in '${current}' state` } },
          { status: 409 }
        );
      }
      nextStatus = "reviewed";
    } else if (action === "assign") {
      if (!body.assigneeId) {
        return NextResponse.json(
          { success: false, error: { code: "BAD_REQUEST", message: "assigneeId is required to assign" } },
          { status: 400 }
        );
      }
      if (!OPENISH.has(current)) {
        return NextResponse.json(
          { success: false, error: { code: "INVALID_STATE", message: `Cannot assign an exception in '${current}' state` } },
          { status: 409 }
        );
      }
      nextStatus = "assigned";
    } else if (action === "escalate") {
      if (!OPENISH.has(current)) {
        return NextResponse.json(
          { success: false, error: { code: "INVALID_STATE", message: `Cannot escalate an exception in '${current}' state` } },
          { status: 409 }
        );
      }
      nextStatus = "investigating";
    } else {
      // resolve
      if (!OPENISH.has(current)) {
        return NextResponse.json(
          { success: false, error: { code: "INVALID_STATE", message: `Cannot resolve an exception in '${current}' state` } },
          { status: 409 }
        );
      }
      nextStatus = "resolved";
    }

    if (existing) {
      await query(
        `UPDATE public.location_exceptions
           SET status = $2,
               assigned_to = COALESCE($3, assigned_to),
               resolved_by = CASE WHEN $2 = 'resolved' THEN $4 ELSE resolved_by END,
               resolved_at = CASE WHEN $2 = 'resolved' THEN $5 ELSE resolved_at END,
               root_cause  = COALESCE($6, root_cause),
               notes       = COALESCE($7, notes)
         WHERE id = $1`,
        [existing.id, nextStatus, body.assigneeId ?? null, auth.userId, now, body.rootCause ?? null, body.note ?? null]
      );
    } else {
      // First review record — it must point at the movement event's gate.
      if (!gateId) {
        return NextResponse.json(
          { success: false, error: { code: "INVALID_STATE", message: "This movement event has no associated gate; cannot open a review record" } },
          { status: 409 }
        );
      }
      await query(
        `INSERT INTO public.location_exceptions (
             id, event_type, location_id, status, source_event_id,
             assigned_to, resolved_by, resolved_at, root_cause, notes, payload
           ) VALUES (
             gen_random_uuid(), 'movement_review', $1, $2, $3,
             $4, CASE WHEN $2 = 'resolved' THEN $5 ELSE NULL END,
             CASE WHEN $2 = 'resolved' THEN $6 ELSE NULL END,
             $7, $8,
             jsonb_build_object('action', $9, 'actor', $10, 'note', $8)
           )`,
        [gateId, nextStatus, id, body.assigneeId ?? null, auth.userId, now, body.rootCause ?? null, body.note ?? null, action, auth.userId]
      );
    }

    await addAudit({
      action:
        action === "review"
          ? "EXCEPTION_REVIEWED"
          : action === "assign"
            ? "EXCEPTION_ASSIGNED"
            : action === "escalate"
              ? "EXCEPTION_ESCALATED"
              : "EXCEPTION_RESOLVED",
      userId: auth.userId,
      role: "admin",
      details: {
        exceptionId: id,
        action,
        to: nextStatus,
        assignee: body.assigneeId ?? undefined,
        rootCause: body.rootCause ?? undefined,
        note: body.note ?? undefined,
      },
    });

    return NextResponse.json({
      success: true,
      data: { id, status: nextStatus, changed: true },
    });
  } catch (error) {
    console.error("Exception lifecycle action error:", error);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL", message: "Failed to update exception state" } },
      { status: 500 }
    );
  }
}

export const POST = withApiChain(handlePost, {
  route: "/api/admin/exceptions/[id]",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
