import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { fail, ok } from "@/server/http/response";
import { ensureOwnedClient } from "@/app/api/profile/mcp/clients/[clientId]/route";
import { rotateExternalClientSecret } from "@/lib/mcp/security/client-registry";

async function handler(req: NextRequest, ctx: { auth: import("@/lib/authContext").AuthContext }) {
  const clientId = req.nextUrl.pathname.match(/\/clients\/([^/]+)/)?.[1] ?? "";
  const owned = await ensureOwnedClient(clientId, ctx.auth);
  if (!owned) return fail("NOT_FOUND", "Client not found", 404);

  const secret = await rotateExternalClientSecret(clientId);
  return ok({ clientId, clientSecret: secret });
}

export const POST = withMutationGuard(withAuthorization(handler));