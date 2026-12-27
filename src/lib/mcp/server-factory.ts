// src/lib/mcp/server-factory.ts
// Factory for creating external MCP servers.
// Used by both Streamable HTTP and STDIO transports.
// ONLY registers external read-only tools — never internal tools.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getExternalReadOnlyTools } from "./external-read-only-registry";
import "./register-external-tools"; // auto-register read-only tools
import type { AuthContext } from "@/lib/authContext";

export function createExternalMcpServer(auth: AuthContext): McpServer {
  const server = new McpServer({
    name: "cejOS-external-mcp",
    version: "1.0.0",
  });

  for (const tool of getExternalReadOnlyTools()) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: z.object({}).passthrough(),
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
      },
      async (args: unknown) => {
        try {
          const result = await tool.handler(auth, args);
          return {
            content: [{ type: "text" as const, text: JSON.stringify(result) }],
          };
        } catch (err) {
          return {
            content: [{ type: "text" as const, text: JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }) }],
            isError: true,
          };
        }
      },
    );
  }

  return server;
}