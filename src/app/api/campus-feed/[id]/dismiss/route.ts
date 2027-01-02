import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { dismissFeedItem } from "@/lib/student/feed";

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const parts = new URL(req.url).pathname.split("/");
  const feedId = parts[parts.length - 2];
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(feedId)) {
    return Response.json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid feed item id" } }, { status: 400 });
  }
  await dismissFeedItem(auth.userId, feedId);
  return ok({ dismissed: true, feed_id: feedId });
}

export const POST = withAuthorization(handlePost, {
  requiredRole: ["student", "staff", "faculty", "hod", "dean", "principal", "admin", "sysadmin"],
});
