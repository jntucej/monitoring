// src/app/api/mcp/route.ts
// External MCP Gateway — Streamable HTTP transport.
//
// This endpoint is the EXTERNAL read-only MCP boundary.
// It is COMPLETELY SEPARATE from the internal CEJOS floating agent.
//
// Security layers enforced here (see src/lib/mcp/security/*):
//   1. Global external MCP kill switch (fail-closed, independent of tools)
//   2. Bearer-token authentication via createAuthContext (fail-closed)
//   3. External client identity + status (active/suspended/revoked)
//   4. Per-request authorization (role family + scope + tool registration)
//   5. Read-only registry (only approved read tools; writes denied)
//   6. DLP (page limits, quotas, response size, field redaction)
//   7. Hash-chained audit + security telemetry on every request
//
// Write operations are denied at the registry, gateway, and service layers.
// The internal floating agent is NEVER exposed through this endpoint.

import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { NextRequest, NextResponse } from "next/server";
import {
  createExternalMcpServer,
  type ExternalMcpClientContext,
} from "@/lib/mcp/server-factory";
import "@/lib/mcp/register-external-tools";
import { createAuthContext } from "@/lib/authContext";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import { sha256Base64Url, verifyAccessToken } from "@/lib/mcp/oauth/oauth";
import {
  isExternalMcpDisabled,
  getExternalClient,
  touchClientActivity,
} from "@/lib/mcp/security/client-registry";
import {
  recordMcpAuthFailure,
  recordMcpRequest,
  recordMcpRateLimitHit,
} from "@/lib/mcp/security/telemetry";
import { recordAuthAttempt } from "@/lib/mcp/security/threat-detection";
import { checkRateLimit } from "@/lib/rate-limit";
import { randomUUID } from "node:crypto";

// ── Authentication ───────────────────────────────────────────────────────────

type AuthenticatedExternalAuth = AuthContext & {
  boundExternalClientId?: string;
};

async function resolveExternalAuth(
  req: NextRequest,
): Promise<AuthenticatedExternalAuth | null> {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;

  const token = authHeader.slice(7);

  // OAuth 2.1 access tokens are signed CEJOS MCP JWTs. Accept them in
  // addition to Supabase access tokens so external MCP clients can use the
  // standard authorization code + PKCE flow.
  const oauth = await verifyAccessToken(token);
  if (oauth) {
    try {
      const { rows: tokenRows } = await query<{
        token_hash: string;
        owner_id: string;
      }>(
        `SELECT token_hash, owner_id
           FROM public.external_mcp_oauth_tokens
          WHERE token_hash = $1
            AND token_type = 'access'
            AND revoked_at IS NULL
            AND expires_at > now()`,
        [sha256Base64Url(token)],
      );
      if (!tokenRows.length) return null;
      if (tokenRows[0].owner_id !== oauth.sub) return null;

      const { rows } = await query<{
        id: string;
        role: string;
        status: string;
        email: string;
        department_id: string | null;
      }>(
        `SELECT id, role, status, email, department_id
           FROM public.users
          WHERE id = $1`,
        [oauth.sub],
      );
      if (!rows.length) return null;
      const row = rows[0];
      if (row.status !== "ACTIVE") return null;

      const { rows: bindingRows } = await query<{
        external_client_id: string;
        owner_id: string;
      }>(
        `SELECT oc.external_client_id, c.owner_id
           FROM public.external_mcp_oauth_clients oc
           JOIN public.external_mcp_clients c
             ON c.client_id = oc.external_client_id::uuid
          WHERE oc.client_id = $1::uuid
            AND oc.status = 'active'
            AND c.owner_id = $2::uuid
          LIMIT 1`,
        [oauth.client_id, row.id],
      );
      if (!bindingRows.length) return null;

      const roles = [row.role] as AuthContext["roles"];
      return {
        authUserId: row.id,
        userId: row.id,
        role: row.role as AuthContext["role"],
        roles,
        status: row.status as AuthContext["status"],
        email: row.email,
        departmentId: row.department_id ?? undefined,
        isAuthenticated: true,
        isActive: true,
        twoFactorEnabled: false,
        passwordMustChange: false,
        boundExternalClientId: bindingRows[0].external_client_id,
      };
    } catch {
      return null;
    }
  }

  try {
    const auth = await createAuthContext(token);
    if (!auth.role) return null;
    return auth;
  } catch {
    return null; // FAIL CLOSED
  }
}

/**
 * Resolve the external client context from the registered-client registry.
 * The client presents its client_id via the X-CEJOS-Client-Id header, or
 * OAuth access tokens bind it at authorization time. The registry lookup is
 * authoritative: scopes and status come from the stored record, never from
 * client-supplied values. Returns null when no client identity is presented or
 * the client is unknown — the pipeline then fails CLOSED with
 * missing_client_identity.
 */
