# CEJOS Student MCP Transport Compatibility

HTTP and STDIO use the same registry, schemas, authorization policy, handlers, response filter, and DLP. STDIO requires `CEJOS_MCP_CLIENT_ID` and fails closed when missing/inactive. No transport-specific authorization bypass.