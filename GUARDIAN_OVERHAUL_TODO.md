# Guardian/Parent Portal Overhaul — TODO (branch: guardian-overhaul)

## Phase 1 — Architecture & Security (RBAC)
- [ ] 1.1 Remove admin/sysadmin from guardian AuthGuard allowedRoles across all guardian pages + layout
- [ ] 1.2 Verify getLinkedPersons returns children for GUARDIAN login (ucej-g-0002)
- [ ] 1.3 Audit all /guardian/* API routes for backend enforcement
- [ ] 1.4 Fix campus/role selection: guardian cannot see System Admin or impersonate
- [ ] 1.5 Cross-child access denial test (change URL/params)

## Phase 2 — Data Integration
- [ ] 2.1 Fix attendance retrieval for guardian children
- [ ] 2.2 Fix movement retrieval for guardian children
- [ ] 2.3 Fix pass retrieval for guardian children
- [ ] 2.4 Fix notification retrieval for guardian

## Phase 3 — Guardian UI
- [ ] 3.1 Homepage KPIs (On Campus, Outside, Pending, Active Passes, Attendance, Movements)
- [ ] 3.2 Supervised children cards with switching
- [ ] 3.3 Attendance page with calendar
- [ ] 3.4 Movements page with type switcher + weekly analytics
- [ ] 3.5 Passes & Leaves page
- [ ] 3.6 Notification center
- [ ] 3.7 Contact preferences

## Phase 4 — Workflow Integration
- [ ] 4.1 Guardian-created pass request
- [ ] 4.2 Student-created pass → guardian confirmation
- [ ] 4.3 Institutional approval (mandatory)
- [ ] 4.4 QR generation (opaque token)
- [ ] 4.5 PDF export
- [ ] 4.6 Gate QR scanner (IN/OUT verification)

## Phase 5 — Shared Infrastructure
- [ ] 5.1 Notification persistence (read/unread)
- [ ] 5.2 Campus alert deduplication
- [ ] 5.3 Role-specific navigation

## Phase 6 — Production Validation
- [ ] 6.1 Build + typecheck
- [ ] 6.2 Unit tests
- [ ] 6.3 Integration tests
- [ ] 6.4 E2E tests
- [ ] 6.5 Security regression tests

## Tracking
Last updated: 2026-12-24
Branch: guardian-overhaul
Base commit: 82e976303 (monitoring main merged)