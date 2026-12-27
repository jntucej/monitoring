# CEJOS Phase E — Integration Readiness Report

**Date:** 2026-12-27 · **Scope:** offline architecture hardening + integration preparation. **No production, Docker, DB, worker, or local LLM inference started.**

**Evidence vocabulary:** Implemented (code exists) · Tested (offline test passes) · Verified (tested + full suite green) · NOT TESTED (requires runtime/real inference).

---

## Gate status

| Gate | Deliverable | Status | Commits |
|---|---|---|---|
| **1 — Catalog integrity** | Fingerprint + reconciliation (1694→1642 explained) | ✅ Verified | `1397f9cd4` |
| **2 — Authorization integrity** | Fail-closed unknown tools at the execution boundary | ✅ Verified | `7b0bc40f7` |
| **3 — Inference efficiency** | Offline benchmark (mocked), static token estimates | ✅ Tested | `9517e8761` |
| **4 — Integration readiness** | Offline harness (pipeline→gateway→audit), chat route untouched | ✅ Tested | `9517e8761` |

## Gate 1 — Catalog integrity

- **Reconciled:** 1,694 → 1,642 = 52 routes reclassified as system-internal (cron/mobile/mcp/dev/home/kiosk/ws/telegram/device-push/live-location) + 2 concurrent additions. **None removed from code.** See `docs/catalog-reconciliation.md`.
- **Domain counts:** 141 (candidates) vs 156 (tree) — both correct for their definitions.
- **Fingerprint:** `docs/catalog-fingerprint.json` — source commit, generator v2.0.0, route/domain/capability counts, permission-engine blob hash. Regenerate: `node scripts/catalog-fingerprint.mjs`.
- **216 identities** all present in `ToolAuthorizations` (asserted by test).

## Gate 2 — Authorization integrity (the critical fix)

- **Found:** `canInvokeAgentTool` fell through to `AGENT_READ_ROLES` for ANY unknown tool name — a fabricated name (`get_admin_everything`, `constructor`, `__proto__`) was granted to every read role **at the execution boundary**. The manifest layer failed closed, but a caller bypassing the manifest could invoke unknown tools.
- **Fixed:** unknown names now `return false`. The 3 generic campus-wide read tools (`get_pending_items`, `get_unnoted_circulars`, `explain_workflow_status`) that intentionally rode the broad gate are now explicit in `GENERIC_READ_TOOLS`, so fail-closed cannot deny them.
- **Tested:** 6 fail-closed tests; `role-tool-gating` (which encoded the broad circular-tools gate) passes unmodified.
- **Role isolation verified:** student manifest == exactly what the engine grants; no cross-role leakage; role packs never merge.

## Gate 3 — Inference efficiency (mocked)

- 9 tests. Static token estimates only. Tool-count reduction demonstrated: 216 identities → role manifest (student 22) → ≤8 routed. Routed prompt stays <500 est. tokens vs the full catalog.
- **NOT claimed:** real latency, RAM, model accuracy. Those require an authorized inference run.

## Gate 4 — Integration readiness (mocked, chat route UNTOUCHED)

- 11 tests exercising request → resolver → manifest → router → mock model → gateway → permission engine → mock handler → audit.
- Covered: no-tool request, successful read, unauthorized call, forged resource id, role change, permission revocation, draft creation, execution failure, kill-switch, one-trace-per-request, bounded calls.
- **`/api/bot/chat` is unchanged** — still serves RAG. The harness proves the chain works offline; live binding is a separate, reviewed step.

## Test totals (executed)

- **Full suite: 2034 passed | 5 skipped | 0 failed** (`env -u DATABASE_URL npx vitest run`).
- **tsc: clean** (2 pre-existing `generate-endpoint-inventory` errors are baseline, not mine).
- New Phase E tests: 6 (fail-closed) + 9 (benchmark) + 11 (harness) = **26**.

## Remaining risks / NOT TESTED

1. **Real model behavior** — tool-selection accuracy, latency, RAM. Requires authorized Ollama inference. Benchmark is static-estimate only.
2. **Live chat binding** — `agent-service` is not wired into `/api/bot/chat`. Deliberately pending review.
3. **Capability review** — 216 identities are `review_required`; none `enabled` until human-approved.
4. **Assignment/resource scope** — ✅ **IMPLEMENTED** (commit `42231e346`): trusted scope resolver (`scope-resolver.ts`) + execution-time enforcement in `agent-service.ts`. 22 new tests. See §Scope enforcement below.
5. **Concurrent user work** — faculty-assignments/attendance/academic changes in the tree are not mine and were not committed.

