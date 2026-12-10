import { errMsg } from "@/lib/err-msg";
import { withApiChain } from "@/lib/api-chain";
import { NextResponse } from "next/server";
import { withRateLimit } from "@/lib/rate-limit";
import { getWebhooksDataset } from "@/server/services/analytics/webhooks";

async function handleGet() {
  try {
    // Real production source: domain_outbox. When there is no real data in
    // the window, return an honest empty state — never fabricated bars.
    const real = await getWebhooksDataset(14);
    const hasRealData = real.predictions.some((p) => p.predicted_value > 0) || real.anomalies.length > 0;

    if (hasRealData) {
      return NextResponse.json({ success: true, data: real, source: "domain_outbox" });
    }

    // No real records in the window → honest empty state, not fabricated bars.
    return NextResponse.json({
      success: true,
      data: { predictions: [], anomalies: [] },
      source: "empty",
      empty: true,
      message: "No outbox events recorded in the trailing 14 days.",
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: errMsg(error) }, { status: 500 });
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/analytics/webhooks",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "webhooks_analytics", maxRequests: 60 },
});
