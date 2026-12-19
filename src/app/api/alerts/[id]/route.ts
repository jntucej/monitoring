import { NextRequest, NextResponse } from "next/server";
import { getDbClient, resolveAlert } from "@/lib/db";
import { withApiChain } from "@/lib/api-chain";
import { getRoleTier } from "@/lib/alert-hierarchy";
import type { Alert } from "@/lib/types";
import { withMutationGuard } from "@/server/http/mutation-guard";

function getAlertId(req: NextRequest): string {
  const url = new URL(req.url);
  const segments = url.pathname.split("/").filter(Boolean);
  return segments[segments.length - 1] || "";
}

function mapAlertRow(r: Record<string, unknown>): Alert {
  return {
    id: String(r.id ?? ""),
    severity: (r.severity as Alert["severity"]) ?? "medium",
    title: String(r.title ?? "Alert"),
    message: String(r.message ?? ""),
    gateId: (r.location_id as string | undefined) ?? undefined,
    studentRoll:
      ((r.user_unique_id as string | undefined) ??
        (r.student_roll as string | undefined) ??
        "") ||
      undefined,
    timestamp: String(r.timestamp ?? new Date().toISOString()),
    resolved: Boolean(r.resolved),
    minTier: typeof r.min_tier === "number" ? r.min_tier : undefined,
    visibleToRoles: Array.isArray(r.visible_to_roles)
      ? (r.visible_to_roles as string[])
      : undefined,
  };
}

function callerTier(auth: { role: string; roles?: string[] }): number {
  const roles = auth.roles?.length ? auth.roles : [auth.role];
  return roles.reduce((max, r) => Math.max(max, getRoleTier(r)), 0);
}

function alertVisibleTo(auth: { role: string; roles?: string[] }, alert: Alert): boolean {
  const { role, roles } = auth;
  if (typeof alert.minTier === "number" && callerTier(auth) < alert.minTier) return false;
  if (Array.isArray(alert.visibleToRoles) && alert.visibleToRoles.length > 0) {
    const roleSet = new Set(roles?.length ? roles : [role]);
    if (!alert.visibleToRoles.some((r) => roleSet.has(r))) return false;
  }
  return true;
}

/**
 * GET /api/alerts/[id]
 *
 * Single alert for the detail page at /alerts/[id]. Applies the same
 * tier/role visibility gates as the list route so a caller can never open
 * an alert the list would have hidden from them.
 */
async function handleGet(
  req: NextRequest,
  { auth }: { auth: { role: string; roles?: string[] } },
) {
  const alertId = getAlertId(req);
  if (!alertId) {
    return NextResponse.json(
      { success: false, error: { code: "BAD_REQUEST", message: "Alert ID is required" } },
      { status: 400 },
    );
  }

  const { data, error } = await getDbClient()
    .from("alerts")
    .select("*")
    .eq("id", alertId)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to load alert" } },
      { status: 500 },
    );
  }
  if (!data) {
    return NextResponse.json(
      { success: false, error: { code: "ALERT_NOT_FOUND", message: "Alert not found" } },
      { status: 404 },
    );
  }

  const alert = mapAlertRow(data as Record<string, unknown>);
  if (!alertVisibleTo(auth, alert)) {
    return NextResponse.json(
      { success: false, error: { code: "FORBIDDEN", message: "Not visible to your role" } },
      { status: 403 },
    );
  }

  return NextResponse.json({ success: true, data: alert });
}

async function handlePatch(req: NextRequest) {
  try {
    const alertId = getAlertId(req);
    const userId = req.headers.get("x-user-id");

    if (!alertId) {
      return NextResponse.json(
        { success: false, error: { code: "BAD_REQUEST", message: "Alert ID is required" } },
        { status: 400 }
      );
    }

    if (!userId) {
      return NextResponse.json(
        { success: false, error: { code: "UNAUTHORIZED", message: "User context missing" } },
        { status: 401 }
      );
    }

    const success = await resolveAlert(alertId, userId);
    if (!success) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND_OR_FAILED", message: "Failed to resolve alert or alert not found" } },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { id: alertId, resolved: true, resolvedBy: userId, resolvedAt: new Date().toISOString() },
    });
  } catch (error) {
    console.error("Error resolving alert:", error);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Internal server error" } },
      { status: 500 }
    );
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/alerts/[id]",
  auth: "user",
  requiredRole: ['admin', 'sysadmin', 'supervisor', 'principal', 'vice_principal', 'dean', 'hod'],
  rateLimit: { keyPrefix: 'alert_detail', maxRequests: 60 },
});

export const PATCH = withMutationGuard(handlePatch, {requiredRole: ["admin", "sysadmin", "principal"], rateLimit: { keyPrefix: "resolve_alert", maxRequests: 30 }});