async function resolveClientContext(
  req: NextRequest,
  auth: AuthenticatedExternalAuth,
): Promise<ExternalMcpClientContext | null> {
  const headerClientId = req.headers.get("x-cejos-client-id");
  const boundClientId = auth.boundExternalClientId;

  if (boundClientId) {
    // OAuth tokens are bound to the external client at authorization time.
    // Reject any header naming a different client instead of switching.
    if (headerClientId && headerClientId !== boundClientId) return null;
    const record = await getExternalClient(boundClientId);
    if (!record) return null;
    if (record.ownerId !== auth.userId) return null;
    if (record.status !== "active") {
      return {
        clientId: record.clientId,
        clientScopes: record.scopes,
        clientToolGrants: record.toolGrants ?? null,
        clientStatus: record.status,
      };
    }
    await touchClientActivity(record.clientId);
    return {
      clientId: record.clientId,
      clientScopes: record.scopes,
      clientToolGrants: record.toolGrants ?? null,
      clientStatus: record.status,
    };
  }

  // Supabase JWT path: the header client must belong to the authenticated
  // user. Without this check any authenticated user could inherit another
  // user's client scopes/grants.
  if (!headerClientId) return null;
  const record = await getExternalClient(headerClientId);
  if (!record) return null;
  if (record.ownerId !== auth.userId) return null;
  if (record.status !== "active") {
    return {
      clientId: record.clientId,
      clientScopes: record.scopes,
      clientToolGrants: record.toolGrants ?? null,
      clientStatus: record.status,
    };
  }
  await touchClientActivity(record.clientId);
  return {
    clientId: record.clientId,
    clientScopes: record.scopes,
    clientToolGrants: record.toolGrants ?? null,
    clientStatus: record.status,
  };
}

// ── Route handler ───────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const correlationId = `corr_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const startedAt = Date.now();

  // Layer 1: global external MCP kill switch — fails closed BEFORE auth.
  // This is independent of the tool registry: a compromised gateway cannot
  // bypass it through the tool surface.
  if (isExternalMcpDisabled()) {
    recordMcpRequest({ outcome: "denied", durationMs: Date.now() - startedAt });
    return NextResponse.json(
      { error: "External MCP access is currently disabled" },
      { status: 503, headers: { "x-correlation-id": correlationId } },
    );
  }

  // Layer 1b: rate limiting. Unauthenticated attempts are keyed by IP so one
  // client cannot exhaust a shared gateway quota. Authenticated traffic gets a
  // separate per-user limit after identity is resolved.
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const ipRl = await checkRateLimit(`ip:${ip}`, {
      windowMs: 60_000,
      maxRequests: 120,
      keyPrefix: "mcp",
    });
    if (ipRl.limited) {
      recordMcpRateLimitHit({ scope: "ip" });
      return NextResponse.json(
        { error: "Too many requests" },
        {
          status: 429,
          headers: { "retry-after": String(ipRl.retryAfter ?? 60) },
        },
      );
    }
  } catch {
    // Rate-limit store unavailable — fail open for the pre-auth IP check; the
    // auth and authorization layers still fail closed.
  }

  // Layer 2: Bearer-token authentication (fail-closed).
  const auth = await resolveExternalAuth(req);
  if (!auth) {
    recordMcpAuthFailure({ reason: "invalid_or_missing_token" });
    // Feed the authentication-failure event to threat detection so repeated
    // invalid-token attempts (authentication_attack / revoked_token_reuse)
    // are observable. The client id is recorded when presented so per-client
    // tracking works; otherwise the event is attributed to the gateway.
    recordAuthAttempt({
      clientId: req.headers.get("x-cejos-client-id") ?? "unknown",
      success: false,
      reason: "invalid_token",
    });
    recordMcpRequest({ outcome: "denied", durationMs: Date.now() - startedAt });
    return NextResponse.json(
      { error: "Unauthorized: valid Bearer token required" },
      { status: 401, headers: { "x-correlation-id": correlationId } },
    );
  }

  // Layer 2b: per-user rate limit (authenticated, authoritative identity).
  try {
    const userRl = await checkRateLimit(`user:${auth.userId}`, {
      windowMs: 60_000,
      maxRequests: 300,
      keyPrefix: "mcp",
    });
    if (userRl.limited) {
      recordMcpRateLimitHit({ scope: "user" });
      return NextResponse.json(
        { error: "Too many requests" },
        {
          status: 429,
          headers: { "retry-after": String(userRl.retryAfter ?? 60) },
        },
      );
    }
  } catch {
    // Fail open only for the availability check; auth/authorization still deny.
  }

  // Layer 3: resolve the registered external client context (fail-closed).
  // Scopes/status come from the authoritative registry, not client claims.
  const clientContext = await resolveClientContext(req, auth);

  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
  });

  const server = createExternalMcpServer(auth, clientContext);
  await server.connect(transport);

  const response = await transport.handleRequest(req, {
    authInfo: { token: "", clientId: auth.userId, scopes: [] },
  });

  recordMcpRequest({ outcome: "allowed", durationMs: Date.now() - startedAt });
  return response;
}

export async function GET(req: NextRequest) {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}

export async function DELETE(req: NextRequest) {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}
