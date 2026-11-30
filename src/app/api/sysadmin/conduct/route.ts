import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { COC_POLICIES } from "@/lib/conduct";

/**
 * /api/sysadmin/conduct — Code-of-Conduct policy registry (read-only).
 *
 * Serves the authoritative COC domains / applies-to / action-type registry.
 * Currently sourced from the server-side `COC_POLICIES` constant in
 * lib/conduct.ts; Phase 5 migrates this to a DB-backed `coc_policies` table
 * with versioning + audit. Until then this endpoint is the single source of
 * truth the CoC workbench tab fetches, so the UI is decoupled from the const.
 */
async function implGet(_req: NextRequest, _ctx: ApiChainContext<unknown, AuthContext>) {
  return ok({
    source: "const:lib/conduct",
    total: COC_POLICIES.length,
    policies: COC_POLICIES,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/sysadmin/conduct",
  auth: "user",
  requiredRole: "sysadmin",
});
