import "@/lib/mcp/register-external-tools";

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { externalToolsForRole } from "@/lib/mcp/security/request-authorization";
import { getExternalReadOnlyTools } from "@/lib/mcp/external-read-only-registry";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  const allowed = new Set(externalToolsForRole(ctx.auth.role, ctx.auth.roles ?? [ctx.auth.role]));
  const tools = getExternalReadOnlyTools()
    .filter((tool) => allowed.has(tool.name))
    .map((tool) => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
      risk: tool.risk,
      domain: tool.name.split(".")[0],
    }));
  return ok({ tools });
}

export const GET = withAuthorization(handleGet);