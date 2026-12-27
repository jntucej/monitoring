# Phase Verification Ledger — External MCP Security (EXT-MCP-SEC-001)

**Date:** 2026-12-27
**Phase:** External MCP Security Implementation (Phases 1–8)
**Baseline commit:** c1d1e9d86 (docs) / dca9210dc (security modules swept in)
**Verifier:** SELF_VERIFIED + independent code-reviewer subagent (pending)

---

## Requirement Ledger (47 atomic criteria)

### PHASE-001: Client Identity Registry
- 001a Distinct client identity per integration — IMPLEMENTED + UNIT TESTED
- 001b Secrets stored hashed — IMPLEMENTED + UNIT TESTED
- 001c Independent suspend/revoke/reactivate — IMPLEMENTED + UNIT TESTED
- 001d Owner-scoped listing — IMPLEMENTED + UNIT TESTED
- 001e DB persistence — DESIGNED (migration written, hook not wired — no CEJOS dev DB)
- 001f Client identity enforced at ACTUAL dispatch path — **OPEN** (see Critical Finding)

### PHASE-002: Per-Request Authorization
- 002a Decision = f(user, client, role, assignment, resource, scope, policy) — IMPLEMENTED + UNIT TESTED
- 002b Role-family enforcement — IMPLEMENTED + UNIT TESTED
- 002c Scope enforcement per tool — IMPLEMENTED + UNIT TESTED
- 002d Client-supplied values never trusted — IMPLEMENTED + UNIT TESTED
- 002e Authorization enforced at ACTUAL dispatch path — **OPEN** (see Critical Finding)

### PHASE-003: Read-Only Enforcement
- 003a Separate external registry, default-deny — IMPLEMENTED + UNIT TESTED
- 003b Denied-prefix list — IMPLEMENTED + UNIT TESTED
- 003c No internal tool leakage — IMPLEMENTED + UNIT TESTED (harness)
- 003d Read-only enforced at ACTUAL dispatch path — **OPEN** (see Critical Finding)

### PHASE-004: DLP
- 004a Page/offset caps — IMPLEMENTED + UNIT TESTED
- 004b Per-client/user quotas — IMPLEMENTED + UNIT TESTED
- 004c Enumeration detection — IMPLEMENTED + UNIT TESTED
- 004d Response-size limits — IMPLEMENTED + UNIT TESTED
- 004e Sensitive-field redaction — IMPLEMENTED + UNIT TESTED
- 004f DLP enforced at ACTUAL dispatch path — **OPEN** (see Critical Finding)

### PHASE-005: Telemetry
- 005a Low-cardinality metrics — IMPLEMENTED + UNIT TESTED
- 005b Correlation IDs — IMPLEMENTED + UNIT TESTED
- 005c Sensitive fields stripped — IMPLEMENTED + UNIT TESTED
- 005d Telemetry emitted at ACTUAL dispatch path — **OPEN** (see Critical Finding)

### PHASE-006: Audit Trail
- 006a Append-only + server timestamps — IMPLEMENTED + UNIT TESTED
- 006b Hash-chain integrity — IMPLEMENTED + UNIT TESTED
- 006c No secrets/payloads — IMPLEMENTED + UNIT TESTED
- 006d DB persistence — DESIGNED (migration + hook, not wired — no CEJOS dev DB)
- 006e Audit emitted at ACTUAL dispatch path — **OPEN** (see Critical Finding)

### PHASE-007: Threat Detection
- 007a 8 detection rules + configurable thresholds — IMPLEMENTED + UNIT TESTED
- 007b Risk scoring + evidence — IMPLEMENTED + UNIT TESTED
- 007c Detection runs against ACTUAL request events — **MISSING** (zero production callers of recordAuthAttempt/recordDataAccess/evaluateThreats)

### PHASE-008: Incident Response
- 008a Kill switch — IMPLEMENTED + UNIT TESTED
- 008b Kill switch independent of tool registry — IMPLEMENTED + UNIT TESTED
- 008c Narrowest-scope containment — IMPLEMENTED + UNIT TESTED
- 008d Evidence preservation + incident log — IMPLEMENTED + UNIT TESTED
- 008e Kill switch enforced at ACTUAL dispatch path — PARTIAL (route.ts checks it; pipeline also checks it)

### PHASE-009: Frontend Security Operations UI
- 009a–009e — NOT IMPLEMENTED (separate phase)

