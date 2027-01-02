import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import {
  ensureOwnedClient,
  revokeOAuthBindings,
} from "@/app/api/profile/mcp/clients/[clientId]/route";
import { query } from "@/lib/postgres";
import {
  revokeExternalClient,
  rotateExternalClientSecret,
  setExternalClientToolGrants,
  suspendExternalClient,
} from "@/lib/mcp/security/client-registry";
import {
  allowedScopesForRole,
  externalToolsForRole,
  getToolPolicy,
} from "@/lib/mcp/security/request-authorization";

function clientIdFromPath(req: NextRequest): string {
  return req.nextUrl.pathname.match(/\/clients\/([^/]+)/)?.[1] ?? "";
}

async function handler(
  req: NextRequest,
  ctx: { auth: import("@/lib/authContext").AuthContext },
) {
  const clientId = clientIdFromPath(req);
  const owned = await ensureOwnedClient(clientId, ctx.auth);
  if (!owned) return fail("NOT_FOUND", "Client not found", 404);

  if (req.method === "GET") {
    return ok({
      client: {
        clientId: owned.client_id,
        name: owned.name,
        ownerId: owned.owner_id,
        scopes: Array.isArray(owned.scopes) ? owned.scopes : [],
        toolGrants: Array.isArray(owned.tool_grants)
          ? owned.tool_grants
          : owned.tool_grants === null
            ? null
            : null,
        status: owned.status,
        createdAt: owned.created_at,
        expiresAt: owned.expires_at,
        lastActivityAt: owned.last_activity_at,
      },
    });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body?.action ?? "rename");

  if (action === "rename") {
    const name = String(body?.name ?? "").trim();
    if (!name) return fail("VALIDATION_ERROR", "name is required", 400);
    const updated = await query(
      `UPDATE public.external_mcp_clients SET name = $1 WHERE client_id = $2::uuid RETURNING client_id::text AS client_id`,
      [name, clientId],
    );
    if (!updated.rows.length) return fail("NOT_FOUND", "Client not found", 404);
    return ok({ clientId, name, status: owned.status });
  }

  if (action === "revoke") {
    await revokeOAuthBindings(
      owned.client_id,
      ctx.auth.userId,
      "external client revoked by owner",
    );
    await revokeExternalClient(
      clientId,
      String(body?.reason ?? "revoked by owner"),
      ctx.auth.userId,
    );
    return ok({ clientId, status: "revoked" });
  }

  if (action === "suspend") {
    await revokeOAuthBindings(
      owned.client_id,
      ctx.auth.userId,
      "external client suspended by owner",
    );
    await suspendExternalClient(
      clientId,
      String(body?.reason ?? "suspended by owner"),
      ctx.auth.userId,
    );
    return ok({ clientId, status: "suspended" });
  }

  if (action === "rotate_secret") {
    if (owned.status !== "active") {
      return fail("CONFLICT", "Cannot rotate a non-active client", 409);
    }
    await revokeOAuthBindings(
      owned.client_id,
      ctx.auth.userId,
      "external client secret rotated",
    );
    const secret = await rotateExternalClientSecret(clientId);
    return ok({ clientId, secret });
  }

  if (action === "update_grants") {
    const toolGrants = body?.toolGrants === undefined ? null : body.toolGrants;
    if (toolGrants !== null && !Array.isArray(toolGrants)) {
      return fail(
        "VALIDATION_ERROR",
        "toolGrants must be null or an array",
        400,
      );
    }
    if (toolGrants !== null) {
      const allowedTools = new Set(
        externalToolsForRole(ctx.auth.role, ctx.auth.roles ?? [ctx.auth.role]),
      );
      const allowedScopes = new Set(
        allowedScopesForRole(ctx.auth.role, ctx.auth.roles ?? [ctx.auth.role]),
      );
      for (const tool of toolGrants as string[]) {
        if (
          !allowedTools.has(tool) ||
          !allowedScopes.has(getToolPolicy(tool)?.scope ?? "")
        ) {
          return fail(
            "VALIDATION_ERROR",
            `Tool not allowed for this role/scope: ${tool}`,
            400,
          );
        }
      }
    }
    const updated = await setExternalClientToolGrants(
      clientId,
      toolGrants,
      ctx.auth.userId,
    );
    return ok({ clientId, toolGrants: updated.toolGrants });
  }

  return fail("UNSUPPORTED_ACTION", "Unsupported action", 400);
}

export const GET = withAuthorization(handler);
export const PATCH = withMutationGuard(withAuthorization(handler));
export const DELETE = withMutationGuard(
  withAuthorization(async (req, ctx) => {
    const clientId =
      req.nextUrl.pathname.match(/\/clients\/([^/]+)/)?.[1] ?? "";
    const owned = await ensureOwnedClient(clientId, ctx.auth);
    if (!owned) return fail("NOT_FOUND", "Client not found", 404);
    await revokeOAuthBindings(
      owned.client_id,
      ctx.auth.userId,
      "external client deleted by owner",
    );
    await revokeExternalClient(clientId, "deleted by owner", ctx.auth.userId);
    return ok({ clientId, status: "revoked" });
  }),
);
