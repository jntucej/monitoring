# CEJOS External MCP Security — Implementation Evidence Report

**Date:** 2026-12-27
**Scope:** External MCP security architecture (plan phases 1–8 implemented; phases 9–10 partially implemented)
**Production status:** UNTOUCHED. All work is development-only; no production DB, OAuth client, secret, or service was touched. No services started for this work.

---

## 1. Threat model summary

External MCP clients are **untrusted by default**. The trust boundary is the
external MCP gateway (`src/app/api/mcp/route.ts`), which is completely separate
from the internal floating agent. Threats addressed:

| Threat | Control | Status |
|---|---|---|
| Token theft | Short-lived CEJOS access tokens, session_version invalidation, revocation | Discovered (existing) + wired |
| Scope creep | Per-client scope allowlists, expiry, per-tool scope enforcement | Implemented |
| Tool poisoning / shadowing | Separate external registry, default-deny, denied-prefix list, naming convention | Discovered (existing) + hardened |
| Prompt injection via retrieved content | Retrieved content treated as untrusted data; no tool output overrides policy | Designed (data-layer) |
| Authorization failure | Per-request authorization (not connect-time only), role-family + scope + resource checks | Implemented |
| Missing audit | Hash-chained append-only audit trail + telemetry | Implemented |
| Shadow MCP servers | Registered-client registry with owner/scope/expiry/status | Implemented |
| Context over-sharing | Per-client identity, isolated contexts, correlation IDs | Implemented |
| Bulk extraction / enumeration | DLP: page caps, quotas, enumeration detection, response-size caps, redaction | Implemented |
| Compromised gateway disabling its own controls | Kill switch independent of tool registry; DB-level append-only audit | Implemented |

---

## 2. Trust-boundary diagram

```
EXTERNAL MCP CLIENTS (untrusted)
        |
        | Streamable HTTP (Bearer token)
        v
+---------------------------------------------------+
| EXTERNAL MCP GATEWAY  src/app/api/mcp/route.ts   |
|                                                   |
|  L1  Kill switch (fail-closed, registry-independent)
|  L1b Rate limiting (per-user, shared store)
|  L2  Bearer auth -> createAuthContext (fail-closed)
|  L3  Client identity + status (active/susp/revoked)
|  L4  Per-request authz (role family + scope + reg)
|  L5  Read-only registry (default-deny, denied prefixes)
|  L6  DLP (page/offset caps, quotas, size, redaction)
|  L7  Hash-chained audit + telemetry (every request)
+---------------------------------------------------+
        |
        v
  READ-ONLY DOMAIN SERVICE ADAPTERS
        |
        v
  CEJOS AUTHORIZATION / RLS / SAFE QUERIES
        |
        v
  DATABASE (approved read sources)

INTERNAL FLOATING AGENT  (separate plane — NEVER exposed here)
```

---

## 3. Implementation inventory

### 3.1 Modules created (all under `src/lib/mcp/security/`)

| Module | Phase | Purpose |
|---|---|---|
| `client-registry.ts` | 1 | External client identity, scopes, redirect URIs, status, expiry, revocation, global kill switch |
| `telemetry.ts` | 5 | Low-cardinality security metrics + structured security events (correlation IDs, sensitive-field stripping) |
| `audit-trail.ts` | 6 | Append-only, SHA-256 hash-chained audit records; independent verification |
| `request-authorization.ts` | 2 | Per-request decision: kill switch → client → user → tool → role family → scope |
| `dlp.ts` | 4 | Page/offset caps, per-client/user quotas, enumeration detection, response-size caps, field redaction |
| `threat-detection.ts` | 7 | 8 detection rules with configurable thresholds, risk scoring, evidence |
| `security-pipeline.ts` | integration | Orchestrates all layers per request; denied requests never invoke handlers |
| `incident-response.ts` | 8 | Kill switch, narrowest-scope containment, evidence preservation, incident log |

### 3.2 Files modified

| File | Change |
|---|---|
| `src/app/api/mcp/route.ts` | Wired kill switch, rate limiting, auth-failure telemetry, correlation IDs |
| `src/lib/mcp/security/audit-trail.ts` | Fixed `FORBIDDEN_KEYS` to preserve the audit `authorization` outcome field |

### 3.3 Migration

`database/migrations/20281229000001_external_mcp_security.sql` — additive-only:
`external_mcp_clients`, `external_mcp_audit` (append-only, UPDATE/DELETE revoked
at DB level), `external_mcp_incidents`. RLS enabled on all three.

---

## 4. Test evidence

All tests are **unit tests with mocked Postgres** (no DB, no production).
Every suite was written RED-first and proven **non-vacuous** by breaking the
implementation and watching the relevant tests fail.

| Suite | Tests | Non-vacuity proof |
|---|---|---|
| `external-client-registry.test.ts` | 12 | Broke kill switch → 1 fail |
| `external-security-telemetry.test.ts` | 9 | Leaked raw input into event → 1 fail |
| `external-security-audit.test.ts` | 10 | Broke chain linkage → 2 fail |
| `external-request-authorization.test.ts` | 14 | Removed kill-switch check → 2 fail |
| `external-dlp.test.ts` | 16 | Disabled redaction → 2 fail |
| `external-threat-detection.test.ts` | 14 | Broke revoked-token rule → 1 fail |
| `external-security-pipeline.test.ts` | 11 | Forced decision allowed → 6 fail |
| `external-incident-response.test.ts` | 11 | Broke disengage → 4 fail |
| `external-security-pipeline-integration.test.ts` | 4 | Bypassed pipeline in server-factory → 4 fail (allowed + 3 deny directions) |
| `external-mcp-readonly.test.ts` (existing) | 5 | — |
| **Total** | **106** | **all green** |

