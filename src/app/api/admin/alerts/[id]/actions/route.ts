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

const OPENISH = new Set(["open", "acknowledged", "assigned", "investigating"]);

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

  const action = body.action;
  const note = typeof body.note === "string" ? body.note.trim() : undefined;
  const nowIso = new Date().toISOString();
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

  const current: string =
    typeof existing.status === "string" && existing.status
      ? existing.status
      : existing.resolved
        ? "resolved"
        : "open";

  // Resolve the target state + mutation for this action.
  let patch: Record<string, unknown> | null = null;
  let auditAction = "";
  switch (action) {
    case "acknowledge": {
      if (current === "acknowledged") {
        return NextResponse.json({ success: true, data: { id, status: current, changed: false } });
      }
      if (!OPENISH.has(current)) {
        return NextResponse.json(
          { success: false, error: { code: "INVALID_STATE", message: `Cannot acknowledge an alert in '${current}' state` } },
          { status: 409 },
        );
      }
      patch = { status: "acknowledged", acknowledged_by: auth.userId, acknowledged_at: nowIso };
      auditAction = "ALERT_ACKNOWLEDGED";
      break;
    }
    case "assign": {
      const target = body.userId;
      if (!target) {
        return NextResponse.json(
          { success: false, error: { code: "BAD_REQUEST", message: "userId is required to assign an alert" } },
          { status: 400 },
        );
      }
      if (!OPENISH.has(current)) {
        return NextResponse.json(
          { success: false, error: { code: "INVALID_STATE", message: `Cannot assign an alert in '${current}' state` } },
          { status: 409 },
        );
      }
      if (current === "assigned" && String(existing.assigned_to ?? "") === target) {
        return NextResponse.json({ success: true, data: { id, status: current, changed: false } });
      }
      patch = { status: "assigned", assigned_to: target, assigned_at: nowIso };
      auditAction = "ALERT_ASSIGNED";
      break;
    }
    case "escalate": {
      if (existing.resolved || current === "closed" || current === "dismissed") {
        return NextResponse.json(
          { success: false, error: { code: "INVALID_STATE", message: "A resolved or closed alert cannot be escalated" } },
          { status: 409 },
        );
      }
      const level = Number(existing.escalation_level ?? 0) + 1;
      patch = { status: "investigating", escalation_level: level };
      auditAction = "ALERT_ESCALATED";
      break;
    }
    case "dismiss": {
      if (!note) {
        // Policy: dismissal is only allowed with a recorded reason, so a
        // dismissed alert is auditable.
        return NextResponse.json(
          { success: false, error: { code: "BAD_REQUEST", message: "A reason is required to dismiss an alert" } },
          { status: 400 },
        );
      }
      if (current === "dismissed") {
        return NextResponse.json({ success: true, data: { id, status: current, changed: false } });
      }
      if (!OPENISH.has(current)) {
        return NextResponse.json(
          { success: false, error: { code: "INVALID_STATE", message: `Cannot dismiss an alert in '${current}' state` } },
          { status: 409 },
        );
      }
      patch = {
        status: "dismissed",
        dismissed_by: auth.userId,
        dismissed_at: nowIso,
        resolution_note: note,
      };
      auditAction = "ALERT_DISMISSED";
      break;
    }
    case "close": {
      if (current === "closed") {
        return NextResponse.json({ success: true, data: { id, status: current, changed: false } });
      }
      if (current !== "resolved") {
        return NextResponse.json(
          { success: false, error: { code: "INVALID_STATE", message: "Only a resolved alert can be closed" } },
          { status: 409 },
        );
      }
      patch = { status: "closed" };
      auditAction = "ALERT_CLOSED";
      break;
    }
    default:
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "UNKNOWN_ACTION",
            message: "action must be one of acknowledge, assign, escalate, dismiss, close",
          },
        },
        { status: 400 },
      );
  }

  const { error: updErr } = await db.from("alerts").update(patch).eq("id", id);
  if (updErr) throw new Error(updErr.message);

  await addAudit({
    action: auditAction,
    userId: auth.userId,
    role: "admin",
    details: {
      alertId: id,
      from: current,
      to: (patch as { status: string }).status,
      actor: auth.userId,
      assignee: action === "assign" ? body.userId : undefined,
      note: note || undefined,
      escalationLevel: action === "escalate" ? Number(existing.escalation_level ?? 0) + 1 : undefined,
      severity: existing.severity,
    },
  });

  return NextResponse.json({
    success: true,
    data: { id, status: (patch as { status: string }).status, changed: true },
  });
}

export const POST = withAdminMutation(handlePost, { rateLimit: RATE_LIMITS.mutation });
