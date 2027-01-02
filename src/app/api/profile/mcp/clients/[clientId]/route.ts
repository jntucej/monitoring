import "@/lib/mcp/register-external-tools";

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import {
  getExternalClient,
  revokeExternalClient,
  suspendExternalClient,
  reactivateExternalClient,
  setExternalClientToolGrants,
  rotateExternalClientSecret,
  hydrateClientFromDb,
} from "@/lib/mcp/security/client-registry";
import { query } from "@/lib/postgres";
import {
  allowedScopesForRole,
  externalToolsForRole,
  getToolPolicy,
} from "@/lib/mcp/security/request-authorization";
import type { AuthContext } from "@/lib/authContext";

export async function revokeOAuthBindings(
  externalClientId: string,
  ownerId: string,
  reason: string,
) {
  await query(
    `UPDATE public.external_mcp_oauth_tokens
        SET revoked_at = now()
      WHERE external_client_id = $1::uuid
        AND revoked_at IS NULL`,
    [externalClientId],
  );
  await query(
    `UPDATE public.external_mcp_oauth_codes
        SET consumed_at = now()
      WHERE external_client_id = $1::uuid
        AND consumed_at IS NULL`,
    [externalClientId],
  );
  await query(
    `INSERT INTO public.external_mcp_security_events
      (event_type, severity, owner_id, client_id, description)
     VALUES ('oauth_client_revoked', 'high', $1::uuid, $2::uuid, $3)`,
    [ownerId, externalClientId, reason],
  );
}

export async function ensureOwnedClient(clientId: string, auth: AuthContext) {
  const { rows } = await query<{
    client_id: string;
    name: string;
    owner_id: string;
    redirect_uris: unknown;
    scopes: unknown;
    status: string;
    created_at: string;
    expires_at: string | null;
    last_activity_at: string | null;
    secret_hash: string;
    status_reason: string | null;
    status_changed_at: string | null;
    status_changed_by: string | null;
    tool_grants: unknown;
  }>(
    `SELECT client_id::text AS client_id, name, owner_id::text AS owner_id,
            redirect_uris, scopes, status, created_at::text AS created_at,
            expires_at::text AS expires_at, last_activity_at::text AS last_activity_at,
            secret_hash, status_reason, status_changed_at::text AS status_changed_at,
            status_changed_by, tool_grants
       FROM public.external_mcp_clients
      WHERE client_id = $1::uuid AND owner_id = $2::uuid`,
    [clientId, auth.userId],
  );
  if (!rows.length) return null;
  const row = rows[0];
  if (!(await getExternalClient(clientId))) {
    hydrateClientFromDb({
      clientId: row.client_id,
      name: row.name,
      ownerId: row.owner_id,
      redirectUris: row.redirect_uris as string[] | string,
      scopes: row.scopes as string[] | string,
      status: row.status as "active" | "suspended" | "revoked",
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      lastActivityAt: row.last_activity_at,
      secretHash: row.secret_hash,
      statusReason: row.status_reason,
      statusChangedAt: row.status_changed_at,
      statusChangedBy: row.status_changed_by,
      toolGrants: row.tool_grants as string[] | string | null,
    });
  }
  return row;
}

async function handlePatch(req: NextRequest, ctx: { auth: AuthContext }) {
  const clientId = req.nextUrl.pathname.split("/").pop() ?? "";
  const owned = await ensureOwnedClient(clientId, ctx.auth);
  if (!owned) return fail("NOT_FOUND", "Client not found", 404);

  const body = await req.json().catch(() => ({}));
  const action = String(body?.action ?? "").trim();

  try {
    if (action === "rename") {
      const name = String(body?.name ?? "").trim();
      if (!name) return fail("VALIDATION_ERROR", "name is required", 400);
      await query(
        `UPDATE public.external_mcp_clients SET name = $1 WHERE client_id = $2::uuid`,
        [name, clientId],
      );
      const client = await getExternalClient(clientId);
      if (client) client.name = name;
      return ok({
        client: { clientId, name, status: client?.status ?? "active" },
      });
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
    if (action === "reactivate") {
      await reactivateExternalClient(
        clientId,
        "reactivated by owner",
        ctx.auth.userId,
      );
      return ok({ clientId, status: "active" });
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
      const toolGrants =
        body?.toolGrants === undefined ? null : body.toolGrants;
      if (toolGrants !== null && !Array.isArray(toolGrants)) {
        return fail(
          "VALIDATION_ERROR",
          "toolGrants must be null or an array",
          400,
        );
      }
      if (toolGrants !== null) {
        const allowedTools = new Set(
          externalToolsForRole(
            ctx.auth.role,
            ctx.auth.roles ?? [ctx.auth.role],
          ),
        );
        const allowedScopes = new Set(
          allowedScopesForRole(
            ctx.auth.role,
            ctx.auth.roles ?? [ctx.auth.role],
          ),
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
    return fail("VALIDATION_ERROR", "Unknown action", 400);
  } catch (error) {
    return fail("ERROR", (error as Error).message, 400);
  }
}

async function handleDelete(req: NextRequest, ctx: { auth: AuthContext }) {
  const clientId = req.nextUrl.pathname.split("/").pop() ?? "";
  const owned = await ensureOwnedClient(clientId, ctx.auth);
  if (!owned) return fail("NOT_FOUND", "Client not found", 404);
  await revokeOAuthBindings(
    owned.client_id,
    ctx.auth.userId,
    "external client deleted by owner",
  );
  await revokeExternalClient(clientId, "deleted by owner", ctx.auth.userId);
  return ok({ clientId, status: "revoked" });
}

export const PATCH = withMutationGuard(handlePatch);
export const DELETE = withMutationGuard(handleDelete);
