// src/app/api/admin/external-mcp/kill-switch/route.ts
// Emergency kill switch for external MCP access.
//
// GET  /api/admin/external-mcp/kill-switch  — read current state
// POST /api/admin/external-mcp/kill-switch  — engage or disengage
//
// Auth: admin/sysadmin only (withAuthorization on /api/admin/*).
// This is the production path to engage the kill switch — without it, the
// incident-response module is unreachable and the kill switch can never be
// toggled through the app. The kill switch is independent of the tool
// registry: engaging it does not unregister tools.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import {
  engageKillSwitch,
  disengageKillSwitch,
  getKillSwitchState,
  getIncidentLog,
} from "@/lib/mcp/security/incident-response";
import type { AuthContext } from "@/lib/authContext";

// ── GET: read kill-switch state ──────────────────────────────────────────────

async function handleGet(
  req: NextRequest,
  ctx: { auth: AuthContext },
): Promise<Response> {
  const state = getKillSwitchState();
  const log = getIncidentLog();
  return ok({ killSwitch: state, recentIncidents: log.slice(-20) });
}

// ── POST: engage or disengage ────────────────────────────────────────────────

async function handlePost(
  req: NextRequest,
  ctx: { auth: AuthContext },
): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_JSON", "Request body must be valid JSON", 400);
  }

  const { action, reason, incidentId, resolvedBy, resolution } = body as {
    action?: "engage" | "disengage";
    reason?: string;
    incidentId?: string;
    resolvedBy?: string;
    resolution?: string;
  };

  if (!action) {
    return fail("MISSING_ACTION", "action (engage|disengage) is required", 400);
  }

  try {
    if (action === "engage") {
      if (!reason || !incidentId) {
        return fail(
          "MISSING_FIELDS",
          "reason and incidentId are required to engage the kill switch",
          400,
        );
      }
      engageKillSwitch({ reason, actedBy: ctx.auth.userId, incidentId });
      return ok({
        killSwitch: getKillSwitchState(),
        message: "External MCP access DISABLED",
      });
    }

    if (action === "disengage") {
      if (!resolvedBy || !resolution) {
        return fail(
          "MISSING_FIELDS",
          "resolvedBy and resolution are required to disengage the kill switch",
          400,
        );
      }
      disengageKillSwitch({ resolvedBy, resolution });
      return ok({
        killSwitch: getKillSwitchState(),
        message: "External MCP access RE-ENABLED",
      });
    }

    return fail("INVALID_ACTION", `Unknown action: ${action}`, 400);
  } catch (err) {
    return fail(
      "KILL_SWITCH_FAILED",
      err instanceof Error ? err.message : "Kill-switch operation failed",
      400,
    );
  }
}

// ── Route exports (auth-enforced) ────────────────────────────────────────────
// Reads: withAuthorization (admin/sysadmin via /api/admin/* default).
// Writes: withAdminMutation (authN + admin/sysadmin role + CSRF + rate-limit).
// Engaging/disengaging the kill switch is a session-cookie admin mutation, so
// it must be CSRF-guarded (closes the csrf-coverage gate gap).

export const GET = withAuthorization(handleGet);
export const POST = withAdminMutation(handlePost);