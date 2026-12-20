import { errMsg } from "@/lib/err-msg";
import { withApiChain } from "@/lib/api-chain";
import { NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { getTrafficDataset } from "@/server/services/analytics/traffic";

async function handleGet() {
  try {
    // Real production source: location_exceptions. When there is no real data in
    // the window, return an honest empty state — never fabricated bars.
    const real = await getTrafficDataset(14);
    const hasRealData =
      real.predictions.some((p) => p.predicted_value > 0) || real.anomalies.length > 0;

    if (hasRealData) {
      return NextResponse.json({ success: true, data: real, source: "location_exceptions" });
    }

    // No real records in the window → honest empty state, not fabricated bars.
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
