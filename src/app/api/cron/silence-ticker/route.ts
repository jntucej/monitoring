import { NextRequest } from "next/server";
import { ok } from "@/server/http/response";
import { requireCronAuth } from "@/server/http/cron-auth";
import { tickSilenceWatches } from "@/lib/presence/silence-ticker";

/** GET /api/cron/silence-ticker — 1-min deadline sweep. Protected by CRON_SECRET when set. */
export async function GET(req: NextRequest) {
  const unauthorized = requireCronAuth(req);
  if (unauthorized) return unauthorized;
  const result = await tickSilenceWatches();
  return ok(result);
}
