import { errMsg } from "@/lib/err-msg";
import { withApiChain } from "@/lib/api-chain";
import { NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { getTrafficDataset } from "@/server/services/analytics/traffic";
import { sampleTrafficDataset } from "@/lib/traffic-analytics";

async function handleGet() {
  try {
    // Real production source: gate_exceptions. Only when there is no real data
    // do we fall back to the synthetic sample — and only in development, never
    // in production (prod returns an honest empty state instead of fake data).
    const real = await getTrafficDataset(14);
    const hasRealData =
      real.predictions.length > 0 || real.anomalies.length > 0;

    if (hasRealData) {
      return NextResponse.json({ success: true, data: real, source: "gate_exceptions" });
    }

    // No real records in the window.
    const isProd = process.env.NODE_ENV === "production";
    if (!isProd && process.env.ALLOW_DEMO_ANALYTICS === "true") {
      const { predictions, anomalies } = sampleTrafficDataset();
      return NextResponse.json({ success: true, data: { predictions, anomalies }, source: "synthetic_sample" });
    }

    // Production with no real data → honest empty state, not fabricated bars.
    return NextResponse.json({
      success: true,
      data: { predictions: [], anomalies: [] },
      source: "empty",
      empty: true,
      message: "No gate events recorded in the trailing 14 days.",
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: errMsg(error) }, { status: 500 });
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/analytics/traffic",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "traffic_analytics", maxRequests: 60 },
});
