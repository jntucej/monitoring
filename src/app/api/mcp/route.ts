// src/app/api/mcp/route.ts
// External MCP Gateway — Streamable HTTP transport.
//
// This endpoint is the EXTERNAL read-only MCP boundary.
// It is COMPLETELY SEPARATE from the internal CEJOS floating agent.
//
// Security: only explicitly registered read-only tools are exposed.
// Write operations are denied at the registry, gateway, and service layers.

import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { NextRequest, NextResponse } from "next/server";
import { createExternalMcpServer } from "@/lib/mcp/server-factory";
import "@/lib/mcp/register-external-tools";
import { createAuthContext } from "@/lib/authContext";
import type { AuthContext } from "@/lib/authContext";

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

// ── Route handler ───────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const auth = await resolveExternalAuth(req);
  if (!auth) {
    return NextResponse.json(
      { error: "Unauthorized: valid Bearer token required" },
      { status: 401 },
    );
  }

  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
  });

  const server = createExternalMcpServer(auth);
  await server.connect(transport);

  const response = await transport.handleRequest(req, {
    authInfo: { token: "", clientId: auth.userId, scopes: [] },
  });

  return response;
}

export async function GET(req: NextRequest) {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}

export async function DELETE(req: NextRequest) {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}