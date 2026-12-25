// src/app/api/admin/alerts/[id]/route.ts
// Admin-scoped single-alert detail for /admin/alerts/[id].
// Returns the full alert row (lifecycle fields included) plus resolved
// human-readable names for location, subject user and assignee so the
// detail page can render without a second fetch.

import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import { withAuthorization } from "@/middleware/authorization";
import type { Alert } from "@/lib/types";

function alertIdFrom(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return segments[segments.length - 1] ?? "";
}

function mapAlertRow(row: Record<string, unknown>): Alert {
  return {
    id: String(row.id ?? ""),
    severity: (row.severity as Alert["severity"]) ?? "low",
    title: String(row.title ?? ""),
    message: String(row.message ?? ""),
    gateId: row.location_id != null ? String(row.location_id) : undefined,
    studentRoll: row.user_unique_id != null ? String(row.user_unique_id) : undefined,
    timestamp: String(row.timestamp ?? new Date().toISOString()),
    resolved: Boolean(row.resolved),
    status:
      typeof row.status === "string" && row.status
        ? (row.status as Alert["status"])
        : undefined,
    resolvedAt: row.resolved_at != null ? String(row.resolved_at) : undefined,
    resolvedBy: row.resolved_by != null ? String(row.resolved_by) : undefined,
    acknowledgedBy: row.acknowledged_by != null ? String(row.acknowledged_by) : undefined,
    acknowledgedAt: row.acknowledged_at != null ? String(row.acknowledged_at) : undefined,
    assignedTo: row.assigned_to != null ? String(row.assigned_to) : undefined,
    assignedAt: row.assigned_at != null ? String(row.assigned_at) : undefined,
    escalationLevel: typeof row.escalation_level === "number" ? row.escalation_level : 0,
    resolutionNote: typeof row.resolution_note === "string" ? row.resolution_note : undefined,
    dismissed: Boolean(row.status === "dismissed"),
    dismissedBy: row.dismissed_by != null ? String(row.dismissed_by) : undefined,
    dismissedAt: row.dismissed_at != null ? String(row.dismissed_at) : undefined,
    minTier: typeof row.min_tier === "number" ? row.min_tier : undefined,
    visibleToRoles: Array.isArray(row.visible_to_roles)
      ? (row.visible_to_roles as string[])
      : undefined,
  };
}

async function handleGet(
  req: NextRequest,
  _ctx: { auth: { userId: string; role: string } },
) {
  const id = alertIdFrom(req);
  if (!id) {
    return NextResponse.json(
      { success: false, error: { code: "BAD_REQUEST", message: "Alert ID is required" } },
      { status: 400 },
    );
  }

  const db = getSupabaseServiceClient();

  const { data: raw, error } = await db.from("alerts").select("*").eq("id", id).maybeSingle();
  if (error) {
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to load alert" } },
      { status: 500 },
    );
  }
  if (!raw) {
    return NextResponse.json(
      { success: false, error: { code: "NOT_FOUND", message: "Alert not found" } },
      { status: 404 },
    );
  }

  const alert = mapAlertRow(raw as Record<string, unknown>);

  // Resolve human-readable references (non-fatal: missing rows degrade to undefined).
  const [locRes, userRes, assigneeRes] = await Promise.all([
    raw.location_id
      ? db.from("locations").select("location_code, name").eq("id", String(raw.location_id)).maybeSingle()
      : Promise.resolve(null),
    raw.user_unique_id
      ? db.from("users").select("unique_id, name, role").eq("unique_id", String(raw.user_unique_id)).maybeSingle()
      : Promise.resolve(null),
    raw.assigned_to
      ? db.from("users").select("id, name, role").eq("id", String(raw.assigned_to)).maybeSingle()
      : Promise.resolve(null),
  ]);

  if (locRes && locRes.error) throw new Error(locRes.error.message);
  if (userRes && userRes.error) throw new Error(userRes.error.message);
  if (assigneeRes && assigneeRes.error) throw new Error(assigneeRes.error.message);

  return NextResponse.json({
    success: true,
    data: {
      alert,
      location: locRes?.data ?? null,
      subject: userRes?.data ?? null,
      assignee: assigneeRes?.data ?? null,
    },
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
