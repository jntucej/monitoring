import { errMsg } from "@/lib/err-msg";
import { NextResponse } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { getWebhooksDataset } from "@/server/services/analytics/webhooks";

async function handlePost() {
  try {
    const data = await getWebhooksDataset(14);
    return NextResponse.json({
      success: true,
      message: "Webhooks analytics refreshed from domain_outbox.",
      data,
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: errMsg(error) }, { status: 500 });
  }
}

export const POST = withMutationGuard(handlePost, {requiredRole: ["admin", "sysadmin"], rateLimit: { keyPrefix: "webhooks_retrain", maxRequests: 20 }});
