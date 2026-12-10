import { errMsg } from "@/lib/err-msg";
import { withApiChain } from "@/lib/api-chain";
import { NextResponse } from "next/server";
import { withRateLimit } from "@/lib/rate-limit";
import { sampleSustainabilityDataset } from "@/lib/sustainability-analytics";

async function handleGet() {
  try {
    // No real sustainability data source exists yet (no energy/sustainability
    // table). Production must NOT serve fabricated numbers: it 501s unless an
    // operator explicitly opts into the synthetic sample for a demo.
    const isProd = process.env.NODE_ENV === "production";
    if (isProd && process.env.ALLOW_DEMO_ANALYTICS !== "true") {
      return NextResponse.json(
        { success: false, error: { code: "NOT_IMPLEMENTED", message: "Sustainability analytics has no real data source yet; enable ALLOW_DEMO_ANALYTICS=true for a demo sample" } },
        { status: 501 }
      );
    }
    if (isProd) {
      // Operator explicitly opted into the demo sample in production.
      const { predictions, anomalies } = sampleSustainabilityDataset();
      return NextResponse.json({ success: true, data: { predictions, anomalies }, source: "synthetic_sample" });
    }
    // Dev: synthetic sample (clearly labelled), honest empty when not requested.
    const { predictions, anomalies } = sampleSustainabilityDataset();
    return NextResponse.json({ success: true, data: { predictions, anomalies }, source: "synthetic_sample" });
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
