import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { executeAgentTool } from "@/lib/agent/toolGateway";

export const POST = withApiChain(async (req: NextRequest, ctx: ApiChainContext) => {
  const { auth } = ctx;
  let body: any;
  try { body = await req.json(); } catch { body = {}; }
  const result = await executeAgentTool(auth, "prepare_staff_attendance", {
    operation: body?.operation ?? "check_in",
    event_type: body?.event_type,
    location_name: body?.location_name,
    location_id: body?.location_id,
    geo: body?.geo,
    client_event_id: body?.client_event_id,
    photo_url: body?.photo_url,
    date: body?.date,
    claimed_time: body?.claimed_time,
    workplace: body?.workplace,
    reason: body?.reason,
    supporting_document_url: body?.supporting_document_url,
    additional_explanation: body?.additional_explanation,
    initialRequest: body?.initialRequest ?? "Prepare staff attendance.",
  });
  if (!result.ok) return fail("TOOL_ERROR", String(result.data), 400);
  return ok(result.data);
}, {
  route: "/api/staff/ai/attendance/prepare",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "staff-ai-attendance-prepare", maxRequests: 30 },
});