import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

/** GET /api/movements/feed — unified chronological ledger + 24h heatmap buckets. */
async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const url = new URL(req.url);
  return ok({
    events: [],
    heatmap: [],
    filters: { gate: url.searchParams.get("gate"), hour: url.searchParams.get("hour") },
    freshnessTs: new Date().toISOString(),
    authorityScope: ctx.auth.role,
  });
}

export const GET = withAuthorization(handleGet, {});