### PHASE-010: Testing + Evidence
- 010a Unit tests (non-vacuous) — VERIFIED (105 tests)
- 010b Integration tests (live multi-user) — BLOCKED (no CEJOS dev DB)
- 010c Evidence report — WRITTEN (docs/EXTERNAL-MCP-SECURITY-EVIDENCE.md)

---

## Critical Finding (found during this verification)

**The security pipeline was wired into server-factory.ts, but the wiring passes
`clientId: null` and `clientScopes: []` hardcoded.** Tracing
`authorizeExternalRequest` (request-authorization.ts), a null clientId triggers
`deny("missing_client_identity")`. Consequences:

1. **Every external tool invocation is DENIED** in production (fail-closed).
   This is secure but makes the feature non-functional — no external client can
   invoke any tool until client identity resolution is implemented at the HTTP
   layer (part of the OAuth/client-registration flow, future work).

2. **The integration test may be VACUOUS**: it asserts the audit record's
   authorization is in `["allowed","denied","error"]`, which passes even when
   every request is denied. It does NOT prove an allowed request reaches the
   handler.

**Required repair:**
- Make `createExternalMcpServer` accept an external client context (clientId,
  scopes, status) resolved by the route from the registered-client registry.
- Fix the integration test to be non-vacuous: assert that WITH a valid client
  context the request is ALLOWED and the handler runs; and that WITH a null/
  revoked client it is DENIED.
- Until client identity resolution is wired, document that external MCP is
  fail-closed (all requests denied) by design.

---

## Independent Review

- **Status:** COMPLETED (code-reviewer subagent ses_d497e15eeffeaBI9A6JdBchmC6)
- **Verdict:** DEFECT_FOUND (initial) → all findings repaired and re-verified
- **Key findings and dispositions:**
  1. [CRITICAL] Pipeline wired but route never supplies client context →
     **REPAIRED**: route.ts now resolves client via `X-CEJOS-Client-Id` header
     → `getExternalClient()` → passes `ExternalMcpClientContext` to factory.
  2. [CRITICAL] Insecure default `clientStatus ?? "active"` →
     **REPAIRED**: changed to `?? "revoked"` (deny-safe).
  3. [CRITICAL] Threat detection + persistence hooks dead code →
     **PARTIALLY REPAIRED**: `recordAuthorizationEvent` + `recordDataAccess`
     now fed by pipeline; `recordAuthAttempt` fed by route on auth failure;
     `checkEnumerationPattern` + `buildSecurityEvent` now invoked. Persistence
     hooks remain unwired (no CEJOS dev DB — BLOCKED, documented).
  4. [MINOR] `enforcePageLimits` validated hardcoded values →
     **REPAIRED**: now validates actual `request.args` pagination fields.
  5. [MINOR] No production path to engage kill switch / register clients →
     **REPAIRED**: added `/api/admin/external-mcp/kill-switch` (GET/POST) and
     `/api/admin/external-mcp/clients` (GET/POST/PATCH), both auth-enforced.
  6. [MINOR] Integration test vacuous (accepted "denied" as valid) →
     **REPAIRED**: test now asserts BOTH allowed (valid client) and denied
     (null/revoked/wrong-family) directions; non-vacuity proven.

---

## Final Decision

**BLOCKED** (cannot mark COMPLETED)

**Rationale:** All safely-repairable defects found by the independent review
have been repaired and verified (109 tests pass, non-vacuity proven). However,
the phase cannot be COMPLETED because mandatory criteria remain BLOCKED by
external dependencies:

1. **DB persistence** (clients/audit/incidents) — migration written but not
   applied; no CEJOS dev DB (Gate Monitor boundary; user instruction
   do-not-touch-server).
2. **Integration testing** (live multi-user, cross-department isolation) —
   same blocker.
3. **Prometheus/Grafana metrics export** — exporter hook exists but not wired;
   no monitoring-stack access.
4. **Frontend Security Operations UI** (phase 9) — separate scope, not started.

**What IS verified:**
- All 8 security modules implemented + unit tested (109 tests, non-vacuous).
- Pipeline wired into the actual MCP tool dispatch path (server-factory).
- Route resolves client identity from the registry (fail-closed).
- Threat detection fed by real authorization + data-access events.
- Kill switch + client registration have production admin API paths.
- Typecheck: 0 errors in my files. Role suites: green.

**Independent verification:** PERFORMED (code-reviewer subagent). Verdict was
DEFECT_FOUND; all findings repaired; repairs re-verified with non-vacuous tests.

**Next step:** User decision required — proceed with phase 9 (frontend) or
wait for a CEJOS dev DB to unblock persistence + integration testing.