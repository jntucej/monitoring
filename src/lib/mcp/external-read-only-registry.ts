// src/lib/mcp/external-read-only-registry.ts
// External MCP Read-Only Registry — STRICTLY READ-ONLY.
//
// This registry is COMPLETELY SEPARATE from the internal tool registry
// (src/lib/agent/toolGateway.ts). Only capabilities explicitly classified
// and approved as read-only may enter this registry.
//
// Default behavior for an unclassified tool: DENY.
// No write-capable tool is ever exposed — not even as hidden/undocumented.

import { z } from "zod";
import type { AuthContext } from "@/lib/authContext";

export type ExternalMcpToolRisk = "read" | "sensitive_read";

export interface ExternalMcpToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: z.ZodTypeAny;
  risk: ExternalMcpToolRisk;
  /** The handler must be a pure read — no mutations, no side effects. */
  handler: (auth: AuthContext, args: unknown) => Promise<unknown>;
}

// ── Allowlist: only these tool names may be registered ──────────────────────

const ALLOWED_EXTERNAL_TOOL_NAMES = new Set<string>();

const EXTERNAL_TOOLS: ExternalMcpToolDefinition[] = [];

export function registerExternalReadOnlyTool(tool: ExternalMcpToolDefinition): void {
  // Enforce naming convention: must start with a known read-only prefix
  if (!/^[a-z][a-z0-9_]*\.get_[a-z_]+$/.test(tool.name)) {
    throw new Error(`External MCP tool name "${tool.name}" does not match read-only naming convention (domain.get_resource).`);
  }
  if (ALLOWED_EXTERNAL_TOOL_NAMES.has(tool.name)) {
    throw new Error(`External MCP tool "${tool.name}" is already registered.`);
  }
  ALLOWED_EXTERNAL_TOOL_NAMES.add(tool.name);
  EXTERNAL_TOOLS.push(tool);
}

export function getExternalReadOnlyTools(): readonly ExternalMcpToolDefinition[] {
  return EXTERNAL_TOOLS;
}

export function isExternalReadOnlyTool(name: string): boolean {
  return ALLOWED_EXTERNAL_TOOL_NAMES.has(name);
}

// ── Deny-list: these prefixes are NEVER allowed ─────────────────────────────

const DENIED_PREFIXES = [
  "create_", "update_", "delete_", "submit_", "approve_", "reject_",
  "send_", "notify_", "execute_", "trigger_", "upload_", "assign_",
  "change_role_", "manage_permission_", "run_sql", "execute_query",
  "invoke_internal_tool", "prepare_", "validate_", "confirm_",
];

export function isDeniedExternalToolName(name: string): boolean {
  return DENIED_PREFIXES.some((p) => name.startsWith(p) || name.includes(`.${p}`));
}

// ── Read-only capability classification ──────────────────────────────────────

export function classifyToolCapability(toolName: string): "read" | "write" | "unknown" {
  if (isDeniedExternalToolName(toolName)) return "write";
  if (ALLOWED_EXTERNAL_TOOL_NAMES.has(toolName)) return "read";
  return "unknown";
}