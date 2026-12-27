# ARCHITECTURE.md

## System Architecture & Component Design

Twiggy Genie is engineered as a secure, production-grade, multi-client conversational commerce platform. The architecture strictly separates the client interfaces, the standardized Model Context Protocol (MCP) server layer, the secure commerce API, business validation logic, and the persistent relational database.

---

## 1. End-to-End Request Flow & Component Topology

```
[User / External Client]      [Genie AI Web App]      [Claude Desktop / Cursor]
           |                            |                         |
           +----------------------------+-------------------------+
                                        |
                        HTTPS + Bearer Authentication / Stdio
                                        v
                            [ Twiggy MCP Server ]
                                (8 Core Tools)
                                        |
                        Typed MCP Tool Calls (JSON Schema)
                                        v
                            [ Twiggy Commerce API ]
                                (Express.js REST API)
                                        |
                          Business Logic & Safety Validation
                         (Dietary, Allergen & Budget Guards)
                                        |
                                        v
                             [ PostgreSQL Database ]
                    (Relational Data, RLS & Secure Audit Logs)
```

---

## 2. Architectural Principles & Enforcement

1. **Single Source of Truth for Commerce**:
   - Both external MCP clients (Cursor, Claude Desktop, MCP Inspector) and the internal Genie AI Web Application interact with the exact same underlying commerce backend via typed MCP tools.
   - There is zero duplicated business logic; all cart management, dietary filtering, order calculation, and checkout confirmation flow through standardized endpoints.

2. **Zero Direct LLM Database Access**:
   - The LLM and AI agent have zero direct connectivity to PostgreSQL.
   - All interactions occur strictly through typed, validated MCP tool definitions with explicit input schemas and structured JSON outputs.

3. **Security & Prompt Injection Hardening**:
   - Restaurant descriptions and user inputs are strictly sanitized.
   - State-modifying actions (such as `place_order`) require explicit user confirmation (`confirmed: true`), preventing autonomous execution of financial transactions by the AI agent.
   - User isolation is enforced via authenticated `x-user-id` headers and profile-based dietary constraints.
