import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { executeAgentTool } from "@/lib/agent/toolGateway";

export const POST = withApiChain(async (req: NextRequest, ctx: ApiChainContext) => {
  const { auth } = ctx;
  let body: any;
  try { body = await req.json(); } catch { body = {}; }
  const result = await executeAgentTool(auth, "prepare_staff_duty_action", {
    taskId: body?.taskId,
    action: body?.action ?? "acknowledge",
    reason: body?.reason,
    evidence_urls: body?.evidence_urls,
    completion_description: body?.completion_description,
    initialRequest: body?.initialRequest ?? "Prepare duty action.",
  });
  if (!result.ok) return fail("TOOL_ERROR", String(result.data), 400);
  return ok(result.data);
}, {
  route: "/api/staff/ai/duties/prepare",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "staff-ai-duties-prepare", maxRequests: 30 },
});