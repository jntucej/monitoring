# Personal MCP Connections

## User-facing flow

1. Open `/profile` → personal profile.
2. Use the **AI & MCP Connections** card → `/profile/mcp`.
3. Create a connection with a name, redirect URI, and optional tool grants.
4. The plaintext client secret is shown once; rotate it if leaked.
5. Copy the JSON or environment configuration into your AI client.
6. Revoke the connection to cut access immediately.

## Available self-service API

- `GET /api/profile/mcp/clients` — list this user's clients and allowed scopes.
- `POST /api/profile/mcp/clients` — create a client.
- `PATCH /api/profile/mcp/clients/:clientId` — actions: `rename`, `revoke`, `suspend`, `reactivate`, `rotate_secret`, `update_grants`.
- `DELETE /api/profile/mcp/clients/:clientId` — revoke and disconnect.
- `GET /api/profile/mcp/tools` — tools available to the caller.
- `GET /api/profile/mcp/config?clientId=...` — copyable MCP configuration and env vars.
- `GET /api/profile/mcp/usage?clientId=...` — recent audit records for this user/client.

## OAuth 2.1

- `/.well-known/oauth-protected-resource`
- `/.well-known/oauth-authorization-server`
- `POST /api/oauth/register`
- `GET /api/oauth/authorize` (requires an authenticated browser session; issues an authorization code + PKCE)
- `POST /api/oauth/token` (authorization code / refresh_token exchange)
- `POST /api/oauth/revoke`

OAuth access tokens are short-lived MCP JWTs signed with `MCP_OAUTH_SECRET`, audience `cejos-mcp`, and issuer `MCP_OAUTH_ISSUER` (default `https://cejos.example.com`). The MCP gateway accepts them in place of a Supabase bearer token and resolves the current user and role from `public.users`.

Migration: `database/migrations/20290119000001_external_mcp_oauth.sql`.

## Security rules

- Clients are scoped to the authenticated user's `owner_id`.
- Requested scopes are intersected with the role's allowed scopes.
- Requested tool grants must be available to the caller's role.
- Reads only; write actions are denied by the external read-only registry.
- Credential rotation invalidates the previous secret.
- Global kill switch and client status still apply.