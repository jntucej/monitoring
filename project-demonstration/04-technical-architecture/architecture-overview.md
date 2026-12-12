# Architecture Overview

## High-Level Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                      Next.js App (App Router)                   │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │  Frontend   │  │   API       │  │   Auth      │              │
│  │  (React/TS) │  │   Routes    │  │   (JWT)     │              │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘              │
└─────────┼────────────────┼────────────────┼─────────────────────┘
          │                │                │
          ▼                ▼                ▼
┌─────────────────────────────────────────────────────────────────┐
│                     PostgreSQL (with RLS)                        │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐   │
│  │ face_time  │ │ anomalies  │ │ muster     │ │ topology   │   │
│  │ ledger     │ │ (flags)    │ │ events     │ │ & config   │   │
│  └────────────┘ └────────────┘ └────────────┘ └────────────┘   │
└─────────────────────────────────────────────────────────────────┘
          ▲                ▲                ▲
          │                │                │
          ▼                ▼                ▼
┌─────────────────────────────────────────────────────────────────┐
│  Redis (catalog cache, sessions)   │  Worker (pg only)         │
│                                     ▼                           │
│                    ┌────────────────────────────────────┐      │
│                    │  Autonomous Orchestrator           │      │
│                    │  - GATE_PUNCH → face_time + watch  │      │
│                    │  - ATTENDANCE_LOCKED               │      │
│                    │  - PAYMENT_VERIFIED                │      │
│                    └────────────────────────────────────┘      │
└─────────────────────────────────────────────────────────────────┘
```

## Key Patterns

1. **Outbox Transaction Pattern** — `withOutboxTransaction(fn, outboxEvent, deadlineWatch, auditEntry)` writes domain + outbox + deadline_watches + audit_trail atomically.
2. **Catalog-Driven Thresholds** — All SLA, cutoffs, grace mins from `catalog_face_time_policies` + `reconciliationDeadlineRules`.
3. **Zero-Hardcoded Roles** — Role strings are lowercase; RBAC from `rbac_roles` table.
4. **Debounce/Monotonic Guards** — 300s debounce, out-of-order punch rejection.
5. **RLS Deny-by-Default** — All tables ENABLE ROW LEVEL SECURITY; API layer enforces RBAC.
