# Mock-to-Real Migration — Master Plan

Repo: /Users/akarsh/monitoring (jntucej/monitoring, main)
Orchestrator: Hermes Agent (dev profile). Swarm via delegate_task.
Directive: convert production runtime mocks → real backend; keep test/dev/demo mocks; no destructive DB ops; no fabricated success.

## Phase 0 — State
- Local main ahead of remote (bug-hunt reapply commits are LOCAL, not pushed — per user "don't push").
- 1 uncommitted file (tests/gate/helpers/web-globals-codec.ts) = co-worker's, DO NOT TOUCH.
- App already has a mature 4-layer backend (server/{http,policy,services,repositories}), 346 migrations, RLS.
  So this is primarily REWIRING frontend data-sources to existing APIs + building the gaps, NOT greenfield backend.

## Phase 1 — Discovery (read-only, parallel) [IN FLIGHT]
- sa-0: mock inventory (A-E classification over src/, tests excluded)
- sa-1: backend audit (surface → existing endpoint/repo vs missing capability)
- sa-2: test + security baseline (which tests pin mock behavior; auth model)

## Phase 2 — Migration map + plan
- Merge sa-0/sa-1/sa-2 → .agent-state/mock-inventory.md, migration-map.md, task-ledger.json
- Rank A-class mocks by user-visible impact (dashboards/charts/KPI first).

## Phase 3 — Implementation (≤3 concurrent write workers, isolated worktrees; serialize shared-schema changes)
- Reuse existing endpoints first; build missing services/repo/route only where sa-1 flags a gap.
- No silent mock fallback; real loading/empty/unauthorized/error states.

## Phase 4 — Verify
- tsc --noEmit; run tests/unit + tests/gate + tests/ai; Playwright for rewired dashboards; browser-inspect network on a running :3000.

## Phase 5 — Commit locally (NO PUSH, per user).

## Phase 6 — Blockers ledger
