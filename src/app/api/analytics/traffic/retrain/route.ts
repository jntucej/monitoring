import { errMsg } from "@/lib/err-msg";
import { NextResponse } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { getTrafficDataset } from "@/server/services/analytics/traffic";

async function handlePost() {
  try {
    const data = await getTrafficDataset(14);
    return NextResponse.json({
      success: true,
      message: "Traffic analytics refreshed from location_exceptions.",
      data,
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: errMsg(error) }, { status: 500 });
  }
}

export const POST = withMutationGuard(handlePost, {requiredRole: ["admin", "sysadmin"], rateLimit: { keyPrefix: "traffic_retrain", maxRequests: 20 }});
