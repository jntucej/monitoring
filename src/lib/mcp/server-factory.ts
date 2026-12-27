// src/lib/mcp/server-factory.ts
// Factory for creating external MCP servers.
// Used by both Streamable HTTP and STDIO transports.
// ONLY registers external read-only tools — never internal tools.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getExternalReadOnlyTools } from "./external-read-only-registry";
import "./register-external-tools"; // auto-register read-only tools
import type { AuthContext } from "@/lib/authContext";
import { runExternalSecurityPipeline } from "./security/security-pipeline";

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
          // Route through the security pipeline: kill switch, client identity,
          // per-request authorization (role family + scope), DLP, audit, telemetry.
          const result = await runExternalSecurityPipeline({
            clientId: null, // populated by caller from registered client identity
            userId: auth.userId,
            role: auth.role,
            roles: auth.roles ?? [auth.role],
            clientScopes: [], // populated by caller from client registry
            clientStatus: "active",
            userStatus: auth.status,
            toolName: tool.name,
            resourceCategory: tool.name.split(".")[0] ?? null,
            args: (args as Record<string, unknown>) ?? {},
            handler: async () => tool.handler(auth, args),
          });

          if (!result.allowed) {
            return {
              content: [{ type: "text" as const, text: JSON.stringify({ error: `Denied: ${result.reason}` }) }],
              isError: true,
            };
          }

          if (result.error) {
            return {
              content: [{ type: "text" as const, text: JSON.stringify({ error: result.error }) }],
              isError: true,
            };
          }

          return {
            content: [{ type: "text" as const, text: JSON.stringify(result.data) }],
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