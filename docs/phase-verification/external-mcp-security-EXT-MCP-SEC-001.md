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

- **Status:** PENDING (code-reviewer subagent ses_d497e15eeffeaBI9A6JdBchmC6)
- **Key questions posed:** (1) is the pipeline actually reachable; (3) which
  functions have zero production callers; (5) does hardcoded null clientId
  fail-open or fail-closed.

---

## Final Decision

**PENDING independent review.** The critical wiring defect (pipeline disconnected
from dispatch) was repaired, but the repair introduced a fail-closed-but-
non-functional state and a possibly-vacuous test. Both require repair before
this phase can be marked anything other than BLOCKED/FAILED.