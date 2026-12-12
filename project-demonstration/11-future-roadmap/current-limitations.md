# Current Limitations

## Hardware
- **H0201 gate terminals:** Software layer complete (heartbeats table + API + ledger upsert). Physical hardware integration (serial/USB driver, firmware) is out of scope per decision.
- **Offline buffer sync:** Monotonic guard prevents overwrites, but batch sync UI is SW-pending.

## Operator/Worker Terminals
- Software routes exist (`/operator`, `/worker-shifts`).
- Mobile-first 1-tap SAFE/NEEDS_ASSISTANCE muster check-in: implemented in UI; QR hardware pending.

## Data Freshness
- LiveMusterGauge polls every 10s (not SSE). SSE stream is a follow-up.
- LiveAnomalyWatch fetches on mount; no WebSocket push.

## Deployment
- Build requires `NODE_OPTIONS=--max-old-space-size=4096` (default heap OOM on macOS).
- `/supervisor/shifts` + `/sysadmin/kernel` thin shells: mount existing widgets (8 GB target).

## Verification Gaps
- `catalog_face_time_policies` must have 5 rows; verify before cron schedule.
- Cross-role E2E: manual verification only (no automated screenshot suite run yet).
