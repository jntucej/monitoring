import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { getNotificationPreferences, updateNotificationPreferences } from "@/lib/notification-service";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";


async function handleGet(req: NextRequest, context: { auth: AuthContext }) {
  const userId = context.auth.userId;
  if (!userId) {
    return NextResponse.json({ success: false, error: { message: "Unauthorized" } }, { status: 401 });
  }

  const data = await getNotificationPreferences(userId);
  return NextResponse.json({ success: true, data });
}

async function handlePut(req: NextRequest, context: { auth: AuthContext }) {
  const userId = context.auth.userId;
  if (!userId) {
    return NextResponse.json({ success: false, error: { message: "Unauthorized" } }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ success: false, error: { message: "Invalid JSON body" } }, { status: 400 });
  }

  const allowedFields = {
    channels: body.channels,
    types: body.types,
    quietHours: body.quietHours,
  };

  const success = await updateNotificationPreferences(userId, allowedFields);
  return NextResponse.json({ success });
}

export const GET = withApiChain(handleGet, {
  route: "/api/notifications/preferences",
  auth: "user",
  rateLimit: { keyPrefix: "notif_pref_get", maxRequests: 60 },
});
export const PUT = withMutationGuard(handlePut, {rateLimit: { keyPrefix: "notif_pref_put", maxRequests: 30 }});

// POST is a legacy alias for the same update. It used to be
// `withRateLimit(PUT, …)`: that wrapped the already-built PUT handler, so the
// guard chain (authorization + CSRF) was skipped and the inner handler was
// invoked without its auth context. Route it through the guard directly.
export const POST = withMutationGuard(handlePut, {
  rateLimit: { keyPrefix: "notif_pref_post", maxRequests: 30 },
});
