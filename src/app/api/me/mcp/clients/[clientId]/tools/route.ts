import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { ensureOwnedClient } from "@/app/api/profile/mcp/clients/[clientId]/route";
import {
  getToolPolicy,
  externalToolsForRole,
} from "@/lib/mcp/security/request-authorization";

function parseJson<T>(value: unknown): T[] | null {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as T[]) : null;
    } catch {
      return null;
    }
  }
  return null;
}

async function handler(
  req: NextRequest,
  ctx: { auth: import("@/lib/authContext").AuthContext },
) {
  const clientId = req.nextUrl.pathname.match(/\/clients\/([^/]+)/)?.[1] ?? "";
  const owned = await ensureOwnedClient(clientId, ctx.auth);
  if (!owned) return fail("NOT_FOUND", "Client not found", 404);

  const allowedTools = new Set(
    externalToolsForRole(ctx.auth.role, ctx.auth.roles ?? [ctx.auth.role]),
  );
  const clientScopes = new Set(parseJson<string>(owned.scopes) ?? []);
  const grants =
    owned.tool_grants === null ? null : parseJson<string>(owned.tool_grants);

  const tools = externalToolsForRole(
    ctx.auth.role,
    ctx.auth.roles ?? [ctx.auth.role],
  )
    .filter((tool) => allowedTools.has(tool))
    .map((tool) => ({ name: tool, scope: getToolPolicy(tool)?.scope ?? null }))
    .filter((tool) => tool.scope !== null && clientScopes.has(tool.scope))
    .filter((tool) => grants === null || (grants ?? []).includes(tool.name))
    .map(({ name, scope }) => ({ name, scope: scope as string }));

  return ok({ clientId, tools });
}

export const GET = withAuthorization(handler);
