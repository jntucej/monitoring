import { NextRequest, NextResponse } from "next/server";
import { getGateMode, setGateMode, type GateMode } from "@/lib/gate-operations";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET — read the current gate mode.
 *
 * The gate mode value (OPEN / CURFEW / MAINTENANCE) is not highly sensitive,
 * but the endpoint should not be public: an unauthenticated caller should not
 * be able to probe whether the system is running. Require any authenticated
 * user (the same set of roles that poll this endpoint: operator, worker,
 * admin, sysadmin, supervisor).
 */
export const GET = withApiChain(async (_req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> => {
  const mode = await getGateMode();
  return NextResponse.json({
    success: true,
    data: {
      mode,
      timestamp: new Date().toISOString(),
    },
  });
}, {
  route: "/api/operator/mode",
  auth: "user",
  // Any authenticated user can read the mode — this is polled by
  // operator/worker/admin/sysadmin/supervisor UIs.
  requiredRole: undefined,
  rateLimit: { keyPrefix: "gate_mode_get", maxRequests: 300 },
});

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = await req.json().catch(() => ({}));
  const mode = body?.mode;
  const reason = body?.reason;

  if (!mode || !["OPEN", "CURFEW", "MAINTENANCE"].includes(mode)) {
    return NextResponse.json(
      {
        success: false,
        error: { code: "INVALID_MODE", message: "Mode must be OPEN, CURFEW, or MAINTENANCE." },
      },
      { status: 400 },
    );
  }

  await setGateMode(
    mode as GateMode,
    auth.userId || "admin",
    reason || `Mode set to ${mode} by ${auth.role}`,
  );

  return NextResponse.json({
    success: true,
    data: {
      mode,
      updated_by: auth.userId,
      updated_at: new Date().toISOString(),
    },
  });
}

export const POST = withMutationGuard(handlePost, {requiredRole: ["admin", "sysadmin", "supervisor"], rateLimit: { keyPrefix: "gate_mode_set", maxRequests: 30 }, requiresStepUp: true});
