import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withOutboxTransaction } from "@/lib/cej/outbox";
import { query } from "@/lib/postgres";

/**
 * PATCH /api/admin/windows/[id]
 *
 * Toggles allocation window status DRAFT | OPEN | CLOSED. Atomic: window
 * update + processed_events + domain_outbox + audit_trail +
 * deadline_watch (when opening) in one transaction.
 *
 * Quorum rule: CLOSED->OPEN by a non-principal/sysadmin actor does NOT
 * mutate; instead a full-context ticket is forwarded to principal via
 * routed_governance_tickets.
 */

function isUuid(v: unknown): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    String(v)
  );
}

/** Extract the [id] dynamic segment from the request URL (repo convention). */
function getWindowId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  // URL pattern: /api/admin/windows/:id
  return segments[segments.length - 1];
}

interface WindowRow {
  window_id: string;
  curriculum_section_id: string;
  cohort_label: string;
  status: string;
  opens_at: string;
  closes_at: string | null;
  seat_rule: string;
  source_type: string;
}

async function handlePatch(req: NextRequest, context: { auth: any }) {
  try {
    const actor = context.auth;
    const windowId = getWindowId(req);
    if (!isUuid(windowId)) {
      return NextResponse.json(
        { success: false, error: { code: "BAD_REQUEST", message: "Invalid window id" } },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const status: string = String(body.status ?? "").toUpperCase();
    const allowed = ["OPEN", "CLOSED"];
    if (!allowed.includes(status)) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "INVALID_STATUS", message: `status must be one of ${allowed.join(", ")}` },
        },
        { status: 422 }
      );
    }

    const currentRes = await query<WindowRow>(
      `SELECT * FROM public.allocation_windows WHERE window_id = $1::uuid LIMIT 1`,
      [windowId]
    );
    if (currentRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Window not found" } },
        { status: 404 }
      );
    }
    const current = currentRes.rows[0];

    if (current.status === status) {
      return NextResponse.json({
        success: true,
        data: { windowId, status, note: "no-op: already in that state" },
      });
    }

    // Quorum gate: opening a CLOSED window requires principal/sysadmin
    const isOpeningFromClosed = current.status === "CLOSED" && status === "OPEN";
    if (isOpeningFromClosed && !["principal", "sysadmin"].includes(actor.role)) {
      const result = await withOutboxTransaction(
        async (client) => {
          const res = await client.query(
            `INSERT INTO public.routed_governance_tickets
               (action_key, action_label, required_owner, reason, routed_by, status)
             VALUES ('CEJ_WINDOW_OPEN', 'Open allocation window', 'principal',
                     $1::text, $2::uuid, 'ROUTED')
             RETURNING id`,
            [
              `Requested by ${actor.role} (${actor.userId}). Window ${windowId} is CLOSED; opening requires principal approval.`,
              actor.userId,
            ]
          );
          return { ticketId: res.rows[0]?.id as string };
        },
        [
          {
            idempotencyKey: `cej.window.forward.${windowId}.${current.status}.${status}`,
            source: "cej_windows",
            eventType: "CEJ_WINDOW_OPEN_FORWARDED",
            entityRef: windowId,
            payload: {
              windowId,
              fromStatus: current.status,
              toStatus: status,
              requestedBy: actor.userId,
              actorRole: actor.role,
              forwardReason: "CLOSED->OPEN requires principal/sysadmin quorum",
            },
            actorId: actor.userId,
            actorRole: actor.role,
          },
        ],
        { currentUserId: actor.userId }
      );

      return NextResponse.json({
        success: true,
        forwarded: true,
        ticketId: result.data.ticketId,
        data: {
          windowId,
          status: current.status,
          note: "Forwarded to principal (CLOSED->OPEN requires quorum)",
        },
      });
    }

    const result = await withOutboxTransaction(
      async (client) => {
        const updated = await client.query(
          `UPDATE public.allocation_windows
           SET status = $1::text, updated_at = now()
           WHERE window_id = $2::uuid
           RETURNING *`,
          [status, windowId]
        );
        if (updated.rows.length === 0) {
          throw new Error("Window not found or not updatable");
        }
        return { updated: updated.rows[0] as WindowRow };
      },
      [
        {
          idempotencyKey: `cej.window.status.${windowId}.${status}`,
          source: "cej_windows",
          eventType: "CEJ_ALLOCATION_WINDOW_STATUS_CHANGED",
          entityRef: windowId,
          payload: {
            windowId,
            fromStatus: current.status,
            toStatus: status,
            cohortLabel: current.cohort_label,
            seatRule: current.seat_rule,
          },
          actorId: actor.userId,
          actorRole: actor.role,
          deadline:
            status === "OPEN" && current.closes_at
              ? {
                  watchType: "SEMESTER_TRANSITION",
                  entityType: "allocation_window",
                  entityId: windowId,
                  dueAt: current.closes_at,
                }
              : undefined,
        },
      ],
      { currentUserId: actor.userId }
    );

    const { updated } = result.data;

    return NextResponse.json({
      success: true,
      data: {
        windowId: updated.window_id,
        status: updated.status,
        cohortLabel: updated.cohort_label,
        seatRule: updated.seat_rule,
        opensAt: updated.opens_at,
        closesAt: updated.closes_at,
        outbox: result.outbox,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}

export const PATCH = withMutationGuard(handlePatch, {
  requiredRole: ["sysadmin", "admin", "hod", "principal"],
});
