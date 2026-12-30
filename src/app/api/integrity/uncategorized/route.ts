// GET /api/integrity/uncategorized — the UNCATEGORIZED side-bucket (Phase B).
//
// People whose REQUIRED relationships are still missing are shown EXPLICITLY
// with their missing fields — instead of being silently dropped from roster
// / presence / class lists. The read is delegated to the shared helper so
// every surface (this route, class rosters, attendance rosters) shows the
// SAME bucket. Scoping: privileged roles see the institution, HODs their
// department, faculty themselves.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { listUncategorized } from "@/lib/integrity/uncategorized";

async function implGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const auth = ctx.auth;
  const sp = req.nextUrl.searchParams;
  const limit = Math.min(Math.max(Number(sp.get("limit") ?? 50) || 50, 1), 200);
  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);

  const res = await listUncategorized({ auth, limit, page });
  return ok({
    role: auth.role,
    scoped: res.scoped,
    page,
    limit,
    total: res.total,
    people: res.people.map((p) => ({
      userId: p.userId,
      name: p.name,
      role: p.role,
      missing_fields: p.missingFields,
      first_detected: p.firstDetected,
    })),
    note: "These people are UNWIRED, not dropped: presence/roster surfaces must keep them visible under 'Uncategorized'.",
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/integrity/uncategorized",
  auth: "user",
  rateLimit: { keyPrefix: "integrity-uncat", maxRequests: 60, windowMs: 60_000 },
});
