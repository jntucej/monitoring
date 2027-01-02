import "@/lib/mcp/register-external-tools";

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import {
  registerExternalClient,
  suspendExternalClient,
  revokeExternalClient,
  reactivateExternalClient,
  setExternalClientToolGrants,
} from "@/lib/mcp/security/client-registry";
import { getExternalReadOnlyTools } from "@/lib/mcp/external-read-only-registry";
import {
  externalToolsForRole,
  allowedScopesForRole,
} from "@/lib/mcp/security/request-authorization";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

function toPublicRecord(client: {
  client_id: string;
  name: string;
  owner_id: string;
  scopes: unknown;
  tool_grants: unknown;
  status: string;
  created_at: string;
  expires_at: string | null;
  last_activity_at: string | null;
}) {
  return {
    clientId: client.client_id,
    name: client.name,
    ownerId: client.owner_id,
    scopes: Array.isArray(client.scopes) ? client.scopes : [],
    toolGrants: Array.isArray(client.tool_grants) ? client.tool_grants : client.tool_grants === null ? null : null,
    status: client.status,
    createdAt: client.created_at,
    expiresAt: client.expires_at,
    lastActivityAt: client.last_activity_at,
  };
}

async function listClients(auth: AuthContext) {
  const { rows } = await query<{
    client_id: string;
    name: string;
    owner_id: string;
    scopes: unknown;
    tool_grants: unknown;
    status: string;
    created_at: string;
    expires_at: string | null;
    last_activity_at: string | null;
  }>(
    `SELECT client_id::text AS client_id, name, owner_id::text AS owner_id,
            scopes, tool_grants, status, created_at::text AS created_at,
            expires_at::text AS expires_at, last_activity_at::text AS last_activity_at
       FROM public.external_mcp_clients
      WHERE owner_id = $1::uuid
      ORDER BY created_at DESC`,
    [auth.userId],
  );
  return rows.map(toPublicRecord);
}

export async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  const clients = await listClients(ctx.auth);
  return ok({ clients, availableScopes: allowedScopesForRole(ctx.auth.role, ctx.auth.roles ?? [ctx.auth.role]) });
}

export async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const body = await req.json().catch(() => ({}));
  const name = String(body?.name ?? "").trim();
  const redirectUris = Array.isArray(body?.redirectUris) ? body.redirectUris.map(String) : [];
  const requestedScopes = Array.isArray(body?.scopes) ? body.scopes.map(String) : [];
  const toolGrants = body?.toolGrants === undefined ? null : body.toolGrants;
  const expiresAt = body?.expiresAt ? String(body.expiresAt) : null;

  if (!name || !redirectUris.length) {
    return fail("VALIDATION_ERROR", "name and redirectUris (non-empty) are required", 400);
  }

  const allowed = new Set(allowedScopesForRole(ctx.auth.role, ctx.auth.roles ?? [ctx.auth.role]));
  const scopes = requestedScopes.length ? requestedScopes.filter((s: string) => allowed.has(s)) : [...allowed];
  if (!scopes.length) {
    return fail("VALIDATION_ERROR", "No valid scopes for this account", 400);
  }

  if (toolGrants !== null && toolGrants !== undefined) {
    if (!Array.isArray(toolGrants) || toolGrants.some((t: unknown) => typeof t !== "string" || !t)) {
      return fail("VALIDATION_ERROR", "toolGrants must be null, [], or an array of tool names", 400);
    }
    const allowedTools = new Set(externalToolsForRole(ctx.auth.role, ctx.auth.roles ?? [ctx.auth.role]));
    for (const tool of toolGrants) {
      if (!allowedTools.has(tool)) {
        return fail("VALIDATION_ERROR", `Tool not available for this account: ${tool}`, 400);
      }
    }
  }

  const result = await registerExternalClient({
    name,
    ownerId: ctx.auth.userId,
    redirectUris,
    scopes,
    createdByRole: ctx.auth.role,
    expiresAt,
    toolGrants: toolGrants === undefined ? null : toolGrants,
  });

  return ok({ client: result.client, secret: result.clientSecret });
}

export const GET = withAuthorization(handleGet);
export const POST = withMutationGuard(handlePost);