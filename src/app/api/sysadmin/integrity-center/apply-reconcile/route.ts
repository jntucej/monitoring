// POST /api/sysadmin/integrity-center/apply-reconcile
//
// On-demand integrity reconciliation for sysadmin/admin. Runs the same
// detect → persist → route → verify pipeline the hourly cron uses
// (POST /api/cron/integrity-reconcile), but is gated by the API authz chain
// instead of the cron secret so it can be triggered from the console after a
// direct DB write or a bulk import.
//
// Idempotent: safe to call repeatedly; unchanged data only refreshes
// last_detected_at on the open issues.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok } from "@/server/http/response";
import { errMsg } from "@/lib/err-msg";
import { reconcileIntegrity } from "@/lib/integrity/reconcile";

export const POST = withApiChain(async (_req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> => {
  try {
    const result = await reconcileIntegrity({
      actorId: auth.userId,
      actorRole: auth.role,
    });
    return ok(result);
  } catch (e) {
    return Response.json({ success: false, error: errMsg(e) }, { status: 500 });
  }
}, {
  route: "/api/sysadmin/integrity-center/apply-reconcile",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "integrity_reconcile", maxRequests: 120 },
});
