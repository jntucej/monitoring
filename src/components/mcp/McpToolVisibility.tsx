// src/components/mcp/McpToolVisibility.tsx
// Displays available external MCP tools and their data-access categories.

"use client";

import React from "react";

interface McpTool {
  name: string;
  title: string;
  description: string;
  risk: "read" | "sensitive_read";
  domain: string;
}

export type { McpTool };

interface McpToolVisibilityProps {
  tools: McpTool[];
  roleContext: {
    activeRoles: string[];
    assignments: string[];
    authorizedDepartments: string[];
  };
}

export function McpToolVisibility({ tools, roleContext }: McpToolVisibilityProps) {
  const domains = [...new Set(tools.map((t) => t.name.split(".")[0]))];

  return (
    <div className="mcp-tool-visibility">
      <div className="role-context">
        <h3>Your Access Context</h3>
        <p><strong>Active Roles:</strong> {roleContext.activeRoles.join(", ")}</p>
        <p><strong>Assignments:</strong> {roleContext.assignments.join(", ")}</p>
        <p><strong>Authorized Departments:</strong> {roleContext.authorizedDepartments.join(", ")}</p>
      </div>

      <div className="tool-list">
        <h3>Available Read-Only Tools ({tools.length})</h3>
        {domains.map((domain) => (
          <div key={domain} className="tool-domain">
            <h4>{domain.charAt(0).toUpperCase() + domain.slice(1)}</h4>
            <ul>
              {tools
                .filter((t) => t.name.startsWith(domain + "."))
                .map((tool) => (
                  <li key={tool.name}>
                    <code>{tool.name}</code>
                    <span className="tool-title">{tool.title}</span>
                    <span className={`risk-badge risk-${tool.risk}`}>{tool.risk}</span>
                    <p className="tool-desc">{tool.description}</p>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}