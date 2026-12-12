# Architecture Overview Diagram

## System Components

```
┌─────────────────────────────────────────────────────────────────┐
│                      Next.js App (App Router)                   │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐        │
│  │ Frontend │  │   API    │  │   Auth   │  │  Worker  │        │
│  │ (React)  │──│ Routes   │──│  (JWT)   │  │ (pg only)│        │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘        │
└─────────────────────────────────────────────────────────────────┘
         │              │              │              │
         ▼              ▼              ▼              ▼
┌─────────────────────────────────────────────────────────────────┐
│                     PostgreSQL (RLS)                             │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐           │
│  │face_time │ │anomalies │ │ muster   │ │catalog   │           │
│  │ ledger   │ │ (flags)  │ │ events   │ │ policies │           │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘           │
└─────────────────────────────────────────────────────────────────┘
         ▲              ▲              ▲              ▲
         │              │              │              │
         └──────────────┴──────────────┴──────────────┘
                              │
                              ▼
                    ┌──────────────────┐
                    │     Redis        │
                    │ (catalog cache)  │
                    └──────────────────┘
```

## Key Flows

### 1. Gate Punch Flow
```
Terminal → GATE_PUNCH event → Worker orchestrator → 
  dedup (processed_events) → monotonic check → 300s debounce →
  daily_face_time_ledger upsert → campus_occupancy flip →
  deadline_watches seed (LATE_CHECKIN) → notification
```

### 2. Face-Time Reconciliation
```
Cron (1-min) → evaluateFaceTime() → read ledger → catalog policy →
  check ON_CAMPUS_BUNKING / PROXY_RISK / LATE_CHECKIN →
  upsert flags → clear resolved flags → outbox event
```

### 3. Silence Ticker
```
Cron (1-min) → tickSilenceWatches() → SELECT overdue watches →
  UPDATE status=BREACHED → DEADLINE_BREACHED outbox event →
  escalation chain triggered
```

### 4. Emergency Muster
```
POST /api/muster/start → snapshot PRESENT people →
  muster_roll_entries created → field check-in (QR/1-tap) →
  tally safe/needs_assistance → POST /api/muster/[id]/close
```
