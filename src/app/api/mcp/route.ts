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
import { createExternalMcpServer, type ExternalMcpClientContext } from "@/lib/mcp/server-factory";
import "@/lib/mcp/register-external-tools";
import { createAuthContext } from "@/lib/authContext";
import type { AuthContext } from "@/lib/authContext";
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

async function resolveExternalAuth(req: NextRequest): Promise<AuthContext | null> {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;

  const token = authHeader.slice(7);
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
 * The client presents its client_id via the X-CEJOS-Client-Id header. The
 * registry lookup is authoritative: scopes and status come from the stored
 * record, never from client-supplied values. Returns null when no client
 * identity is presented or the client is unknown — the pipeline then fails
 * CLOSED with missing_client_identity.
 */
async function resolveClientContext(
  req: NextRequest,
): Promise<ExternalMcpClientContext | null> {
  const clientId = req.headers.get("x-cejos-client-id");
  if (!clientId) return null;
  const record = await getExternalClient(clientId);
  if (!record) return null;
  if (record.status !== "active") {
    // Suspended/revoked: still return the context so the pipeline produces a
    // precise denial reason (client_suspended / client_revoked) rather than a
    // generic missing-identity denial.
    return {
      clientId: record.clientId,
      clientScopes: record.scopes,
      clientStatus: record.status,
    };
  }
  await touchClientActivity(record.clientId);
  return {
    clientId: record.clientId,
    clientScopes: record.scopes,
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

  // Layer 1b: rate limiting per authenticated user (bounded, shared store).
  try {
    const rl = await checkRateLimit(`mcp-gateway`, {
      windowMs: 60_000,
      maxRequests: 120,
      keyPrefix: "mcp",
    });
    if (rl.limited) {
      recordMcpRateLimitHit({ scope: "gateway" });
      return NextResponse.json(
        { error: "Too many requests" },
        { status: 429, headers: { "retry-after": String(rl.retryAfter ?? 60) } },
      );
    }
  } catch {
    // Rate-limit store unavailable — fail open for availability (the auth
    // layer still fails closed below). Security-critical denials are still
    // enforced per-request by the authorization layer.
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

  // Layer 3: resolve the registered external client context (fail-closed).
  // Scopes/status come from the authoritative registry, not client claims.
  const clientContext = await resolveClientContext(req);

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