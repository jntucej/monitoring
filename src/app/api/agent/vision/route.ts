import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { deriveVisualIntent, executeVisualGateway } from "@/server/services/autonomous/vision/visualGateway";

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = await req.json().catch(() => null);
  if (!body || !body.message) {
    return fail("VALIDATION", "message required", 400);
  }

  const intent = deriveVisualIntent(body.message);
  const cleanContext = await executeVisualGateway(intent, body.image ?? "");

  return ok({
    intent,
    cleanContext,
  });
}

export const POST = withApiChain(implPost, {
  route: "/api/agent/vision",
  auth: "user",
  csrf: true,
});
