# WP-INTG — Cross-Module/DB/Jobs Static Integration Findings

- **Date:** 2026-12-27
- **HEAD:** 51f68e7b6 docs: phase-verification ledger + evidence report for external MCP security
- **Auditor:** WP-INTG subagent (retry #2)
- **Status:** IN PROGRESS

> Scope: cross-module dependency graph (Part A), events/notifications/jobs (Part B), database & data-contract integrity (Part C).
> Method: static only (reads, grep, read-only git). Working tree audited as-is; sibling packages may have moved HEAD.

## 1. Integration edge register

_Fill: 30 required edges + discovered extras. Columns: ID | edge | producer file:line | consumer file:line | contract | trigger | authz | failure/idempotency | status (VERIFIED_STATIC / PARTIALLY_VERIFIED / BROKEN / NOT_INSPECTED). BROKEN edges get full detail._

## 2. Events/notifications/jobs report

_Fill: publisher↔subscriber table (outbox writers, relay, dispatch/retry jobs, addNotification, templates, dedup, dead-letter), SHOULD-trigger vs actually-calls gap list, unregistered-artifact list (jobs/notifications that exist but are never registered/invoked/consumed)._

## 3. DB integrity report

_Fill: table family | tables | schema evidence (schema.sql / migrations) | code evidence (src/lib, src/app/api) | finding. Sampled hot families: attendance, gate/location, security shifts, passes/qr, guardians, students, users, notifications/outbox, vp_flags/delegations, audit._

## 4. Findings

### 4.1 P0 / P1 detailed

_Fill: `INTG-xx | severity | status | title` + Evidence (both sides), Expected, Observed, Impact, Recommended correction._

### 4.2 P2 / P3 compact

| ID | Sev | Title | Evidence |
|----|-----|-------|----------|
| (fill) | | | |

## 5. Theoretical test cases

_Fill: 12–18 rows. TC-INTG-nn | scenario | actors | preconditions | expected cross-module behavior | static evidence | runtime requirement._

## 6. RUNTIME_REQUIRED backlog

_Fill: items that cannot be closed without running the system._

## 7. NOT_INSPECTED within package + why

_Fill: sampled vs exhaustive; state which families/edges were sampled._
