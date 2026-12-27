# CEJOS Hybrid MCP Architecture

## Overview

This document describes the hybrid MCP architecture for CEJOS, implementing
two separate capability boundaries:

1. **Internal execution plane**: CEJOS-native tools (full authorized operations)
2. **External read-only MCP plane**: Separate allowlisted MCP interface (read-only only)

## Architecture

```
CEJOS USERS
    |
EXISTING CEJOS UI
    |
EXISTING FLOATING AGENT (internal, CEJOS-native tool calling)
    |
CEJOS INTERNAL ORCHESTRATOR
    |
IDENTITY / ROLE / CONTEXT RESOLVER
    |
INTERNAL TOOL REGISTRY (src/lib/agent/toolGateway.ts)
    |
DOMAIN SERVICES → AUTHORIZATION → DATABASE/RLS

EXTERNAL MCP CLIENTS (separate boundary)
    |
    | Streamable HTTP (remote) or STDIO (trusted local)
    |
EXTERNAL MCP GATEWAY (src/app/api/mcp/route.ts)
    |
AUTHENTICATION / TOKEN VALIDATION (createAuthContext)
    |
EXTERNAL READ-ONLY POLICY ENFORCEMENT
    |
READ-ONLY CAPABILITY ALLOWLIST (src/lib/mcp/external-read-only-registry.ts)
    |
READ-ONLY DOMAIN SERVICE ADAPTERS
    |
CEJOS AUTHORIZATION / RLS / SAFE QUERIES
    |
DATABASE / APPROVED READ SOURCES
```

## Key Files

| File | Purpose |
|------|---------|
| `src/lib/mcp/external-read-only-registry.ts` | Separate registry for external read-only tools (DENY by default) |
| `src/lib/mcp/server-factory.ts` | Factory creating MCP servers with only read-only tools |
| `src/lib/mcp/stdio-server.ts` | STDIO transport for trusted local integrations |
| `src/app/api/mcp/route.ts` | Streamable HTTP MCP endpoint (Next.js route) |
| `tests/unit/external-mcp-readonly.test.ts` | Tests for read-only enforcement |

## Security Boundaries

### Internal vs External
- Internal floating agent uses CEJOS-native tool calling (full operations)
- External MCP uses a COMPLETELY SEPARATE registry
- No internal tool is ever exposed through MCP
- Default for unclassified tools: DENY

### Read-Only Enforcement (5 layers)
1. **Registry**: Only explicitly approved read-only tools registered
2. **Gateway**: Rejects unapproved tool names, write operations, arbitrary invocation
3. **Domain adapter**: Uses dedicated read-only service methods
4. **Database**: Existing RLS policies enforced
5. **Response serialization**: Explicit field selection, no sensitive data

### Denied Prefixes
Any tool name starting with these prefixes is rejected:
`create_`, `update_`, `delete_`, `submit_`, `approve_`, `reject_`,
`send_`, `notify_`, `execute_`, `trigger_`, `upload_`, `assign_`,
`change_role_`, `manage_permission_`, `run_sql`, `execute_query`,
`invoke_internal_tool`, `prepare_`, `validate_`, `confirm_`

### Naming Convention
External read-only tools must match: `domain.get_resource` (e.g., `academic.get_my_profile`)

## Transport

- **Streamable HTTP**: Remote MCP connections via `src/app/api/mcp/route.ts`
- **STDIO**: Trusted local integrations via `src/lib/mcp/stdio-server.ts`
- **Internal**: Floating agent uses existing CEJOS-native tool calling (not MCP)

## Authentication
- External MCP uses CEJOS auth tokens (Bearer token)
- Token validated via `createAuthContext()` (server-side, fail-closed)
- Identity, roles, assignments resolved from authenticated context
- Client-supplied identity/role claims are never trusted

## Production Isolation
- Development-only implementation
- No production configuration, data, or credentials touched
- All tests use mocks and existing offline infrastructure
