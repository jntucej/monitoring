// src/app/api/admin/external-mcp/clients/route.ts
// Admin API for managing registered external MCP clients.
//
// GET  /api/admin/external-mcp/clients        — list all registered clients
// POST /api/admin/external-mcp/clients        — register a new client
//
// Auth: admin/sysadmin only (enforced by withAuthorization on /api/admin/*).
// This is the production path for client registration — without it, the
// client registry is unreachable and external MCP cannot function.

import "@/lib/mcp/register-external-tools";

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import {
  registerExternalClient,
  getExternalClient,
  suspendExternalClient,
  revokeExternalClient,
  reactivateExternalClient,
  setExternalClientToolGrants,
} from "@/lib/mcp/security/client-registry";
import { recordMcpRevocation } from "@/lib/mcp/security/telemetry";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

// ── GET: list clients ────────────────────────────────────────────────────────

async function handleGet(
  req: NextRequest,
  ctx: { auth: AuthContext },
): Promise<Response> {
  const url = new URL(req.url);
  const ownerId = url.searchParams.get("ownerId");

  // List clients from the real public.external_mcp_clients table. ownerId
  // narrows the result to one owner; admin/sysadmin can list all.
  const { rows } = ownerId
    ? await query<{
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
        [ownerId],
      )
    : await query<{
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
          ORDER BY created_at DESC
          LIMIT 500`,
      );

  const clients = rows.map((r) => ({
    clientId: r.client_id,
    name: r.name,
    ownerId: r.owner_id,
    scopes: Array.isArray(r.scopes) ? (r.scopes as string[]) : [],
    toolGrants: Array.isArray(r.tool_grants) ? (r.tool_grants as string[]) : r.tool_grants === null ? null : null,
    status: r.status as "active" | "suspended" | "revoked",
    createdAt: r.created_at,
    expiresAt: r.expires_at,
    lastActivityAt: r.last_activity_at,
  }));

  return ok({ clients: clients.map(toPublicRecord) });
}

function toPublicRecord(client: {
  clientId: string;
  name: string;
  ownerId: string;
  scopes: string[];
  toolGrants?: string[] | null;
  status: string;
  createdAt: string;
  expiresAt: string | null;
  lastActivityAt: string | null;
}) {
  return {
    id: client.clientId,
    clientId: client.clientId,
    name: client.name,
    ownerId: client.ownerId,
    scopes: client.scopes,
    toolGrants: client.toolGrants ?? null,
    status: client.status,
    createdAt: client.createdAt,
    expiresAt: client.expiresAt ?? "",
    lastActivityAt: client.lastActivityAt,
    lastUsed: client.lastActivityAt ?? "—",
    // secretHash is NEVER exposed.
  };
}

// ── POST: register a client ──────────────────────────────────────────────────

async function handlePost(
  req: NextRequest,
  ctx: { auth: AuthContext },
): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_JSON", "Request body must be valid JSON", 400);
  }

  const { name, ownerId, redirectUris, scopes, expiresAt, toolGrants } = body as {
    name?: string;
    ownerId?: string;
    redirectUris?: string[];
    scopes?: string[];
    expiresAt?: string;
    toolGrants?: string[] | null;
  };

  if (!name || !ownerId || !redirectUris?.length || !scopes?.length) {
    return fail(
      "MISSING_FIELDS",
      "name, ownerId, redirectUris (non-empty), and scopes (non-empty) are required",
      400,
    );
  }

  try {
    const result = await registerExternalClient({
      name,
      ownerId,
      redirectUris,
      scopes,
      createdByRole: ctx.auth.role,
      expiresAt: expiresAt ?? null,
      toolGrants: toolGrants ?? null,
    });

    // Return the client record + the ONE-TIME plaintext secret.
    return ok(
      {
        client: toPublicRecord(result.client),
        clientSecret: result.clientSecret, // returned ONCE, never stored
        warning: "Store this secret securely. It will not be retrievable again.",
      },
      201,
    );
  } catch (err) {
    return fail(
      "REGISTRATION_FAILED",
      err instanceof Error ? err.message : "Client registration failed",
      400,
    );
  }
}

// ── PATCH: suspend/revoke/reactivate a client ────────────────────────────────

async function handlePatch(
  req: NextRequest,
  ctx: { auth: AuthContext },
): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_JSON", "Request body must be valid JSON", 400);
  }

  const { clientId, action, reason, toolGrants } = body as {
    clientId?: string;
    action?: "suspend" | "revoke" | "reactivate" | "update_grants";
    reason?: string;
    toolGrants?: string[] | null;
  };

  if (!clientId || !action) {
    return fail("MISSING_FIELDS", "clientId and action are required", 400);
  }
  if (action !== "update_grants" && !reason) {
    return fail("MISSING_FIELDS", "reason is required for this action", 400);
  }
  if (action === "update_grants" && toolGrants === undefined) {
    return fail("MISSING_FIELDS", "toolGrants is required for update_grants", 400);
  }

  const actionReason = action === "update_grants" ? "tool grants updated" : reason ?? "admin action";
  const client = await getExternalClient(clientId);
  if (!client) {
    return fail("CLIENT_NOT_FOUND", `Unknown client: ${clientId}`, 404);
  }

  try {
    if (action === "suspend") {
      await suspendExternalClient(clientId, actionReason, ctx.auth.userId);
    } else if (action === "revoke") {
      await revokeExternalClient(clientId, actionReason, ctx.auth.userId);
      recordMcpRevocation({ scope: "client" });
    } else if (action === "reactivate") {
      await reactivateExternalClient(clientId, actionReason, ctx.auth.userId);
    } else if (action === "update_grants") {
      await setExternalClientToolGrants(
        clientId,
        toolGrants ?? null,
        ctx.auth.userId,
      );
    } else {
      return fail("INVALID_ACTION", `Unknown action: ${action}`, 400);
    }

    const updated = await getExternalClient(clientId);
    return ok({
      client: updated ? toPublicRecord(updated) : null,
      action,
      message: `Client ${action}d successfully`,
    });
  } catch (err) {
    return fail(
      "ACTION_FAILED",
      err instanceof Error ? err.message : `Client ${action} failed`,
      400,
    );
  }
}

// ── Route exports (auth-enforced) ────────────────────────────────────────────
// Reads: withAuthorization (admin/sysadmin via /api/admin/* default).
// Writes: withAdminMutation (authN + admin/sysadmin role + CSRF + rate-limit).
// CSRF matters here: these are session-cookie admin endpoints, so a state-
// changing verb must be mutation-guarded (closes the csrf-coverage gate gap).

export const GET = withAuthorization(handleGet);
export const POST = withAdminMutation(handlePost);
export const PATCH = withAdminMutation(handlePatch);