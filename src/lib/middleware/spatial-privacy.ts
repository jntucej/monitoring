
import { NextResponse } from "next/server";
import { query } from "@/lib/postgres";

const STATIC_WAYFINDING_ROLES = [
  "student", "parent", "guardian", "visitor", "faculty", "hod", "oie", "staff",
];

/**
 * enforceSpatialPrivacy — returns 403 if a static_wayfinding role requests
 * live H0201 or >30m-filtered GPS telemetry.
 * 
 * For PRINCIPAL / VICE_PRINCIPAL, live telemetry requires a valid
 * emergency_audit_token issued by POST /api/principal/telemetry/audit-access.
 */
export async function enforceSpatialPrivacy(
  userRole: string,
  requestedLayer: string,
  tenantId: string,
): Promise<NextResponse | null> {
  if (STATIC_WAYFINDING_ROLES.includes(userRole)) {
    const isLiveTelemetry = requestedLayer === "live_h0201" || requestedLayer === "gps_30m";
    if (isLiveTelemetry) {
      return NextResponse.json(
        { success: false, error: { code: "FORBIDDEN", message: "Static wayfinding roles cannot access live telemetry." } },
        { status: 403 },
      );
    }
    return null;
  }

  if (userRole === "principal" || userRole === "vice_principal") {
    const isLive = requestedLayer === "live_h0201" || requestedLayer === "gps_30m";
    if (isLive) {
      // Check for a valid emergency_audit_token
      const res = await query(
        `SELECT at2.payload_snapshot->>'token' as token, at2.reason
         FROM public.audit_trail at2
         WHERE at2.tenant_id = $1 AND at2.action_key = 'TELEMETRY_AUDIT_ACCESS'
           AND at2.is_noted_audit = TRUE AND at2.reason IS NOT NULL
         ORDER BY at2.created_at DESC LIMIT 1`,
        [tenantId],
      );
      if (res.rows.length === 0 || !res.rows[0].token) {
        return NextResponse.json(
          { success: false, error: { code: "FORBIDDEN", message: "Live telemetry requires a Noted audit access token." } },
          { status: 403 },
        );
      }
    }
  }

  return null;
}
