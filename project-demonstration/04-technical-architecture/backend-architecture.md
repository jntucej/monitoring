# Backend Architecture

## API Routes (Next.js App Router)
- 200+ endpoints under `src/app/api/**/route.ts`
- All use `withAuthorization(handler, {})` for auth + role check
- Response format: `{ success: boolean, data?: T, error?: string }`

## Key Services
| Module | File | Purpose |
|--------|------|---------|
| Outbox | `src/lib/kernel/outbox.ts` | `withOutboxTransaction` — atomic domain + outbox + deadline_watches + audit |
| Reconciliation | `src/lib/presence/reconciliation-engine.ts` | `evaluateFaceTime` — flags ON_CAMPUS_BUNKING, PROXY_RISK, LATE_CHECKIN |
| Gate Punch | `src/lib/presence/gate-punch-processor.ts` | `processPunch` — dedup, debounce 300s, monotonic, ledger upsert |
| Silence Ticker | `src/lib/presence/silence-ticker.ts` | `tickSilenceWatches` — sweeps overdue deadline_watches |
| Catalog | `src/lib/middleware/catalog.ts` | `getActiveCatalog` — assembles from policy_versions, runtime_profiles, etc. |

## Worker (autonomous-orchestrator.js)
- Plain ESM, `pg` only (no TS transpile, no app-alias coupling)
- Events: GATE_PUNCH, ATTENDANCE_LOCKED, PAYMENT_VERIFIED, CIRCULAR_PUBLISHED
- GATE_PUNCH writes `daily_face_time_ledger` + seeds `LATE_CHECKIN` deadline_watch

## Cron Routes (GET /api/cron/*)
| Route | Purpose |
|-------|---------|
| /cron/silence-ticker | 1-min deadline watch sweep |
| /cron/gate-reconcile | 5-min unmatched scan resolution |
| /cron/face-time-reconcile | 1-min catalog-driven face-time re-eval (NEW) |
| /cron/dispatch-notifications | Notification fan-out |
| ... | 25+ other cron endpoints |
