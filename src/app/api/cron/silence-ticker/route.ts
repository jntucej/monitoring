import { NextRequest } from "next/server";
import { ok } from "@/server/http/response";
import { tickSilenceWatches } from "@/lib/presence/silence-ticker";

/** GET /api/cron/silence-ticker — 1-min deadline sweep. Protected by CRON_SECRET when set. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("x-cron-secret") !== secret) {
    return ok({ skipped: true, reason: "unauthorized" }, 401);
  }
  const result = await tickSilenceWatches();
  return ok(result);
}
