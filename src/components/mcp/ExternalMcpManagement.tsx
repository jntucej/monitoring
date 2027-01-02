// src/components/mcp/ExternalMcpManagement.tsx
// Frontend component for external MCP client management.
// Static UI — connects to backend APIs for actual operations.

"use client";

import React, { useState } from "react";

interface McpClient {
  id: string;
  clientId: string;
  name: string;
  status: "active" | "suspended" | "revoked";
  scopes: string[];
  toolGrants?: string[] | null;
  expiresAt: string;
  lastUsed: string;
}

export type { McpClient };

interface ExternalMcpManagementProps {
  clients: McpClient[];
  onRevoke: (clientId: string) => void;
  onSuspend: (clientId: string) => void;
  onKillSwitch: () => void;
  killSwitchActive: boolean;
}

export function ExternalMcpManagement({
  clients,
  onRevoke,
  onSuspend,
  onKillSwitch,
  killSwitchActive,
}: ExternalMcpManagementProps) {
  const [selectedClient, setSelectedClient] = useState<string | null>(null);

  return (
    <div className="mcp-management">
      <div className="mcp-header">
        <h2>External MCP Integrations</h2>
        <button
          className={`kill-switch ${killSwitchActive ? "active" : ""}`}
          onClick={onKillSwitch}
          aria-label="Toggle external MCP kill switch"
        >
          {killSwitchActive ? "MCP DISABLED" : "Disable All External MCP"}
        </button>
      </div>

      {killSwitchActive && (
        <div className="alert alert-warning" role="alert">
          All external MCP access is currently disabled. Internal agent is unaffected.
        </div>
      )}

      <div className="mcp-clients">
        <h3>Registered Clients ({clients.length})</h3>
        <table>
          <thead>
            <tr>
              <th>Client</th>
              <th>Status</th>
              <th>Scopes</th>
              <th>Expires</th>
              <th>Last Used</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {clients.map((client) => (
              <tr key={client.id}>
                <td>{client.name}</td>
                <td>
                  <span className={`status status-${client.status}`}>{client.status}</span>
                </td>
                <td>{client.scopes.join(", ")}</td>
                <td>{client.expiresAt}</td>
                <td>{client.lastUsed}</td>
                <td>
                  {client.status === "active" && (
                    <>
                      <button onClick={() => onSuspend(client.id)}>Suspend</button>
                      <button onClick={() => onRevoke(client.id)}>Revoke</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}