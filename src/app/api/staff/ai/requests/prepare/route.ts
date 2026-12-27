import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { executeAgentTool } from "@/lib/agent/toolGateway";

export const POST = withApiChain(async (req: NextRequest, ctx: ApiChainContext) => {
  const { auth } = ctx;
  let body: any;
  try { body = await req.json(); } catch { body = {}; }
  const isAction = body?.action && body?.requestId;
  const tool = isAction ? "prepare_staff_request_action" : "prepare_staff_request";
  const args = isAction
    ? { requestId: body.requestId, action: body.action, reason: body.reason, initialRequest: body.initialRequest ?? "Prepare request action." }
    : {
        request_type: body?.request_type,
        reason: body?.reason,
        expected_departure: body?.expected_departure,
        expected_return: body?.expected_return,
        destination: body?.destination,
        supporting_document_url: body?.supporting_document_url,
        additional_remarks: body?.additional_remarks,
        initialRequest: body?.initialRequest ?? "Prepare staff request.",
      };
  const result = await executeAgentTool(auth, tool, args);
  if (!result.ok) return fail("TOOL_ERROR", String(result.data), 400);
  return ok(result.data);
}, {
  route: "/api/staff/ai/requests/prepare",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "staff-ai-requests-prepare", maxRequests: 30 },
});