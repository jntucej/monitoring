# Presentation Source (Slide-by-Slide)

## Slide 01 — Title
**Gate Monitor: Campus Monitoring & Attendance Management**
Subtitle: Institutional Safety, Accountability, and Presence Tracking
JNTU CEJ Campus

## Slide 02 — Project Overview
- Unified gate movement, attendance, presence, anomaly detection, emergency muster
- 19 institutional roles, RBAC, audit trail
- 200 routes, 200 APIs, 5 candidate groups

## Slide 03 — Institutional Problem
- Unmonitored gate movement
- Attendance vs. presence gap (bunking, proxy)
- No face-time tracking
- Fragmented oversight
- Manual anomaly detection
- No emergency muster

## Slide 04 — Objectives
- Track GATE_IN/GATE_OUT for all 5 groups
- Compute net campus face-time
- Cross-check gate vs. class attendance
- Auto-flag anomalies
- Role-scoped dashboards
- Emergency muster with real-time tracking

## Slide 05 — Proposed Solution
- Daily face-time ledger per person
- Automated reconciliation (ON_CAMPUS_BUNKING, PROXY_RISK, LATE_CHECKIN)
- Emergency muster (categorized/uncategorized)
- Closed-loop anomaly actions
- Catalog-driven thresholds (zero-hardcoded)

## Slide 06 — System Architecture
- Next.js + PostgreSQL + Redis + Worker
- Outbox transaction pattern
- RLS deny-by-default
- 300s debounce, monotonic punch guard

## Slide 07 — Module Overview
- Presence & face-time
- Anomaly queue
- Emergency muster
- Gate monitoring
- Role dashboards
- Catalog & config

## Slide 08 — Role Hierarchy
- 19 roles, 4 levels (top: Principal; operational: supervisor/operator)
- Warden merged into Principal
- Faculty KPI restricted to own data

## Slide 09 — Principal Dashboard
- Campus-wide presence matrix
- First-in / last-out / net face time
- Escalation authority

## Slide 10 — Admin Dashboard
- Unified movement ledger (5-role rings + heatmap)
- Anomaly queue (click-to-filter)
- Muster command

## Slide 11 — Gate Monitoring
- Terminal health (ONLINE/DEGRADED/OFFLINE)
- 24-hour gate velocity heatmap
- Unmatched scan resolution

## Slide 12 — OTP & RFID
- Gate punch via RFID/biometric/OTP
- 300s debounce, monotonic guard
- Offline buffer + batch sync

## Slide 13 — Attendance Management
- Period-wise attendance
- Hierarchy totals, at-risk <75%
- Condonation 65–74%, detention <65%

## Slide 14 — Student/Faculty/Staff Operations
- Student: classes, leave, mess, fees
- Faculty: attendance, KPI (own)
- Staff: presence, leave, desk face-time

## Slide 15 — Visitor & Worker Management
- Visitor registration + pass
- Worker shift adherence, late check-in
- Contractor verification

## Slide 16 — Hostel & Other Modules
- Hostel leave, curfew, occupancy
- Examination-related workflows
- Circulars, complaints, mess

## Slide 17 — Notifications & Escalation
- Outbox-driven fan-out
- Escalation chains (SLA)
- Deadline watches + silence ticker

## Slide 18 — Analytics & Reporting
- Occupancy trends
- Gate traffic
- Department presence vs. target

## Slide 19 — Security & Audit
- JWT httpOnly cookies
- RLS, parameterized queries, Zod
- Immutable audit trail
- Rate limiting

## Slide 20 — Testing & Verification
- tsc --noEmit: clean
- npm run build: exit 0 (4GB heap)
- 12/12 core features verified
- E2E + visual regression tests

## Slide 21 — Deployment Architecture
- Debian 8 GB, CPU-only
- PostgreSQL + Redis + Worker
- Cron scheduling required

## Slide 22 — Limitations & Roadmap
- H0201 hardware out of scope
- Operator terminal software ready
- Future: hardware cutover, mobile app, GIS

## Slide 23 — Completion Assessment
- 20-route Monitoring Core complete
- All migrations (003, 004, 005) applied
- Build passes

## Slide 24 — Conclusion
- Accountability, visibility, automation, emergency readiness
- Ask: approve deployment + hardware cutover phase
