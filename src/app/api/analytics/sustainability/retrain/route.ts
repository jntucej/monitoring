import { errMsg } from "@/lib/err-msg";
import { NextResponse } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { getSustainabilityDataset } from "@/server/services/analytics/sustainability";

async function handlePost() {
  try {
    const data = await getSustainabilityDataset(14);
    return NextResponse.json({
      success: true,
      message: "Sustainability analytics refreshed from sustainability_metrics.",
      data,
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: errMsg(error) }, { status: 500 });
  }
}

export const POST = withMutationGuard(handlePost, {requiredRole: ["admin", "sysadmin"], rateLimit: { keyPrefix: "sustainability_retrain", maxRequests: 20 }});
