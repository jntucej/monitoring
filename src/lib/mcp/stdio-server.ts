// src/lib/mcp/stdio-server.ts
// STDIO transport for trusted local MCP integrations.
// Run via: npx tsx src/lib/mcp/stdio-server.ts
//
// SECURITY: STDIO is only for explicitly trusted local integrations.
// It uses the same external read-only registry — no internal tools.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createExternalMcpServer } from "./server-factory";
import type { AuthContext } from "@/lib/authContext";

// For STDIO, auth must be provided via environment or config.
// FAIL CLOSED if no auth context can be resolved.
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

async function main() {
  const auth = await resolveStdioAuth();
  if (!auth) {
    console.error("STDIO MCP: No valid auth context. Set CEJOS_MCP_TOKEN env var.");
    process.exit(1);
  }

  const server = createExternalMcpServer(auth);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("STDIO MCP server started (read-only).");
}

main().catch((err) => {
  console.error("STDIO MCP fatal:", err);
  process.exit(1);
});