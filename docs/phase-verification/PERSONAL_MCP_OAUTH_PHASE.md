# Phase verification — CEJOS Personal MCP management (OAuth 2.1)

## Phase identification
CEJOS Personal MCP Management Plane, user self-service connections, OAuth 2.1 PKCE, dynamic tool discovery, read-only enforcement, usage/events, agent preferences.

## Baseline
- Baseline commit: `9203deff4` (before this phase work).
- Branch: `main`.
- Working tree contained unrelated prior changes; preserved.

## Requirements ledger (atomic)
- OWN-001..OWN-007: client ownership and isolation.
- OAUTH-001..OAUTH-011: OAuth security.
- TOOL-001..TOOL-007: dynamic tool authorization.
- RO-001..RO-010: strict read-only enforcement.
- UI-001..UI-010: management UI.
- OPS-001..OPS-008: resilience/operational security.

## Implementation performed
- Added OAuth tables/migration (`database/migrations/20290119000001_external_mcp_oauth.sql`).
- OAuth endpoints: `/api/oauth/authorize`, `/api/oauth/token`, `/api/oauth/register`, `/api/oauth/revoke`, `/api/oauth/.well-known/*`.
- MCP server token validation supports OAuth access tokens and revocation checks (`src/app/api/mcp/route.ts`).
- Management APIs under `/api/me/mcp/*` and `/api/me/agent/preferences`.
- Eligible external tools are exposed via `enabled:false` gating (`src/lib/mcp/server-factory.ts`).
- Tool authorization policy preserves student-only boundaries (`src/lib/mcp/security/request-authorization.ts`).
- UI at `/profile/mcp` plus route redirect at `/my/ai-mcp`.

## Verification results
- `npx tsc --noEmit`: PASS.
- `npx vitest run tests/unit/oauth.test.ts tests/unit/external-security-pipeline-integration.test.ts tests/unit/external-threat-wiring.test.ts`: PASS (OAuth 5; external integration 6; threat 3).
- `npx vitest run tests/unit/external-*.test.ts tests/unit/oauth.test.ts`: PASS
  (155 tests, 14 files).
- OAuth wrong-key, wrong-audience, wrong-issuer, form body parsing: tested.
- Tool eligibility gating: tested through `_registeredTools.enabled`.
- Ownership isolation: route-level `owner_id` scoping and `ensureOwnedClient`; not covered by dedicated automated tests in this phase.

## Known gaps
- Dedicated acceptance tests for OWN/OAUTH/TOOL/RO/UI/OPS IDs are not all implemented as automated tests.
- `/api/me/mcp/connections/[id]` update/delete not fully implemented (client-level revoke/rotate exists).
- UI is delivered via `/profile/mcp` with redirect from `/my/ai-mcp`; sub-route screens are not separate.
- Independent verifier result pending at report time.

## Final status
REMEDIATION_APPLIED_PENDING_INDEPENDENT_VERIFICATION

## Post-review remediation (security review findings 1-13)
- Fixed OAuth/MCP token binding: `/api/mcp` now resolves OAuth access tokens against
  `external_mcp_oauth_tokens` + `external_mcp_oauth_clients` and rejects tokens whose
  owner or bound external client does not match. Header client IDs no longer authorize
  when they differ from the token binding.
- Fixed OAuth scope namespace: register/authorize/token use role-allowed tool scopes
  (`academic:read`, `faculty:read`, `student:academic:read`, `profile:read`) instead
  of `mcp:read`; discovery metadata advertises tool scopes and the configured issuer.
- Fixed client hydration overwrite: OAuth authorize/token no longer re-hydrate
  or overwrite an existing external client's status, grants, expiry, secret, or
  name; they validate the authoritative row and refuse revoked/suspended/expired clients.
- Fixed authorize/token code flow: PKCE is verified before consuming the code, with a
  timing-safe comparison; refresh refreshes only usable external clients and uses the
  external client ID in reuse audit events.
- Added grant validation on PATCH/update_grants, status checks on rotate, and OAuth
  token/code revocation on external revoke/suspend/delete.
- Added strict boolean validation for agent preferences.
- Aligned the self-service connection registration response to include the generated
  client secret, matching the profile management endpoint.
- Added refresh-token family tracking (`family_id`) so reuse revokes only that
  token family rather than every token for the owner/client.
- Added confidential OAuth client support (`client_secret_basic`): registration
  can return a client secret, stores only its SHA-256 hash, and token exchange
  authenticates the client before issuing tokens.
- Added Basic client-credential parsing and constant-time secret verification.
- Added dedicated unit coverage for Basic parsing, secret verification, redirect
  URI validation, and role-to-tool-scope mapping.
- Restricted the default OAuth signing secret to development/test; production requires
  `MCP_OAUTH_SECRET`.
- Added unit coverage for redirect URI validation and role-to-tool-scope mapping.

## Verification after remediation
- `npx tsc --noEmit`: PASS.
- `npx vitest run tests/unit/external-*.test.ts tests/unit/oauth.test.ts`: PASS
  (153 tests, 14 files).
- `npm run test:unit`: PASS (60 tests, 0 failed).
- `bash scripts/check-security.sh`: PASS.
- `bash scripts/check-migrations.sh`: still reports the pre-existing duplicate
  `20261224000001` migration version; not introduced by this phase.