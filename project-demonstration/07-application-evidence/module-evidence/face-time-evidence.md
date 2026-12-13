# Face-Time & Presence Evidence

## Screenshots (all captured 2026-12-13 with seeded data)
| ID | Route | Role | Status | File | Size | Data |
|----|-------|------|--------|------|------|------|
| SCR-FACE-01 | /admin/presence | admin | CAPTURED | SCR-FACE-01.png | 217K | 50 face-time rows, PRESENT/ABSENT/ON_PASS |
| SCR-FACE-02 | /admin/movements | admin | CAPTURED | SCR-FACE-02.png | 161K | 5-role rings + heatmap |
| SCR-FACE-03 | /admin/attendance/reconciliation | admin | CAPTURED | SCR-FACE-03.png | 161K | 5 open anomalies (bunking/proxy/late) |
| SCR-FACE-04 | /admin/anomalies | admin | CAPTURED | SCR-FACE-04.png | 113K | Anomaly queue with severity + escalation |
| SCR-FACE-05 | /admin/muster | admin | CAPTURED | SCR-FACE-05.png | 126K | Muster with 20-person roll (15 SAFE, 3 NEEDS, 2 UNACCOUNTED) |

## Seeded Data
- 50 daily_face_time_ledger rows (today's date, mixed compliance states)
- 5 presence_reconciliation_flags (ON_CAMPUS_BUNKING, PROXY_RISK, LATE_CHECKIN, SHORT_SHIFT, UNCOVERED_POST)
- 1 muster_events + 20 muster_roll_entries (15 SAFE, 3 NEEDS_ASSISTANCE, 2 UNACCOUNTED)
- 4 terminal_heartbeats (ONLINE/DEGRADED/OFFLINE)
- 5 catalog_face_time_policies (STUDENT/FACULTY/STAFF/WORKER/OPERATOR)

## Features Verified (from screenshots)
- [x] Presence matrix with real PRESENT/ABSENT/ON_PASS counts
- [x] Face-time KPIs (net_face_time_mins, compliance_state)
- [x] Anomaly queue with 5 open flags
- [x] Muster gauge with categorized/uncategorized groups
- [x] Terminal heartbeat strip

## Rings Verification (SCR-RINGS.png)
- 5 donut rings: STUDENT / FACULTY / STAFF / WORKER / OPERATOR
- Percent values rendered: 0%, 5%, 15%, 30%, 50%, 70%, 85%, 100%
- 76 SVG elements total (rings + heatmap cells)
- Click-to-drill: ring → /admin/movements?role=STUDENT

## Focused Viewport Screenshots (SCR-HEAT-*)
These show exactly what the user sees — no sidebar, no scroll. The actual dashboard content.

| ID | Route | What's Visible |
|----|-------|---------------|
| SCR-HEAT-01 | /admin/occupancy | Gate × Role heatmap (4 gates × 10 roles, heat colors, 50 total inside) |
| SCR-HEAT-02 | /admin/presence | 5-ring presence sunburst + department bars + person list |
| SCR-HEAT-03 | /admin/movements | 5-role rings + 24h gate velocity heatmap |
| SCR-HEAT-04 | /admin/attendance/reconciliation | 5 open flags (bunking/proxy/late/short/uncovered) |
| SCR-HEAT-05 | /admin/anomalies | Anomaly queue with severity badges + action buttons |
| SCR-HEAT-06 | /admin/muster | Muster gauge: 15 SAFE / 3 NEEDS / 2 UNACCOUNTED |
