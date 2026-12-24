# Guardian/Parent Portal Overhaul — TODO (branch: guardian-overhaul)
## Phase 1 — Architecture & Security (RBAC)
- [x] 1.1 Remove admin/sysadmin from guardian AuthGuard allowedRoles across all guardian pages + layout — COMMITTED (guardian-overhaul cfe290ca0)
- [x] 1.2 Verify getLinkedPersons returns children for GUARDIAN login (ucej-g-0002) — DB confirms join resolves
- [x] 1.3 Audit all /guardian/* API routes for backend enforcement — /api/permissions scoped by guardian_id; /api/passes scoped by parentId; /api/persons/[id] verifies guardian_id
- [x] 1.4 Verify no campus/role-switch lets guardian impersonate sysadmin — guardian shell has no role selector
- [x] 1.5 Cross-child access denial — /api/persons/[uniqueId] enforces guardian_id === auth.userId
## Phase 2 — Data Integration
- [x] 2.5 /api/persons?parentId=me — "me" shorthand resolved to auth userId (BUG FIX) — COMMITTED (guardian-overhaul c6ca70c00)
- [ ] 2.1 Attendance retrieval for guardian children — route EXISTS via /api/persons/[id] + campus_occupancy; NOT yet runtime-tested
- [ ] 2.2 Movement retrieval — /api/persons/[id]/history → movement_logs; EXISTS, NOT runtime-tested
- [ ] 2.3 Pass retrieval — /api/passes?parentId=me → findGatePasses; EXISTS, NOT runtime-tested
- [ ] 2.4 Notification retrieval — notifications table + getNotifications(); NOT yet wired to guardian page read-state fix
## Phase 3 — Guardian UI
- [ ] 3.1 Homepage KPIs (On Campus, Outside, Pending, Active Passes, Attendance, Movements) — pages exist with StatCards; NOT yet backend-verified per-child
- [ ] 3.2 Supervised children cards with switching — EXISTS (child cards + selector); needs child-scoped data fix
- [ ] 3.3 Attendance page with calendar — EXISTS (child-attendance); shows "loading or retrieval errors" per master prompt; NOT fixed
- [ ] 3.4 Movements page with type switcher + weekly analytics — EXISTS (movement-info); NOT yet with type switcher/analytics
- [ ] 3.5 Passes & Leaves page — EXISTS (pass-leave-submission); NOT yet with QR/PDF/approval-history
- [ ] 3.6 Notification center — EXISTS (notifications); read-state NOT fixed
- [ ] 3.7 Contact preferences — EXISTS (contact-info); NOT yet verified
## Phase 4 — Workflow Integration
- [ ] 4.1 Guardian-created pass request — /api/passes POST supports guardian; form NOT yet built for guardian-facing request flow
- [ ] 4.2 Student-created pass → guardian confirmation — leave_requests has parent_acknowledged_by; NOT yet wired to guardian UI
- [ ] 4.3 Institutional approval (mandatory) — permissions workflow EXISTS (principal/warden stages); NOT yet connected to guardian
- [ ] 4.4 QR generation (opaque token) — /api/gate/verify-pass POST validates pass tokens; pass QR generation NOT yet built
- [ ] 4.5 PDF export — NOT started
- [ ] 4.6 Gate QR scanner (IN/OUT verification) — /api/gate/scan EXISTS (operator); guardian-to-gate flow NOT built
## Phase 5 — Shared Infrastructure
- [ ] 5.1 Notification persistence (read/unread) — read_at column EXISTS; mark-read path NOT fixed
- [ ] 5.2 Campus alert deduplication — NOT started
- [ ] 5.3 Role-specific navigation — partially done (1.1)
## Phase 6 — Production Validation
- [ ] 6.1 Build + typecheck — typecheck passes on guardian-overhaul
- [ ] 6.2 Unit tests — NOT written for guardian
- [ ] 6.3 Integration tests — NOT written for guardian
- [ ] 6.4 E2E tests — NOT written for guardian
- [ ] 6.5 Security regression tests — NOT written for guardian
## Phase 3 — Guardian UI
- [ ] 3.1 Homepage KPIs (On Campus, Outside, Pending, Active Passes, Attendance, Movements)
- [ ] 3.2 Supervised children cards with switching
- [ ] 3.3 Attendance page with calendar
- [ ] 3.4 Movements page with type switcher + weekly analytics
- [ ] 3.5 Passes & Leaves page
- [ ] 3.6 Notification center
- [ ] 3.7 Contact preferences
- [ ] 4.1 Guardian-created pass request
- [ ] 4.2 Student-created pass → guardian confirmation
- [ ] 4.3 Institutional approval (mandatory)
- [ ] 4.4 QR generation (opaque token)
- [ ] 4.5 PDF export
- [ ] 4.6 Gate QR scanner (IN/OUT verification)
- [ ] 5.1 Notification persistence (read/unread)
- [ ] 5.2 Campus alert deduplication
- [ ] 5.3 Role-specific navigation
- [ ] 6.1 Build + typecheck
- [ ] 6.2 Unit tests
- [ ] 6.3 Integration tests
- [ ] 6.4 E2E tests
- [ ] 6.5 Security regression tests
Last updated: 2026-12-24
Branch: guardian-overhaul
Base commit: 82e976303 (monitoring main merged)

## Tracking
Last updated: 2026-12-24
Branch: guardian-overhaul
Base commit: 82e976303 (monitoring main merged)
