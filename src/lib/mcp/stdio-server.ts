// src/lib/mcp/stdio-server.ts
// STDIO transport for trusted local MCP integrations.
// Run via: npx tsx src/lib/mcp/stdio-server.ts
//
// SECURITY: STDIO is only for explicitly trusted local integrations.
// It uses the same external read-only registry — no internal tools.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createExternalMcpServer } from "./server-factory";
import {
  getExternalClient,
  verifyClientSecret,
} from "./security/client-registry";
import type { AuthContext } from "@/lib/authContext";

// For STDIO, auth must be provided via environment or config.
// FAIL CLOSED if no auth context or no active client identity can be resolved.
async function resolveStdioAuth(): Promise<AuthContext | null> {
  const token = process.env.CEJOS_MCP_TOKEN;
  if (!token) return null;
  try {
    const { createAuthContext } = await import("@/lib/authContext");
    return await createAuthContext(token);
  } catch {
    return null;
  }
}

async function resolveStdioClient(): Promise<{
  clientId: string;
  clientScopes: string[];
  clientStatus: "active" | "suspended" | "revoked";
} | null> {
  const clientId = process.env.CEJOS_MCP_CLIENT_ID?.trim();
  if (!clientId) return null;

  const client = await getExternalClient(clientId);
  if (!client || client.status !== "active") return null;

  const secret = process.env.CEJOS_MCP_CLIENT_SECRET;
  if (secret && !(await verifyClientSecret(clientId, secret))) return null;

  return {
    clientId: client.clientId,
    clientScopes: client.scopes,
    clientStatus: client.status,
  };
}

async function main() {
  const [auth, client] = await Promise.all([
    resolveStdioAuth(),
    resolveStdioClient(),
  ]);
  if (!auth) {
    console.error(
      "STDIO MCP: No valid auth context. Set CEJOS_MCP_TOKEN env var.",
    );
    process.exit(1);
  }
  if (!client) {
    console.error(
      "STDIO MCP: No active client identity. Set CEJOS_MCP_CLIENT_ID (and CEJOS_MCP_CLIENT_SECRET if required) to an active registered client.",
    );
    process.exit(1);
  }

  const server = createExternalMcpServer(auth, client);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("STDIO MCP server started (read-only).");
}

main().catch((err) => {
  console.error("STDIO MCP fatal:", err);
  process.exit(1);
});
