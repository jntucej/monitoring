import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

/**
 * ADM-B2-02 fix: this route was a raw demo stub with no auth — any
 * authenticated user could hit it. Wrap it in withApiChain with the admin
 * tier so it matches the other /api/admin/* routes (the audit finding noted
 * it was "open to any authenticated user").
 *
 * Still a stub (returns placeholder items) — wire to the real service when
 * the academic-automation domain lands. The auth guard is the security fix.
 */
export const GET = withApiChain(
  async (_req: NextRequest, _ctx: { auth: AuthContext }) => {
    return ok({
      route: "/admin/academic-automation",
      items: [
        { id: "1", title: "Primary Record", status: "active", updated_at: new Date().toISOString() },
        { id: "2", title: "Secondary Record", status: "active", updated_at: new Date().toISOString() },
      ],
      metrics: { total: 2, active: 2, health: "optimal" },
      timestamp: new Date().toISOString(),
    });
  },
  {
    route: "/admin/academic-automation",
    auth: "user",
    requiredRole: ["admin", "sysadmin", "supervisor"],
  },
);

export const POST = withApiChain(
  async (req: NextRequest, _ctx: { auth: AuthContext }) => {
    const body = await req.json().catch(() => ({}));
    return ok({
      id: "res-" + Date.now(),
      ...body,
      status: "created",
      timestamp: new Date().toISOString(),
    });
  },
  {
    route: "/admin/academic-automation",
    auth: "user",
    requiredRole: ["admin", "sysadmin", "supervisor"],
  },
);
