import { errMsg } from "@/lib/err-msg";
import { withApiChain } from "@/lib/api-chain";
import { NextResponse } from "next/server";
import { withRateLimit } from "@/lib/rate-limit";
import { getSustainabilityDataset } from "@/server/services/analytics/sustainability";

async function handleGet() {
  try {
    // Real production source: sustainability_metrics (non-synthetic rows only).
    // When there is no real data in the window, return an honest empty state —
    // never fabricated bars.
    const real = await getSustainabilityDataset(14);
    const hasRealData =
      real.predictions.some((p) => p.predicted_value > 0) || real.anomalies.length > 0;

    if (hasRealData) {
      return NextResponse.json({ success: true, data: real, source: "sustainability_metrics" });
    }

    // No real records in the window → honest empty state, not fabricated bars.
    return NextResponse.json({
      success: true,
      data: { predictions: [], anomalies: [] },
      source: "empty",
      empty: true,
      message: "No sustainability metrics recorded in the trailing 14 days.",
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: errMsg(error) }, { status: 500 });
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/analytics/sustainability",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "sustainability_analytics", maxRequests: 60 },
});
