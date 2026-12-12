# Hardware Requirements (H0201 Terminals)

## Out of Scope
Per architectural decision: **H0201 terminal hardware cutover is out of scope for this phase.**

## Terminal Status (Software Only)
- `terminal_heartbeats` table exists (migration 005)
- `/api/monitoring/heartbeats` returns device status (ONLINE/DEGRADED/OFFLINE)
- Offline buffer depth tracked
- Worker does NOT integrate with physical hardware

## What Would Be Needed for Hardware Integration
1. Serial/USB driver for H0201 on Debian gateways
2. Protocol parser (RFID/biometric/OTP)
3. Time-sync (NTP) on gateways
4. Offline buffer → batch sync (monotonic guard in orchestrator)
5. Firmware version reporting

## Current State
- Software layer complete: ledger upsert, debounce, monotonic check, anomaly tagging
- Hardware integration = separate workstream
