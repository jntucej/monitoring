// src/lib/mcp/server-factory.ts
// Factory for creating external MCP servers.
// Used by both Streamable HTTP and STDIO transports.
// ONLY registers external read-only tools — never internal tools.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getExternalReadOnlyTools } from "./external-read-only-registry";
import "./register-external-tools"; // auto-register read-only tools
import type { AuthContext } from "@/lib/authContext";
import { runExternalSecurityPipeline } from "./security/security-pipeline";
import { authorizeExternalRequest } from "./security/request-authorization";
import { isExternalMcpDisabled } from "./security/client-registry";

/**
 * External client context resolved by the caller (route) from the registered
 * client registry. When absent (no client identity), the pipeline fails
 * CLOSED — every tool invocation is denied with "missing_client_identity".
 * This is the secure default: an external MCP server created without a
 * resolved client identity cannot be used to invoke any tool.
 */
export interface ExternalMcpClientContext {
  clientId: string;
  clientScopes: string[];
  clientToolGrants?: string[] | null;
  clientStatus: "active" | "suspended" | "revoked";
}

export function createExternalMcpServer(
  auth: AuthContext,
  clientContext?: ExternalMcpClientContext | null,
): McpServer {
  const server = new McpServer({
    name: "cejOS-external-mcp",
    version: "1.0.0",
  });

  for (const tool of getExternalReadOnlyTools()) {
    const enabled = clientContext
      ? authorizeExternalRequest({
          userId: auth.userId,
          role: auth.role,
          roles: auth.roles ?? [auth.role],
          departmentId: auth.departmentId ?? null,
          clientId: clientContext.clientId,
          clientScopes: clientContext.clientScopes,
          clientToolGrants: clientContext.clientToolGrants,
          clientStatus: clientContext.clientStatus,
          userStatus: auth.status,
          toolName: tool.name,
          resourceCategory: null,
          externalMcpDisabled: isExternalMcpDisabled(),
        }).allowed
      : false;

    const registered = server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
        },
      } as unknown as Parameters<typeof server.registerTool>[1],
      async (args: unknown) => {
        try {
          // Route through the security pipeline: kill switch, client identity,
          // per-request authorization (role family + scope), DLP, audit, telemetry.
          // clientContext is resolved by the route from the registered-client
          // registry; when null the pipeline denies with missing_client_identity.
          const result = await runExternalSecurityPipeline({
            clientId: clientContext?.clientId ?? null,
            userId: auth.userId,
            role: auth.role,
            roles: auth.roles ?? [auth.role],
            clientScopes: clientContext?.clientScopes ?? [],
            clientToolGrants: clientContext?.clientToolGrants,
            // Deny-safe default: when no client context is supplied, the status
            // defaults to "revoked" so the request is denied. (In practice the
            // null clientId above already denies with missing_client_identity
            // before status is checked, but this must never fail open.)
            clientStatus: clientContext?.clientStatus ?? "revoked",
            userStatus: auth.status,
            toolName: tool.name,
            resourceCategory: tool.name.split(".")[0] ?? null,
            args: (args as Record<string, unknown>) ?? {},
            handler: async () => tool.handler(auth, args),
          });

          if (!result.allowed) {
            return {
              content: [
                {
                  type: "text" as const,
                  text: JSON.stringify({ error: `Denied: ${result.reason}` }),
                },
              ],
              isError: true,
            };
          }

          if (result.error) {
            return {
              content: [
                {
                  type: "text" as const,
                  text: JSON.stringify({ error: result.error }),
                },
              ],
              isError: true,
            };
          }

          return {
            content: [
              { type: "text" as const, text: JSON.stringify(result.data) },
            ],
          };
        } catch (err) {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: err instanceof Error ? err.message : "Unknown error",
                }),
              },
            ],
            isError: true,
          };
        }
      },
    );

    if (!enabled) registered.disable();
  }

  return server;
}
