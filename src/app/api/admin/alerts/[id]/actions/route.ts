// src/app/api/admin/alerts/[id]/actions/route.ts
// Alert lifecycle transitions for the admin alerts module.
//
// POST { action, userId?, note? }
//   action = acknowledge | assign | escalate | dismiss | close
//   - acknowledge: open            -> acknowledged
//   - assign:      open|acknowledged-> assigned  (userId required)
//   - escalate:   any open-ish state, escalation_level += 1, -> investigating
//   - dismiss:    open|acknowledged-> dismissed  (note required; policy gate)
//   - close:      resolved          -> closed
//
// Transitions are enforced server-side; an action that is not valid for the
// current state returns 409, not a silent no-op, so the UI never claims a
// state change that did not happen. Idempotent repeat of the target state
// returns 200 with `changed: false`.

import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import { addAudit } from "@/lib/db";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { RATE_LIMITS } from "@/config/app-constants";
import type { AuthContext } from "@/lib/authContext";
import { nextAlertTransition } from "@/server/services/alerts/lifecycle";

function alertIdFrom(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  // /api/admin/alerts/{id}/actions -> the id segment
  const idx = segments.indexOf("actions");
  return idx > 0 ? segments[idx - 1] : "";
}

type ActionBody = {
  action?: string;
  userId?: string;
  note?: string;
};

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> {
  const { auth } = ctx;
  const id = alertIdFrom(req);
  if (!id) {
    return NextResponse.json(
      { success: false, error: { code: "BAD_REQUEST", message: "Alert ID is required" } },
      { status: 400 },
    );
  }

  let body: ActionBody;
  try {
    body = (await req.json()) as ActionBody;
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "BAD_REQUEST", message: "Invalid JSON body" } },
      { status: 400 },
    );
  }

  const db = getSupabaseServiceClient();

  const { data: existing, error: findErr } = await db
    .from("alerts")
    .select("id, status, resolved, escalation_level, severity, assigned_to")
    .eq("id", id)
    .maybeSingle();
  if (findErr) throw new Error(findErr.message);
  if (!existing) {
    return NextResponse.json(
      { success: false, error: { code: "NOT_FOUND", message: "Alert not found" } },
      { status: 404 },
    );
  }

  // The transition table is the single source of truth (see
  // src/server/services/alerts/lifecycle.ts). The actor id rides along so
  // acknowledge/dismiss can stamp acknowledged_by / dismissed_by.
  const transition = nextAlertTransition({
    status:
      typeof existing.status === "string" && existing.status
        ? (existing.status as never)
        : undefined,
    resolved: Boolean(existing.resolved),
    escalationLevel: Number(existing.escalation_level ?? 0),
    assignedTo: existing.assigned_to != null ? String(existing.assigned_to) : null,
    action: body.action ?? "",
    targetUserId: body.userId,
    note: body.note,
    userId: auth.userId,
  });

  if (!transition.ok) {
    const status = transition.code === "INVALID_STATE" ? 409 : 400;
    return NextResponse.json(
      { success: false, error: { code: transition.code, message: transition.message } },
      { status },
    );
  }

  // Idempotent repeat: already in the target state — report success, persist
  // nothing, write no audit entry (an unchanged state is not a new event).
  if (!transition.changed) {
    return NextResponse.json({
      success: true,
      data: { id, status: transition.status, changed: false },
    });
  }

  const patch = { ...transition.patch };
  if (patch.acknowledged_by === null) delete patch.acknowledged_by;
  if (patch.dismissed_by === null) delete patch.dismissed_by;

  const { error: updErr } = await db.from("alerts").update(patch).eq("id", id);
  if (updErr) throw new Error(updErr.message);

  await addAudit({
    action: transition.auditAction,
    userId: auth.userId,
    role: "admin",
    details: {
      alertId: id,
      actor: auth.userId,
      assignee: body.action === "assign" ? body.userId : undefined,
      note: typeof body.note === "string" ? body.note.trim() : undefined,
      escalationLevel:
        body.action === "escalate"
          ? Number(existing.escalation_level ?? 0) + 1
          : undefined,
      severity: existing.severity,
    },
  });

  return NextResponse.json({
    success: true,
    data: { id, status: transition.status, changed: true },
  });
}

export const POST = withAdminMutation(handlePost, { rateLimit: RATE_LIMITS.mutation });
