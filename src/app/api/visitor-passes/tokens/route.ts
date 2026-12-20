import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { listVisitorPasses } from "@/lib/visitor-pass";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(
  _req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  const passes = await listVisitorPasses({ limit: 50 }, auth);
  return NextResponse.json({ success: true, data: passes });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin", "operator", "supervisor"],
});
