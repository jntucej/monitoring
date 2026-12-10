import { errMsg } from "@/lib/err-msg";
import { withApiChain } from "@/lib/api-chain";
import { NextResponse } from "next/server";
import { withRateLimit } from "@/lib/rate-limit";
import { getWebhooksDataset } from "@/server/services/analytics/webhooks";
import { sampleWebhooksDataset } from "@/lib/webhooks-analytics";

async function handleGet() {
  try {
    // Real production source: domain_outbox. Synthetic sample is a dev-only
    // fallback (never in production); prod returns an honest empty state when
    // there is no real data, not fabricated bars.
    const real = await getWebhooksDataset(14);
    const hasRealData = real.predictions.length > 0 || real.anomalies.length > 0;

    if (hasRealData) {
      return NextResponse.json({ success: true, data: real, source: "domain_outbox" });
    }

    const isProd = process.env.NODE_ENV === "production";
    if (!isProd && process.env.ALLOW_DEMO_ANALYTICS === "true") {
      const { predictions, anomalies } = sampleWebhooksDataset();
      return NextResponse.json({ success: true, data: { predictions, anomalies }, source: "synthetic_sample" });
    }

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
