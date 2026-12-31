// src/app/admin/external-mcp/page.tsx
// /admin/external-mcp — External MCP client management and tool visibility
//
// RESTRICTED: admin and sysadmin only. Protected by AuthGuard (client-side)
// and API-level authorization (server-side). External MCP tools are read-only.
//
// This page does NOT expose internal operational tools. It only shows
// the external read-only MCP surface for management and audit purposes.

"use client";

import { AuthGuard } from "@/components/shared/AuthGuard";
import { ExternalMcpManagement, type McpClient } from "@/components/mcp/ExternalMcpManagement";
import { McpToolVisibility, type McpTool } from "@/components/mcp/McpToolVisibility";

interface RoleContext {
  activeRoles: string[];
  assignments: string[];
  authorizedDepartments: string[];
}
import { useApiResource } from "@/hooks/useApiResource";

export default function ExternalMcpAdminPage() {
  const { data: clientsRes } = useApiResource<{ data?: { clients?: McpClient[] }; clients?: McpClient[] }>(
    "/api/admin/external-mcp/clients",
  );
  const { data: toolsRes } = useApiResource<{ tools?: McpTool[]; data?: { tools?: McpTool[] } }>(
    "/api/admin/external-mcp/tools",
  );
  const { data: roleContextRes } = useApiResource<{ data?: RoleContext } & Partial<RoleContext>>(
    "/api/admin/external-mcp/context",
  );

  const clients = clientsRes?.data?.clients ?? clientsRes?.clients ?? [];
  const tools = toolsRes?.data?.tools ?? toolsRes?.tools ?? [];
  const rawContext = roleContextRes?.data ?? roleContextRes;
  const roleContext: RoleContext = {
    activeRoles: rawContext?.activeRoles ?? [],
    assignments: rawContext?.assignments ?? [],
    authorizedDepartments: rawContext?.authorizedDepartments ?? [],
  };

  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"]}>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 space-y-8">
        <h1 className="text-2xl font-bold">External MCP Management</h1>
        <p className="text-muted-foreground">
          Manage external MCP client connections, view available read-only tools,
          and monitor access. External MCP is strictly read-only — no write operations.
        </p>

        <ExternalMcpManagement
          clients={clients}
          onRevoke={async (id) => {
            await fetch(`/api/admin/external-mcp/clients/${id}/revoke`, { method: "POST" });
          }}
          onSuspend={async (id) => {
            await fetch(`/api/admin/external-mcp/clients/${id}/suspend`, { method: "POST" });
          }}
          onKillSwitch={async () => {
            await fetch("/api/admin/external-mcp/kill-switch", { method: "POST" });
          }}
          killSwitchActive={false}
        />

        <McpToolVisibility tools={tools} roleContext={roleContext} />
      </div>
    </AuthGuard>
  );
}