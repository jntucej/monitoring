# Live Demonstration Script (20–30 min)

## Segment 1: Project Introduction (2 min)
- **Objective:** Set context — Gate Monitor addresses gate movement, attendance, presence.
- **Account:** None (landing page)
- **Route:** `/`
- **Steps:** Open app → show login → explain purpose
- **Expected:** Clean login screen
- **Backup:** Show README + architecture diagram

## Segment 2: Institutional Problem (2 min)
- **Objective:** Explain the gaps (unmonitored gates, attendance vs. presence, no face-time).
- **Route:** `problem-statement.md` (this doc)
- **Expected:** 4 pain points articulated

## Segment 3: System Architecture (3 min)
- **Objective:** Show the stack — Next.js + PostgreSQL + Redis + worker.
- **Route:** `architecture-overview.md`
- **Expected:** Diagram + 5 patterns (outbox, catalog-driven, RLS, debounce, 300s)

## Segment 4: Principal Dashboard (4 min)
- **Objective:** Show campus-wide presence + escalation authority.
- **Account:** principal
- **Route:** `/principal/people/presence`, `/principal/operations/gates`
- **Steps:** Login as principal → open presence matrix → click a department → drill into person timeline
- **Expected:** 5-role matrix with first-in/last-out/net face time
- **Backup:** Show screenshot `admin-movements.png`

## Segment 5: Admin Dashboard (3 min)
- **Objective:** Show unified movement ledger + anomaly queue.
- **Account:** admin
- **Route:** `/admin/movements`, `/admin/anomalies`, `/admin/muster`
- **Steps:** Open movements → show 5-role rings + heatmap → open anomalies → click a type filter → resolve one
- **Expected:** Click-to-navigate infographics; closed-loop action

## Segment 6: Gate Operations (3 min)
- **Objective:** Show gate monitoring + terminal health.
- **Account:** supervisor
- **Route:** `/supervisor/gates/monitoring`, `/sysadmin/kernel`
- **Steps:** Open gate monitoring → show IN/OUT feed → open terminal strip → show heartbeat status
- **Expected:** Live gate feed + terminal ONLINE/DEGRADED/OFFLINE

## Segment 7: Student & Staff Workflows (3 min)
- **Objective:** Show attendance vs. presence reconciliation.
- **Account:** admin
- **Route:** `/admin/attendance/reconciliation`
- **Steps:** Open reconciliation → show bunking/proxy/late flags → click a flag → forward to HOD
- **Expected:** Anomaly queue with severity + escalation chain

## Segment 8: Role-Based Access (2 min)
- **Objective:** Show RBAC differentiation.
- **Account:** admin, then principal, then hod
- **Route:** Same page, different roles
- **Steps:** Switch accounts → show different data visibility
- **Expected:** Principal sees all; HOD sees department; admin sees institution

## Segment 9: Reports & Analytics (2 min)
- **Objective:** Show analytics + reporting.
- **Account:** admin
- **Route:** `/admin/analytics/occupancy`, `/sysadmin/analytics`
- **Expected:** Occupancy trends, gate traffic

## Segment 10: Audit & Escalation (2 min)
- **Objective:** Show audit trail + escalation.
- **Account:** principal
- **Route:** `/principal/audit`, `/principal/inbound`
- **Expected:** Immutable audit log, inbound flags

## Segment 11: Technical Verification (2 min)
- **Objective:** Show build + typecheck pass.
- **Command:** `NODE_OPTIONS=--max-old-space-size=4096 npm run build` → exit 0
- **Expected:** Build successful

## Segment 12: Deployment Readiness (2 min)
- **Objective:** Show deployment checklist + infrastructure.
- **Route:** `deployment-readiness.md`
- **Expected:** Pre-deploy checklist + 8 GB target

## Segment 13: Limitations & Roadmap (2 min)
- **Objective:** Honest about H0201 hardware (out of scope), operator terminal gaps.
- **Route:** `current-limitations.md`, `future-roadmap.md`

## Segment 14: Conclusion (1 min)
- **Objective:** Summarize value — accountability, visibility, automation, emergency readiness.
- **Expected:** Clear ask (approve deployment + hardware cutover phase)

## Backup Plan (if live demo fails)
- Use pre-captured screenshots in `07-application-evidence/screenshots/`
- Show architecture diagrams from `04-technical-architecture/diagrams/`
- Walk through `principal-presentation.pptx` slides
