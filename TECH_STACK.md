# TECH_STACK.md

## Recommended Technology Stack & Architecture Alignment

Twiggy Genie adheres to a production-grade technology stack ensuring high performance, strict type safety, robust tool execution, and enterprise-grade security.

---

### 1. Frontend Layer
- **Framework**: Next.js (App Router) with React and TypeScript.
- **Styling**: Tailwind CSS for responsive utility-first design.
- **Components**: shadcn/ui accessible primitive components.
- **Icons**: Lucide React icons.
- **Deployment**: Vercel.

### 2. Backend & API Layer
- **Language**: Python 3.12+ with FastAPI.
- **Validation**: Pydantic v2 for strict request/response data validation.
- **ORM & Migrations**: SQLAlchemy (Async) + Alembic for database schema versioning.
- **Server Deployment**: Render / Railway.

### 3. Database Layer
- **DBMS**: PostgreSQL.
- **Hosting / Provider**: Supabase or Neon.
- **Features**: Row Level Security (RLS), connection pooling, and secure audit logging.

### 4. AI & Model Layer
- **LLM Provider**: Gemini / OpenRouter / Groq compatible tool-calling models.
- **Framework**: Custom or structured multi-turn agent loop supporting typed tool execution.

### 5. Model Context Protocol (MCP) Server
- **SDK**: Official MCP Python SDK (`mcp`).
- **Transport**: Streamable HTTP transport hosted at `/mcp`.
- **Security**: Bearer-token validation and per-user authorization.

### 6. Security & Authentication
- **Auth**: JSON Web Tokens (JWT) with secure password hashing (bcrypt/argon2).
- **Validation**: Bearer-token validation on all commerce and MCP endpoints.
- **Isolation**: Strict per-user session and cart authorization.

### 7. Real-Time & Streaming
- **Live Updates**: Server-Sent Events (SSE) for streaming chat responses and live order status updates.

### 8. Testing & Quality Assurance
- **Framework**: Pytest for asynchronous backend and integration testing.
- **Evaluation**: Automated intent evaluation suites testing 40 benchmark scenarios.

### 9. Environment & Secrets Management
- All secrets, database URLs, and API keys are strictly loaded via environment variables (`.env`). No hardcoded credentials.