Typecheck: 0 errors in new/modified files (2 pre-existing errors belong to
another agent's `scripts/generate-endpoint-inventory.ts`).

### 4.1 Phase-verification repair (2026-12-27)

A phase-verification audit found a **critical wiring defect**: the security
modules were implemented and unit-tested but `server-factory.ts` dispatched
`tool.handler(auth, args)` directly, bypassing authorization, DLP, audit, and
telemetry. Repairs applied:

1. `server-factory.ts` now routes every tool invocation through
   `runExternalSecurityPipeline()` and accepts an `ExternalMcpClientContext`
   (clientId, scopes, status) resolved by the route from the registry.
2. `route.ts` resolves the client context from the `X-CEJOS-Client-Id` header
   via `getExternalClient()` (authoritative scopes/status, never client claims)
   and passes it to the factory. When no client identity is presented, the
   pipeline fails CLOSED (`missing_client_identity`).
3. The integration test is non-vacuous in BOTH directions: a valid client
   context produces an ALLOWED invocation that reaches the handler and is
   audited; a null/revoked/wrong-family client is DENIED and the handler does
   not run.

**Note:** external MCP is fail-closed by design until a client registers and
presents its `X-CEJOS-Client-Id`. This is the secure default and is documented
as such (see residual risks).

---

## 5. Requirement status (plan §16 taxonomy)

| Requirement | Status |
|---|---|
| External client identity registry | **Implemented + unit tested** |
| Client-specific consent / independent revocation | **Implemented + unit tested** |
| Token audience validation | **Discovered** (CEJOS JWT has no audience claim; see residual risks) |
| Per-request authorization | **Implemented + unit tested** |
| Role-family + scope enforcement | **Implemented + unit tested** |
| Read-only registry (default-deny) | **Discovered (existing) + wired** |
| Dedicated read-only service adapters | **Designed** (adapters wrap existing read functions; DB read-only credential NOT applied — see risks) |
| DLP (pagination, quotas, enumeration, size, redaction) | **Implemented + unit tested** |
| Centralized telemetry + correlation IDs | **Implemented + unit tested** |
| Tamper-resistant audit (hash chain) | **Implemented + unit tested** |
| Threat detection rules + risk scoring | **Implemented + unit tested** |
| Incident response + kill switch | **Implemented + unit tested** |
| Emergency kill switch independent of tool registry | **Implemented + unit tested** |
| DB append-only audit enforcement | **Designed** (migration written; not applied — DB territory) |
| OpenTelemetry instrumentation | **Not implemented** (SDK OTel hook designed; not wired — needs SDK version pin) |
| Prometheus/Grafana export | **Designed** (exporter hook exists; not wired) |
| Frontend Security Operations UI | **Not implemented** (phase 9) |
| User connected-applications page | **Not implemented** (phase 9) |
| Integration tests (live multi-user) | **Blocked** (no CEJOS dev DB; Gate Monitor boundary) |
| Network/SSRF/Origin tests | **Not implemented** (phase 10; edge-layer, needs test server) |

---

## 6. Residual risks (explicit)

1. **Token audience not validated.** CEJOS access tokens (`auth-token.ts`) carry
   no `aud` claim, so a token issued for another service could in principle be
   presented to the MCP gateway. Mitigation requires adding an audience claim
   at issuance and validating it — a change to the shared auth layer, out of
   scope here. **Flagged, not fixed.**
2. **No OAuth 2.1 / PKCE flow.** The gateway accepts CEJOS Bearer tokens only.
   A full MCP OAuth authorization server (registration, consent, PKCE S256,
   redirect-URI validation at the auth layer) is not implemented. The client
   registry provides identity + consent storage, but the authorization-code
   flow is future work.
3. **DB read-only credential / read replica not applied.** Read-only
   enforcement is at the registry + service layer, not the DB credential. A
   restricted read role or replica is recommended before production.
4. **Audit persistence is in-memory (dev phase).** The hash chain is verified
   in-process; the DB mirror hook exists but is not wired. Audit records are
   lost on process restart until the persistence hook is connected.
5. **Telemetry is in-process counters.** The Prometheus exporter hook exists
   but is not wired to the existing monitoring stack.
6. **Threat-detection thresholds are defaults**, not calibrated against real
   baseline traffic (the plan explicitly requires calibration).
7. **Frontend Security Operations UI not built** (phase 9).
8. **Integration/security testing on a live stack not performed** — blocked by
   the absence of a CEJOS dev DB (Gate Monitor boundary) and the
   do-not-touch-server instruction.
9. **`sentinel_rules` table missing** in the live DB (pre-existing defect,
   unrelated to this work; needs migration authorization).

---

## 7. Test-server deployment requirements (for later)

- Apply `20281229000001_external_mcp_security.sql` to a CEJOS dev DB.
- Wire `setAuditPersistenceHook` + `setClientPersistenceHook` to Postgres.
- Wire `setMetricsExporterHook` to the existing Prometheus stack.
- Add token audience validation at issuance + gateway.
- Implement OAuth 2.1 authorization flow if external (non-CEJOS-token) clients
  are required.
- Run the full security suite against the live stack (integration tests).
- Independent security review before the first external client connects to
  live institutional data.

---

## 8. What is NOT claimed

- No attack is claimed "prevented" beyond what the unit tests demonstrate.
- No production system was touched, deployed, or restarted.
- No real notifications, OAuth clients, or secrets were created.
- Coverage is unit-level; integration and E2E security testing remain blocked.