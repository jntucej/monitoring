import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { registerExternalClient } from "@/lib/mcp/security/client-registry";
import {
  allowedScopesForRole,
  externalToolsForRole,
} from "@/lib/mcp/security/request-authorization";
import type { AuthContext } from "@/lib/authContext";

async function listConnections(auth: AuthContext) {
  const { rows } = await query<{
    client_id: string;
    name: string;
    scopes: unknown;
    tool_grants: unknown;
    status: string;
    created_at: string;
    expires_at: string | null;
    last_activity_at: string | null;
  }>(
    `SELECT client_id::text AS client_id, name, scopes, tool_grants, status,
            created_at::text AS created_at, expires_at::text AS expires_at,
            last_activity_at::text AS last_activity_at
       FROM public.external_mcp_clients
      WHERE owner_id = $1::uuid
      ORDER BY created_at DESC`,
    [auth.userId],
  );
  return rows.map((row) => ({
    id: row.client_id,
    name: row.name,
    scopes: Array.isArray(row.scopes) ? row.scopes : [],
    toolGrants: Array.isArray(row.tool_grants)
      ? row.tool_grants
      : row.tool_grants === null
        ? null
        : null,
    status: row.status,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    lastActivityAt: row.last_activity_at,
  }));
}

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  const connections = await listConnections(ctx.auth);
  return ok({ connections });
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const body = await req.json().catch(() => ({}));
  const name = String(body?.name ?? "").trim();
  const redirectUris = Array.isArray(body?.redirectUris)
    ? body.redirectUris.map(String)
    : [];
  const requestedScopes = Array.isArray(body?.scopes)
    ? body.scopes.map(String)
    : [];
  const toolGrants = body?.toolGrants === undefined ? null : body.toolGrants;
  const expiresAt = body?.expiresAt ? String(body.expiresAt) : null;

  if (!name || !redirectUris.length) {
    return fail(
      "VALIDATION_ERROR",
      "name and redirectUris (non-empty) are required",
      400,
    );
  }

  const allowed = new Set(
    allowedScopesForRole(ctx.auth.role, ctx.auth.roles ?? [ctx.auth.role]),
  );
  const scopes = requestedScopes.length
    ? requestedScopes.filter((s: string) => allowed.has(s))
    : [...allowed];
  if (!scopes.length)
    return fail("VALIDATION_ERROR", "No valid scopes for this account", 400);

  if (toolGrants !== null && toolGrants !== undefined) {
    const allowedTools = new Set(
      externalToolsForRole(ctx.auth.role, ctx.auth.roles ?? [ctx.auth.role]),
    );
    if (
      !Array.isArray(toolGrants) ||
      toolGrants.some(
        (t: unknown) => typeof t !== "string" || !allowedTools.has(t),
      )
    ) {
      return fail(
        "VALIDATION_ERROR",
        "toolGrants contains an unavailable tool",
        400,
      );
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

  return ok({ connection: result.client, secret: result.clientSecret });
}

export const GET = withAuthorization(handleGet);
export const POST = withMutationGuard(handlePost);