## Scope enforcement (Phase E follow-up, commit `42231e346`)

The critical gap: knowing a role can access a capability does not establish the user can access a *particular* department/class/subject/record.

- **Trusted resolver** (`src/lib/agent/scope-resolver.ts`): resolves institution (`users.location_id`), departments (`users.department_id` + `user_departments`), classes/subjects (`faculty_assignments JOIN classes`) from authoritative server-side data. `assertScopeAllows` takes ONLY the resolved scope + a claim — no role/userId parameter, so scope cannot be widened by the caller. Fails closed on resolver failure and empty scope.
- **Execution-time enforcement** (`agent-service.ts`): scope is re-resolved at call time (a manifest is never permanent authorization); resource claims extracted from untrusted tool args are validated against scope BEFORE the gateway. Resolver failure or any out-of-scope claim → `scope_denied` + denied trace, gateway never reached.
- **Tests (22):** assigned class allow · another faculty's class deny · fabricated department deny · cross-institution deny · resolver-failure fail-closed · revoked-assignment immediate deny · self-scoped tools still run · scope re-resolved per request · traced decisions.
- **Verification:** full suite 2056 passed / 0 failed; tsc clean; `role-tool-gating` green. Independent adversarial review: see final report.

### Independent verification round 1 (DEFECT_FOUND) → repaired

An independent adversarial reviewer (read-only subagent) returned **DEFECT_FOUND** with four findings. All were repaired in commit `4b9eb4985`:

| Finding | Severity | Repair |
|---|---|---|
| Scope check only in `executeAgentRequest` (zero production callers); 8 routes call `executeAgentTool` directly, bypassing it | 🔴 CRITICAL | Moved enforcement INTO the gateway (`executeAgentTool`), after the role gate, before the switch. 5 new gateway tests. |
| `assignedClassesOf` missing `is_active = TRUE` — revoked assignments still allowed | 🟠 HIGH | Added the filter (matches `context-resolver.ts:84`). |
| `claimsFromArgs` missed singular `department` key (HOD tools) | 🟠 HIGH | Covered + shared between gateway and service (one source of truth). |
| `departmentsOf` swallowed `user_departments` errors (silent scope shrink) | 🟡 MEDIUM | `Promise.all` fail-closed — transient/perms error rejects instead of shrinking scope. |

Post-repair: full suite **2061 passed / 0 failed**; tsc clean. Independent re-verification: round 2 (see final report).

**Still deferred (per user order: scope enforcement → capability review → chat binding):** wiring `executeAgentRequest`/the gateway scope path into `/api/bot/chat`, and the `entityContext` schema allowlist in `BotChatSchema`. The gateway-level check now covers all 8 production callers, so the scope layer is no longer dead code even before chat binding.

### Independent verification round 2 (VERIFIED)

A second independent adversarial reviewer confirmed all four repairs at cited lines (`toolGateway.ts:1249/1268/1271`, `scope-resolver.ts:204/180-189/151/90`), found **no new bypasses**, and executed the tests itself: **132/132 targeted, 2061/2061 full suite**. Two defense-in-depth observations were then closed in commit `99585848a` (camelCase `subjectCode` claim coverage; `assignedSubjectsOf` `is_active` filter).

**Final decision: COMPLETED** for the assignment-scope-enforcement phase. Independent verification: performed (two adversarial rounds, read-only subagents). Chat binding remains deferred by explicit user order.

## Rollback

All Phase E changes are additive except the Gate 2 engine fix. To revert Gate 2 alone: restore the `return AGENT_READ_ROLES.has(role)` fallback in `canInvokeAgentTool` (but this re-opens the vulnerability — not recommended). Everything else reverts by removing the new test/script/doc files.

## Implementation sequence (remaining)

1. Human review of 216 capabilities → set `enabled`/`disabled`.
2. Wire department/assignment scope into the manifest (engine `_scope` param).
3. Authorized inference benchmark (Designs A/B/C) — measure real accuracy/latency/RAM.
4. Reviewed, reversible binding of `agent-service` into `/api/bot/chat` behind the existing LLM kill-switch.