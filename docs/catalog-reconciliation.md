# CEJOS Catalog Reconciliation Report (Gate 1)

**Date:** 2026-12-27 · **Method:** static analysis + git history. No services started.

## The discrepancy, reconciled

| Report | Candidates | Domains | Source |
|---|---|---|---|
| Earlier (`7e13c351c`) | 1,694 | 149 | `generate-agent-tool-catalog.mjs` v1, no exclusions |
| Current (`e09ade421`+) | 1,642 | 141 | v2.0.0, system-internal exclusion added |

**Authoritative source:** the current catalog (`docs/agent-tool-catalog.md`, generator v2.0.0). The earlier numbers were generated before the system-internal exclusion was introduced.

### Exactly what changed (evidence)

Regenerating with the OLD generator (no exclusion) yields **1,696** candidates / 149 domains. The difference from 1,694 is 2 routes added by concurrent work between the two runs (not a generator difference).

The 1,694 → 1,642 delta is **52 routes moved from candidates to excluded**, by prefix:

| Prefix | Count | Why excluded |
|---|---|---|
| `/api/cron/*` | 32 | Scheduler jobs — `requireCronAuth` (CRON_SECRET), system-internal |
| `/api/mobile/*` | 5 | Mobile app proxy — mobile tokens, system-internal |
| `/api/live-location/*` | 4 | Location sharing — system-internal |
| `/api/mcp` | 3 | External MCP adapter — bearer + createAuthContext |
| `/api/dev/*` | 2 | Dev-only surfaces |
| `/api/home/*` | 2 | Home page live data — system-internal |
| `/api/operator/kiosk-session` | 2 | Kiosk session bootstrap |
| `/api/gate/device-push` | 1 | Gate device push — device token |
| `/api/telegram/webhook` | 1 | Telegram webhook verification |
| `/api/ws` | 1 | WebSocket |

**None were removed from the codebase** — they were reclassified from "agent tool candidates" to "system-internal infrastructure" (they are guarded by system mechanisms, not user-role guards, and are not agent capabilities).

### Domain count: 141 vs 156

- **141** = domains among *candidate* tools (after exclusion).
- **156** = domains counted directly from the route tree (including excluded system-internal routes).
- Both are correct for their respective definitions. The fingerprint (`docs/catalog-fingerprint.json`) records the tree count (156); the catalog records the candidate count (141).

## Capability identities

- **216** `AgentToolIdentity` entries, all present in `ToolAuthorizations` (asserted by `tests/unit/permission-engine-fail-closed.test.ts`).
- **219** `ToolAuthorizations` entries — the 3 extra are `get_documents`, `search_documents`, `send_sms` (document/SMS tools, not agent-conversational identities).
- Role counts (authoritative, real `canInvokeAgentTool`): student=22, faculty=50, hod=65, staff=24, principal=78, vp=78, admin=193, sysadmin=197, operator=27, dean=68.

## Fingerprint

`docs/catalog-fingerprint.json` ties the catalog to: source commit, generator version (2.0.0), route file count, domain count, capability identity count, and the permission-engine git blob hash. Regenerate after any route or engine change:

```bash
node scripts/catalog-fingerprint.mjs
```

## Verdict

No silent version mixing. The two catalog generations differ only by the deliberate system-internal reclassification (52 routes) plus 2 concurrently-added routes. All artifacts now carry the fingerprint for traceability.