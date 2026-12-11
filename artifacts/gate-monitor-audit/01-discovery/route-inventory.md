# Gate Monitor — Route Inventory
_Evidence-driven, generated 2026-12-11. 1110 `route.ts` handler files under `src/app/`; HTTP methods scraped via `grep` of each file's exports (`export (async )?function <METHOD>` / `export const <METHOD>`). `—` = no bare method export detected (may be wrapped in `withAuthorization`/`withMutationGuard` and exported differently — flagged, not confirmed)._

**Totals:** 1110 route handler files · 138 API groups (137 top-level under `src/app/api/` + 1 under `src/app/(sysadmin)/api/`) · 645 page files (`src/app/**/page.tsx`)_

## API route handlers (by top-level group, alphabetical)

### `/academic` — 4 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/academic/catalogs/route.ts` | GET, POST, PATCH |
| `api/academic/deadlines/route.ts` | GET, POST, PATCH |
| `api/academic/promote/route.ts` | POST |
| `api/academic/students/[id]/history/route.ts` | GET, POST |

### `/academic-automation` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/academic-automation/route.ts` | GET, POST |

### `/academic-status` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/academic-status/pending/route.ts` | GET, POST |
| `api/academic-status/route.ts` | GET, POST |

### `/access-requests` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/access-requests/[id]/decide/route.ts` | POST |
| `api/access-requests/route.ts` | GET, POST |

### `/achievements` — 5 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/achievements/[id]/share/route.ts` | POST |
| `api/achievements/award/route.ts` | POST |
| `api/achievements/me/route.ts` | GET |
| `api/achievements/share/[token]/route.ts` | GET |
| `api/achievements/templates/route.ts` | GET |

### `/actions` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/actions/route.ts` | POST |

### `/activity` — 5 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/activity/authority-add/route.ts` | POST |
| `api/activity/me/[id]/read/route.ts` | POST |
| `api/activity/me/archive/route.ts` | POST |
| `api/activity/me/route.ts` | GET |
| `api/activity/me/summary/route.ts` | GET |

### `/admin` — 222 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/admin/academic-automation/route.ts` | GET, POST |
| `api/admin/academic/route.ts` | GET |
| `api/admin/access/overview/route.ts` | GET |
| `api/admin/achievements/verify/route.ts` | POST |
| `api/admin/actions/route.ts` | POST |
| `api/admin/alerts/overview/route.ts` | GET |
| `api/admin/alerts/route.ts` | GET, POST |
| `api/admin/alerts/rules/route.ts` | GET, POST, PATCH |
| `api/admin/alerts/runbooks/overview/route.ts` | GET |
| `api/admin/alerts/safety/overview/route.ts` | GET |
| `api/admin/alerts/stream/route.ts` | GET |
| `api/admin/allocation-windows/[id]/toggle/route.ts` | PATCH |
| `api/admin/allocation-windows/route.ts` | GET |
| `api/admin/alumni/overview/route.ts` | GET |
| `api/admin/alumni/route.ts` | GET, POST |
| `api/admin/analytics/alyze/route.ts` | GET |
| `api/admin/analytics/live/route.ts` | GET |
| `api/admin/analytics/route.ts` | POST, GET |
| `api/admin/analytics/users/engagement/route.ts` | GET |
| `api/admin/analytics/users/inactive/route.ts` | GET |
| `api/admin/analytics/users/trends/route.ts` | GET |
| `api/admin/announcements/[id]/route.ts` | GET, PATCH, DELETE |
| `api/admin/announcements/route.ts` | GET, POST |
| `api/admin/anti-ragging-alert-config/route.ts` | GET, PATCH |
| `api/admin/anti-ragging-config/route.ts` | GET, POST |
| `api/admin/approval-password-status/[userId]/route.ts` | GET |
| `api/admin/assignment-tree/route.ts` | GET, POST |
| `api/admin/attendance/bulk-import/route.ts` | GET, POST |
| `api/admin/attendance/route.ts` | GET, POST |
| `api/admin/audit-logs/route.ts` | GET |
| `api/admin/audit/export/route.ts` | GET |
| `api/admin/audit/route.ts` | GET |
| `api/admin/audit/stats/route.ts` | GET |
| `api/admin/auto-assign/apply/route.ts` | POST |
| `api/admin/automation/deployments/overview/route.ts` | GET |
| `api/admin/automation/jobs/overview/route.ts` | GET |
| `api/admin/automation/maintenance/overview/route.ts` | GET |
| `api/admin/backup/route.ts` | GET, POST |
| `api/admin/backup/stats/route.ts` | GET |
| `api/admin/backup/verify/route.ts` | GET, POST |
| `api/admin/branch-regulation-bindings/[branchCode]/[regulationCode]/window/route.ts` | PATCH |
| `api/admin/branches/[code]/assignment-mode/route.ts` | PATCH |
| `api/admin/branches/route.ts` | GET, POST |
| `api/admin/cases/route.ts` | GET, POST |
| `api/admin/categories/route.ts` | GET |
| `api/admin/circulars/route.ts` | GET, POST |
| `api/admin/classes/route.ts` | GET, POST |
| `api/admin/complaint-categories/[code]/route.ts` | PATCH |
| `api/admin/complaint-categories/route.ts` | GET |
| `api/admin/complaints/categories/route.ts` | GET, POST |
| `api/admin/complaints/chains/route.ts` | GET, POST |
| `api/admin/compliance/anonymize/route.ts` | POST |
| `api/admin/compliance/export/route.ts` | POST |
| `api/admin/compliance/report/route.ts` | GET |
| `api/admin/config-center/overview/route.ts` | GET |
| `api/admin/consent/stats/route.ts` | GET |
| `api/admin/curricula/parse-pdf/route.ts` | POST |
| `api/admin/curricula/route.ts` | POST |
| `api/admin/dashboard/route.ts` | GET |
| `api/admin/data/overview/route.ts` | GET |
| `api/admin/delegation-rules/[id]/route.ts` | PATCH, DELETE |
| `api/admin/delegation-rules/route.ts` | GET, POST |
| `api/admin/departments/[id]/route.ts` | GET |
| `api/admin/departments/bulk/commit/route.ts` | POST |
| `api/admin/departments/bulk/validate/route.ts` | POST |
| `api/admin/departments/route.ts` | GET, POST, PATCH, DELETE |
| `api/admin/deployments/overview/route.ts` | GET |
| `api/admin/deployments/route.ts` | POST |
| `api/admin/device-settings/[id]/route.ts` | PATCH |
| `api/admin/device-settings/route.ts` | GET |
| `api/admin/digital-twin/route.ts` | GET |
| `api/admin/disk-status/route.ts` | GET |
| `api/admin/equivalency-maps/route.ts` | GET, POST |
| `api/admin/events/route.ts` | GET, POST |
| `api/admin/exceptions/route.ts` | GET |
| `api/admin/export/route.ts` | GET, POST |
| `api/admin/faculty-tracking/monthly/route.ts` | GET |
| `api/admin/gate-device-configuration/route.ts` | GET |
| `api/admin/gates/[id]/metrics/route.ts` | GET |
| `api/admin/gates/[id]/route.ts` | GET, PATCH |
| `api/admin/gates/devices/overview/route.ts` | GET |
| `api/admin/gates/route.ts` | GET, POST |
| `api/admin/gates/schedule/route.ts` | GET, POST, PATCH |
| `api/admin/generic/route.ts` | GET, POST |
| `api/admin/governance/audit/overview/route.ts` | GET |
| `api/admin/governance/compliance/overview/route.ts` | GET |
| `api/admin/health/full/route.ts` | GET |
| `api/admin/health/overview/route.ts` | GET |
| `api/admin/health/route.ts` | GET, POST |
| `api/admin/holidays/bulk/commit/route.ts` | POST |
| `api/admin/holidays/bulk/validate/route.ts` | POST |
| `api/admin/holidays/route.ts` | GET, POST, DELETE |
| `api/admin/hostel-tickets/route.ts` | GET |
| `api/admin/identity/people/overview/route.ts` | GET |
| `api/admin/institutional-configuration/route.ts` | GET |
| `api/admin/jobs/[id]/route.ts` | PATCH |
| `api/admin/jobs/[id]/run/route.ts` | POST |
| `api/admin/jobs/overview/route.ts` | GET |
| `api/admin/jobs/route.ts` | GET |
| `api/admin/kb/documents/route.ts` | POST |
| `api/admin/kb/route.ts` | GET, POST |
| `api/admin/kiosk/route.ts` | GET, PATCH |
| `api/admin/ldap/sync/route.ts` | POST |
| `api/admin/lockdown/attempts/route.ts` | GET |
| `api/admin/lockdown/drill/route.ts` | POST |
| `api/admin/lockdown/route.ts` | GET, POST, PATCH, DELETE |
| `api/admin/lockdown/stream/route.ts` | GET |
| `api/admin/maintenance/overview/route.ts` | GET |
| `api/admin/maintenance/route.ts` | GET, POST, PATCH, DELETE |
| `api/admin/manual-binding/activate/route.ts` | POST |
| `api/admin/mess-finalize/route.ts` | POST |
| `api/admin/mess/analytics/route.ts` | GET, POST |
| `api/admin/mess/days/route.ts` | GET, POST |
| `api/admin/mess/items/route.ts` | GET, POST |
| `api/admin/mess/today/route.ts` | GET, POST |
| `api/admin/monitoring/health/overview/route.ts` | GET |
| `api/admin/monitoring/route.ts` | GET |
| `api/admin/navigation/route.ts` | GET |
| `api/admin/notification-settings/route.ts` | GET |
| `api/admin/notifications/route.ts` | GET, POST, PATCH, DELETE |
| `api/admin/occupancy/route.ts` | GET, POST |
| `api/admin/ops/route.ts` | GET, POST |
| `api/admin/overview/route.ts` | GET |
| `api/admin/parents/route.ts` | GET, POST |
| `api/admin/passes/route.ts` | GET, POST |
| `api/admin/people/[id]/route.ts` | GET |
| `api/admin/people/overview/route.ts` | GET |
| `api/admin/permission-policies/route.ts` | GET |
| `api/admin/platform/feature-flags/[key]/route.ts` | PATCH |
| `api/admin/platform/feature-flags/overview/route.ts` | GET |
| `api/admin/platform/feature-flags/route.ts` | POST |
| `api/admin/platform/integrations/overview/route.ts` | GET |
| `api/admin/platform/notifications/overview/route.ts` | GET |
| `api/admin/platform/reasons/overview/route.ts` | GET |
| `api/admin/platform/system/overview/route.ts` | GET |
| `api/admin/platform/webhooks/overview/route.ts` | GET |
| `api/admin/presence/route.ts` | GET |
| `api/admin/profile/appearance/route.ts` | GET, POST |
| `api/admin/profile/personal/route.ts` | GET, POST |
| `api/admin/profile/route.ts` | GET, POST |
| `api/admin/profile/security/route.ts` | GET, POST |
| `api/admin/promotions/overview/route.ts` | GET |
| `api/admin/promotions/route.ts` | POST |
| `api/admin/reference/departments/overview/route.ts` | GET |
| `api/admin/reference/hostel-tickets/overview/route.ts` | GET |
| `api/admin/registrations/verify/route.ts` | POST |
| `api/admin/regulations/clone/route.ts` | POST |
| `api/admin/reports/route.ts` | GET, POST |
| `api/admin/retention-policies/route.ts` | GET, PATCH |
| `api/admin/retention/run/route.ts` | POST |
| `api/admin/role-requests/[id]/route.ts` | PATCH |
| `api/admin/role-requests/route.ts` | GET, POST |
| `api/admin/roles/delegate/route.ts` | GET, POST |
| `api/admin/roles/route.ts` | GET, POST |
| `api/admin/roster/override/route.ts` | POST |
| `api/admin/roster/rebalance/route.ts` | POST |
| `api/admin/rosters/assign/route.ts` | POST |
| `api/admin/rosters/route.ts` | GET |
| `api/admin/safety/overview/route.ts` | GET |
| `api/admin/scheduled-jobs/route.ts` | GET |
| `api/admin/scheduling/apply/route.ts` | POST |
| `api/admin/scheduling/route.ts` | GET, POST |
| `api/admin/scheduling/suggestions/route.ts` | GET |
| `api/admin/security/ip-allowlist/route.ts` | POST |
| `api/admin/security/lockout/route.ts` | GET, POST |
| `api/admin/security/password-policy/route.ts` | GET, PATCH |
| `api/admin/security/stats/route.ts` | GET |
| `api/admin/sessions/[id]/route.ts` | DELETE |
| `api/admin/sessions/geo/route.ts` | GET |
| `api/admin/sessions/locations/route.ts` | GET |
| `api/admin/sessions/revoke-all/route.ts` | POST |
| `api/admin/sessions/route.ts` | GET |
| `api/admin/settings/route.ts` | GET, POST, PATCH, DELETE |
| `api/admin/shifts/route.ts` | GET, POST, PATCH, DELETE |
| `api/admin/sms/compose/route.ts` | POST |
| `api/admin/sms/queue/[id]/retry/route.ts` | POST |
| `api/admin/sms/queue/[id]/route.ts` | GET, DELETE |
| `api/admin/sms/queue/route.ts` | GET |
| `api/admin/sms/stats/route.ts` | GET |
| `api/admin/sms/templates/[code]/route.ts` | GET, PATCH |
| `api/admin/sms/templates/route.ts` | GET |
| `api/admin/staff-tracking/monthly/route.ts` | GET |
| `api/admin/staff/harness/route.ts` | POST |
| `api/admin/staff/route.ts` | GET, POST |
| `api/admin/staff/state/route.ts` | GET |
| `api/admin/staff/verify/route.ts` | POST |
| `api/admin/steward/circulars/issue-or-recall/route.ts` | POST |
| `api/admin/steward/delegates/activate/route.ts` | POST |
| `api/admin/steward/drafts/lint-and-submit/route.ts` | POST |
| `api/admin/steward/harness/route.ts` | POST |
| `api/admin/steward/state/route.ts` | GET |
| `api/admin/student-representatives/[id]/route.ts` | DELETE |
| `api/admin/student-representatives/route.ts` | GET, POST |
| `api/admin/students/import/route.ts` | GET, POST |
| `api/admin/students/route.ts` | GET, POST |
| `api/admin/subjects/route.ts` | GET, POST |
| `api/admin/support/metrics/route.ts` | GET |
| `api/admin/support/route.ts` | GET, POST |
| `api/admin/support/tickets/[id]/comments/route.ts` | GET, POST |
| `api/admin/support/tickets/[id]/route.ts` | PATCH |
| `api/admin/support/tickets/route.ts` | GET |
| `api/admin/sustainability/history/route.ts` | GET |
| `api/admin/sustainability/route.ts` | GET |
| `api/admin/tables/route.ts` | GET |
| `api/admin/test/route.ts` | GET, POST |
| `api/admin/ueba/route.ts` | GET, POST |
| `api/admin/users/[id]/enrollment-code/route.ts` | POST |
| `api/admin/users/[id]/mobile-enrollment/route.ts` | POST |
| `api/admin/users/[id]/reset-password/route.ts` | POST |
| `api/admin/users/[id]/roles/route.ts` | GET, POST |
| `api/admin/users/[id]/route.ts` | GET, PATCH |
| `api/admin/users/bulk/commit/route.ts` | POST |
| `api/admin/users/bulk/validate/route.ts` | POST |
| `api/admin/users/enrollment-codes/[id]/route.ts` | DELETE |
| `api/admin/users/enrollment-codes/route.ts` | GET |
| `api/admin/users/route.ts` | GET, POST |
| `api/admin/visitors/route.ts` | GET, POST |
| `api/admin/webhooks/route.ts` | GET, POST, PATCH, DELETE |
| `api/admin/worker-shifts/monthly/route.ts` | GET |
| `api/admin/workers/route.ts` | GET, POST |
| `api/admin/workflow-configuration/route.ts` | GET |
| `api/admin/workforce/attendance/route.ts` | GET, POST |

### `/agent` — 3 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/agent/circular-workflow/route.ts` | POST |
| `api/agent/llm-circuit/route.ts` | GET |
| `api/agent/vision/route.ts` | POST |

### `/ai` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/ai/documents/route.ts` | POST |

### `/alerts` — 3 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/alerts/[id]/route.ts` | GET, PATCH |
| `api/alerts/assign/route.ts` | POST |
| `api/alerts/route.ts` | GET |

### `/analytics` — 21 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/analytics/advanced/route.ts` | GET |
| `api/analytics/campus/route.ts` | GET |
| `api/analytics/daily-stats/route.ts` | GET |
| `api/analytics/daily/route.ts` | GET |
| `api/analytics/enhanced/route.ts` | GET |
| `api/analytics/export/route.ts` | GET |
| `api/analytics/occupancy/retrain/route.ts` | POST |
| `api/analytics/occupancy/route.ts` | GET |
| `api/analytics/predictions/history/route.ts` | GET |
| `api/analytics/predictions/retrain/route.ts` | POST |
| `api/analytics/predictions/route.ts` | GET |
| `api/analytics/reports/[id]/route.ts` | DELETE |
| `api/analytics/reports/[id]/run/route.ts` | POST |
| `api/analytics/reports/route.ts` | GET, POST |
| `api/analytics/sustainability/retrain/route.ts` | POST |
| `api/analytics/sustainability/route.ts` | GET |
| `api/analytics/traffic/retrain/route.ts` | POST |
| `api/analytics/traffic/route.ts` | GET |
| `api/analytics/visitors/route.ts` | GET |
| `api/analytics/webhooks/retrain/route.ts` | POST |
| `api/analytics/webhooks/route.ts` | GET |

### `/announcements` — 4 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/announcements/[id]/dismiss/route.ts` | POST |
| `api/announcements/[id]/follow/route.ts` | GET, POST |
| `api/announcements/[id]/route.ts` | DELETE |
| `api/announcements/active/route.ts` | GET |

### `/anomalies` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/anomalies/[id]/action/route.ts` | POST |
| `api/anomalies/route.ts` | GET |

### `/anti-ragging` — 3 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/anti-ragging/cases/[id]/route.ts` | PATCH |
| `api/anti-ragging/cases/route.ts` | GET |
| `api/anti-ragging/report/route.ts` | POST |

### `/approver` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/approver/academics-department/route.ts` | GET, PATCH |
| `api/approver/decision-history/route.ts` | GET |

### `/assignments` — 5 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/assignments/[assignmentId]/bulk-grade/route.ts` | POST |
| `api/assignments/[assignmentId]/confirm-complete/route.ts` | POST |
| `api/assignments/[assignmentId]/grade/[studentId]/route.ts` | PATCH |
| `api/assignments/[assignmentId]/submit/route.ts` | POST |
| `api/assignments/route.ts` | GET, POST |

### `/attachments` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/attachments/storage-status/route.ts` | GET |

### `/attendance` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/attendance/condonation/[id]/route.ts` | POST |
| `api/attendance/hierarchy/route.ts` | GET |

### `/attendance_records` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/attendance_records/route.ts` | GET, POST |

### `/attention` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/attention/queue/route.ts` | GET |
| `api/attention/timeline/route.ts` | GET |

### `/audit` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/audit/photo-capture/route.ts` | POST |

### `/auth` — 18 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/auth/_drill/token-short/route.ts` | POST |
| `api/auth/approval-password/rotate/route.ts` | POST |
| `api/auth/approval-password/set/route.ts` | POST |
| `api/auth/bootstrap/route.ts` | GET, POST |
| `api/auth/change-password/route.ts` | POST |
| `api/auth/heartbeat/route.ts` | POST |
| `api/auth/lock/route.ts` | POST |
| `api/auth/login/route.ts` | POST |
| `api/auth/logout-all/route.ts` | POST |
| `api/auth/logout/route.ts` | POST |
| `api/auth/passkeys/authenticate/options/route.ts` | POST |
| `api/auth/passkeys/authenticate/verify/route.ts` | POST |
| `api/auth/passkeys/register/options/route.ts` | POST |
| `api/auth/passkeys/register/verify/route.ts` | POST |
| `api/auth/refresh/route.ts` | POST |
| `api/auth/reset-password/route.ts` | POST |
| `api/auth/session/route.ts` | GET |
| `api/auth/step-up/route.ts` | POST |

### `/bot` — 5 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/bot/chat/route.ts` | POST |
| `api/bot/feedback/route.ts` | POST |
| `api/bot/session/current/route.ts` | GET |
| `api/bot/telegram-sync/route.ts` | GET, POST |
| `api/bot/telegram-verify/route.ts` | POST |

### `/brand` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/brand/logo/route.ts` | GET |

### `/calendar` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/calendar/me/route.ts` | GET |
| `api/calendar/today/route.ts` | GET |

### `/campus` — 20 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/campus/achievements/route.ts` | GET |
| `api/campus/assistant/route.ts` | POST |
| `api/campus/communities/[id]/join/route.ts` | POST |
| `api/campus/communities/[id]/leave/route.ts` | POST |
| `api/campus/communities/[id]/moderate/route.ts` | POST |
| `api/campus/communities/[id]/posts/route.ts` | GET, POST |
| `api/campus/communities/[id]/report/route.ts` | POST |
| `api/campus/communities/[id]/route.ts` | GET |
| `api/campus/communities/route.ts` | GET, POST |
| `api/campus/events/[id]/attend/route.ts` | POST |
| `api/campus/events/[id]/feedback/route.ts` | POST |
| `api/campus/events/[id]/register/route.ts` | POST |
| `api/campus/events/[id]/route.ts` | GET |
| `api/campus/events/me/registrations/route.ts` | GET |
| `api/campus/events/route.ts` | GET |
| `api/campus/feed/route.ts` | GET |
| `api/campus/goals/[id]/complete/route.ts` | POST |
| `api/campus/goals/route.ts` | GET, POST |
| `api/campus/me/route.ts` | GET |
| `api/campus/recap/route.ts` | GET |

### `/campus-boundary` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/campus-boundary/route.ts` | GET |

### `/campus-extra` — 8 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/campus-extra/analytics/route.ts` | GET |
| `api/campus-extra/calendar/route.ts` | GET, POST |
| `api/campus-extra/feedback/route.ts` | GET, POST |
| `api/campus-extra/handover/route.ts` | GET, POST |
| `api/campus-extra/knowledge/route.ts` | GET, POST |
| `api/campus-extra/portfolio/route.ts` | GET |
| `api/campus-extra/saved-views/route.ts` | GET, POST, DELETE |
| `api/campus-extra/task-drafts/route.ts` | GET, POST, DELETE |

### `/campus-feed` — 6 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/campus-feed/[id]/dismiss/route.ts` | POST |
| `api/campus-feed/[id]/seen/route.ts` | POST |
| `api/campus-feed/drafts/[id]/publish/route.ts` | POST |
| `api/campus-feed/ingest-pdf/route.ts` | POST |
| `api/campus-feed/me/route.ts` | GET |
| `api/campus-feed/me/summary/route.ts` | GET |

### `/caretaker` — 7 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/caretaker/maintenance/route.ts` | GET |
| `api/caretaker/mess/check-on/route.ts` | POST |
| `api/caretaker/mess/presence/route.ts` | GET, POST |
| `api/caretaker/mess/report/route.ts` | POST |
| `api/caretaker/mess/route.ts` | GET |
| `api/caretaker/students/route.ts` | GET |
| `api/caretaker/summary/route.ts` | GET |

### `/cases` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/cases/[id]/route.ts` | GET, POST |
| `api/cases/route.ts` | POST, GET |

### `/chat` — 15 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/chat/announcements/dispatch/route.ts` | POST |
| `api/chat/announcements/prepare/route.ts` | POST |
| `api/chat/capabilities/route.ts` | GET |
| `api/chat/doubts/[doubtId]/reply/route.ts` | POST |
| `api/chat/doubts/[doubtId]/route/route.ts` | POST |
| `api/chat/groups/[groupId]/doubts/route.ts` | GET, POST |
| `api/chat/groups/[groupId]/messages/route.ts` | GET, POST |
| `api/chat/groups/[groupId]/settings/route.ts` | PATCH |
| `api/chat/groups/[groupId]/stream/route.ts` | GET |
| `api/chat/groups/route.ts` | GET, POST |
| `api/chat/knowledge/route.ts` | GET, POST |
| `api/chat/messages/[messageId]/noted/route.ts` | POST |
| `api/chat/messages/[messageId]/reactions/route.ts` | POST |
| `api/chat/messages/[messageId]/recall/route.ts` | POST |
| `api/chat/messages/[messageId]/redact/route.ts` | POST |

### `/circulars` — 9 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/circulars/[id]/compliance/route.ts` | GET |
| `api/circulars/[id]/decide/route.ts` | POST |
| `api/circulars/[id]/noted/route.ts` | POST |
| `api/circulars/[id]/relay/route.ts` | POST |
| `api/circulars/[id]/remind/route.ts` | POST |
| `api/circulars/my-inbox/route.ts` | GET |
| `api/circulars/ocr-classify/route.ts` | POST |
| `api/circulars/route.ts` | GET, POST |
| `api/circulars/share/[token]/route.ts` | GET |

### `/class` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/class/[id]/leaderboard.csv/route.ts` | GET |
| `api/class/[id]/leaderboard/route.ts` | GET |

### `/class-coordinators` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/class-coordinators/route.ts` | GET, POST |

### `/class-level-issues` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/class-level-issues/[id]/resolve/route.ts` | POST |
| `api/class-level-issues/route.ts` | GET, POST |

### `/class-messages` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/class-messages/[id]/release/route.ts` | POST |
| `api/class-messages/route.ts` | POST, GET |

### `/class-requests` — 6 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/class-requests/[id]/interest/route.ts` | POST |
| `api/class-requests/[id]/metrics.csv/route.ts` | GET |
| `api/class-requests/[id]/metrics/route.ts` | GET |
| `api/class-requests/[id]/resolve/route.ts` | POST |
| `api/class-requests/[id]/schedule/route.ts` | POST |
| `api/class-requests/route.ts` | POST, GET |

### `/class-sessions` — 9 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/class-sessions/[sessionId]/confirm/route.ts` | POST |
| `api/class-sessions/[sessionId]/review/route.ts` | POST |
| `api/class-sessions/[sessionId]/route.ts` | GET |
| `api/class-sessions/confirm-bulk/route.ts` | POST |
| `api/class-sessions/confirmations/today/route.ts` | GET |
| `api/class-sessions/live/route.ts` | GET |
| `api/class-sessions/reviews/[reviewId]/reply/route.ts` | POST |
| `api/class-sessions/reviews/[reviewId]/route.ts` | GET |
| `api/class-sessions/reviews/summary/route.ts` | GET |

### `/classes` — 4 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/classes/[id]/attendance/route.ts` | GET, POST |
| `api/classes/[id]/route.ts` | GET, PATCH, DELETE |
| `api/classes/[id]/students/route.ts` | GET |
| `api/classes/route.ts` | GET, POST |

### `/complaints` — 32 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/complaints/[id]/attachments/[attId]/route.ts` | GET, DELETE |
| `api/complaints/[id]/attachments/route.ts` | POST, GET |
| `api/complaints/[id]/call/route.ts` | POST |
| `api/complaints/[id]/cosign/route.ts` | POST |
| `api/complaints/[id]/feedback/route.ts` | POST |
| `api/complaints/[id]/reopen/route.ts` | POST |
| `api/complaints/[id]/route.ts` | GET, PATCH, DELETE |
| `api/complaints/[id]/timeline/route.ts` | GET |
| `api/complaints/[id]/viewers/route.ts` | GET |
| `api/complaints/analytics/domain-breakdown/route.ts` | GET |
| `api/complaints/analytics/satisfaction/route.ts` | GET |
| `api/complaints/analytics/sla-breaches/route.ts` | GET |
| `api/complaints/analytics/summary/route.ts` | GET |
| `api/complaints/audit/trail/route.ts` | GET |
| `api/complaints/categories/route.ts` | GET |
| `api/complaints/config/features/route.ts` | GET |
| `api/complaints/config/health/route.ts` | GET |
| `api/complaints/config/notifications/route.ts` | GET |
| `api/complaints/config/permissions/route.ts` | GET |
| `api/complaints/config/priorities/route.ts` | GET |
| `api/complaints/config/routing/route.ts` | GET |
| `api/complaints/config/sla/route.ts` | GET |
| `api/complaints/config/version/route.ts` | GET |
| `api/complaints/export/advanced/route.ts` | GET |
| `api/complaints/metrics/daily/route.ts` | GET |
| `api/complaints/metrics/roles/route.ts` | GET |
| `api/complaints/monthly-review/route.ts` | GET |
| `api/complaints/notices/route.ts` | GET |
| `api/complaints/route.ts` | GET, POST |
| `api/complaints/search/route.ts` | GET |
| `api/complaints/tags/route.ts` | GET |
| `api/complaints/watchlist/route.ts` | GET |

### `/conduct` — 4 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/conduct/events/route.ts` | GET |
| `api/conduct/flags/[userId]/clear/route.ts` | POST |
| `api/conduct/flags/[userId]/route.ts` | GET |
| `api/conduct/flags/[userId]/set/route.ts` | POST |

### `/config` — 11 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/config/catalog/route.ts` | GET |
| `api/config/college-info/route.ts` | GET, PATCH |
| `api/config/custom-reasons/[id]/route.ts` | PATCH, DELETE |
| `api/config/custom-reasons/route.ts` | GET, POST |
| `api/config/emergency-contacts/route.ts` | POST |
| `api/config/exit-reasons/route.ts` | GET, POST, PATCH, DELETE |
| `api/config/navigation/route.ts` | GET, POST, PATCH, DELETE |
| `api/config/pass-types/route.ts` | GET, PATCH |
| `api/config/roles/route.ts` | GET, POST, PATCH, DELETE |
| `api/config/student-rules/route.ts` | GET, POST, PUT |
| `api/config/subjects/route.ts` | GET |

### `/confirmations` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/confirmations/[id]/decide/route.ts` | POST |
| `api/confirmations/me/route.ts` | GET |

### `/cron` — 32 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/cron/academic-automation/route.ts` | POST |
| `api/cron/alerts-eval/route.ts` | POST |
| `api/cron/assignment-due-reminders/route.ts` | POST |
| `api/cron/audit-chain/route.ts` | POST |
| `api/cron/audit-rotate/route.ts` | POST |
| `api/cron/birthday-check/route.ts` | POST |
| `api/cron/class-confirmation-prompts/route.ts` | POST |
| `api/cron/class-issue-aggregation/route.ts` | POST |
| `api/cron/class-message-release/route.ts` | POST |
| `api/cron/class-reminders/route.ts` | POST |
| `api/cron/class-review-prompt/route.ts` | POST |
| `api/cron/complaint-sla-sweep/route.ts` | POST |
| `api/cron/complaint-triage/route.ts` | POST |
| `api/cron/dispatch-notifications/route.ts` | POST |
| `api/cron/exam-eligibility-manifest/route.ts` | POST |
| `api/cron/expire-passes/route.ts` | POST |
| `api/cron/face-time-reconcile/route.ts` | GET |
| `api/cron/faculty-review/route.ts` | POST |
| `api/cron/gate-reconcile/route.ts` | POST |
| `api/cron/leave-chain/route.ts` | POST |
| `api/cron/mess-event-tokens/route.ts` | POST |
| `api/cron/mess-finalize/route.ts` | POST |
| `api/cron/mess-no-show-check/route.ts` | POST |
| `api/cron/mess-reconcile/route.ts` | POST |
| `api/cron/mess-reminder/route.ts` | POST |
| `api/cron/mess-review-digest/route.ts` | POST |
| `api/cron/mess-review-retention/route.ts` | POST |
| `api/cron/mess-token-cleanup/route.ts` | POST |
| `api/cron/register-open/route.ts` | POST |
| `api/cron/reports/route.ts` | GET |
| `api/cron/silence-ticker/route.ts` | GET |
| `api/cron/sla-breach/route.ts` | POST |

### `/dashboard` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/dashboard/hostel/route.ts` | GET |

### `/delegations` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/delegations/graph/route.ts` | GET |

### `/departments` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/departments/[dept]/classes/route.ts` | GET |
| `api/departments/route.ts` | POST, PATCH, DELETE, GET |

### `/deployment` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/deployment/logs/route.ts` | GET |

### `/deputy-warden` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/deputy-warden/delegation/route.ts` | GET |

### `/dev` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/dev/contact/route.ts` | POST, GET |

### `/directory` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/directory/route.ts` | GET |

### `/disputes` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/disputes/route.ts` | GET, POST |

### `/docs` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/docs/route.ts` | GET |

### `/duty-schedule` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/duty-schedule/route.ts` | GET, POST |

### `/emergency` — 4 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/emergency/alerts/[id]/acknowledge/route.ts` | PATCH |
| `api/emergency/alerts/[id]/resolve/route.ts` | PATCH |
| `api/emergency/alerts/route.ts` | GET |
| `api/emergency/sos/route.ts` | POST, GET |

### `/engagement` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/engagement/achievements/review/route.ts` | GET |

### `/exam` — 9 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/exam/access-exceptions/route.ts` | GET, POST, PATCH |
| `api/exam/access/route.ts` | GET, POST |
| `api/exam/candidate-attendance/route.ts` | GET |
| `api/exam/eligibility-rules/route.ts` | GET, POST |
| `api/exam/hall-ticket-eligibility/route.ts` | GET |
| `api/exam/hall-tickets/generate/route.ts` | POST |
| `api/exam/results/process/route.ts` | POST |
| `api/exam/results/publish/route.ts` | POST |
| `api/exam/superintendent/route.ts` | GET |

### `/faculty` — 31 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/faculty/assignments/route.ts` | GET, POST |
| `api/faculty/attendance/amend/route.ts` | POST |
| `api/faculty/attendance/confirm/route.ts` | POST |
| `api/faculty/attendance/export/route.ts` | GET |
| `api/faculty/attendance/lock/route.ts` | POST |
| `api/faculty/attendance/roster/[studentId]/route.ts` | PATCH |
| `api/faculty/attendance/roster/route.ts` | GET |
| `api/faculty/attendance/route.ts` | GET |
| `api/faculty/attendance/session/route.ts` | GET, POST |
| `api/faculty/attendance/student-disputes/route.ts` | GET |
| `api/faculty/attendance/take/route.ts` | POST |
| `api/faculty/attendance/upcoming/route.ts` | GET |
| `api/faculty/bridge/reply/route.ts` | POST |
| `api/faculty/class/[id]/route.ts` | GET, POST |
| `api/faculty/evaluations/save/route.ts` | POST |
| `api/faculty/forms/submit/route.ts` | POST |
| `api/faculty/internal-exam/propose/route.ts` | GET, POST |
| `api/faculty/marks/correct/route.ts` | POST |
| `api/faculty/marks/route.ts` | GET, POST |
| `api/faculty/marks/submit/route.ts` | POST |
| `api/faculty/materials/route.ts` | GET, POST |
| `api/faculty/mentees/act/route.ts` | POST |
| `api/faculty/mentees/route.ts` | GET |
| `api/faculty/my-class/[id]/route.ts` | GET |
| `api/faculty/my-classes/route.ts` | GET |
| `api/faculty/profile/route.ts` | GET |
| `api/faculty/registrations/advise/route.ts` | POST |
| `api/faculty/route.ts` | GET |
| `api/faculty/state/gatekeeper/route.ts` | GET |
| `api/faculty/state/route.ts` | GET |
| `api/faculty/study-materials/route.ts` | GET, POST |

### `/faculty-assignments` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/faculty-assignments/[id]/route.ts` | DELETE |
| `api/faculty-assignments/route.ts` | GET, POST |

### `/family` — 6 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/family/consent/route.ts` | POST |
| `api/family/export/csv/route.ts` | GET |
| `api/family/harness/route.ts` | POST |
| `api/family/pay-dues/route.ts` | POST |
| `api/family/state/route.ts` | GET |
| `api/family/visitor/request/route.ts` | POST |

### `/features` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/features/route.ts` | GET |

### `/feedback` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/feedback/route.ts` | POST, GET |

### `/forms` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/forms/submit/route.ts` | POST |

### `/gate` — 12 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/gate/device-push/route.ts` | POST |
| `api/gate/devices/route.ts` | GET |
| `api/gate/events/route.ts` | GET, POST |
| `api/gate/logs/route.ts` | GET |
| `api/gate/scan/[id]/route.ts` | GET, PATCH |
| `api/gate/scan/mess/route.ts` | POST |
| `api/gate/scan/route.ts` | POST |
| `api/gate/stream/route.ts` | GET |
| `api/gate/verify-face/route.ts` | POST |
| `api/gate/verify-leave-chain/route.ts` | GET |
| `api/gate/verify-pass/route.ts` | GET, POST |
| `api/gate/verify-thumbprint/route.ts` | POST |

### `/gates` — 5 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/gates/[id]/route.ts` | PATCH, DELETE |
| `api/gates/route.ts` | GET, POST, PATCH, DELETE |
| `api/gates/schedule/[id]/route.ts` | PUT, DELETE |
| `api/gates/schedule/current/route.ts` | GET |
| `api/gates/schedule/route.ts` | GET, POST |

### `/guardian` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/guardian/links/reverify/route.ts` | POST |
| `api/guardian/verify/route.ts` | POST |

### `/harness` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/harness/route.ts` | POST |

### `/health` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/health/public/route.ts` | GET |
| `api/health/route.ts` | GET |

### `/hierarchy` — 3 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/hierarchy/relationships/[id]/route.ts` | PATCH, DELETE |
| `api/hierarchy/relationships/route.ts` | POST |
| `api/hierarchy/route.ts` | GET |

### `/hod` — 22 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/hod/attendance/performance/route.ts` | GET |
| `api/hod/class/[id]/set-cr/route.ts` | POST |
| `api/hod/classes/[id]/attendance/route.ts` | GET |
| `api/hod/contents/route.ts` | GET, POST |
| `api/hod/dashboard/route.ts` | GET |
| `api/hod/exam-review/route.ts` | GET, POST |
| `api/hod/faculty/[id]/classes/route.ts` | GET |
| `api/hod/faculty/route.ts` | GET |
| `api/hod/flexible-class/[id]/route.ts` | PATCH |
| `api/hod/os/approvals/1click/route.ts` | POST |
| `api/hod/os/bridge/escalate-oie/route.ts` | POST |
| `api/hod/os/bridge/reply/route.ts` | POST |
| `api/hod/os/circular/recall/route.ts` | POST |
| `api/hod/os/courses/action/route.ts` | POST |
| `api/hod/os/forms/submit/route.ts` | POST |
| `api/hod/os/state/route.ts` | GET |
| `api/hod/pulse/route.ts` | GET |
| `api/hod/registrations/approve/route.ts` | POST |
| `api/hod/retention/route.ts` | GET |
| `api/hod/schedule/route.ts` | GET, POST |
| `api/hod/students/attendance/route.ts` | GET |
| `api/hod/workforce/route.ts` | GET |

### `/home` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/home/generate/route.ts` | GET |
| `api/home/live/route.ts` | GET |

### `/hostel` — 15 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/hostel/blocks/[block]/rooms/route.ts` | GET |
| `api/hostel/blocks/[block]/students/route.ts` | GET |
| `api/hostel/blocks/route.ts` | GET |
| `api/hostel/bridge/reply-or-recall/route.ts` | POST |
| `api/hostel/config/draft-and-lint/route.ts` | POST |
| `api/hostel/hardware/reconcile/route.ts` | POST |
| `api/hostel/harness/route.ts` | POST |
| `api/hostel/housekeeping/route.ts` | GET, POST |
| `api/hostel/mess/rebate-or-bill/route.ts` | POST |
| `api/hostel/occupancy-heatmap/route.ts` | GET |
| `api/hostel/passes/action/route.ts` | POST |
| `api/hostel/returns-timeline/route.ts` | GET |
| `api/hostel/room-allotments/route.ts` | GET, POST |
| `api/hostel/state/route.ts` | GET |
| `api/hostel/tickets/sla/route.ts` | GET |

### `/hostel-manager` — 5 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/hostel-manager/housekeeping-tasks/route.ts` | GET |
| `api/hostel-manager/incidents/[id]/escalate/route.ts` | POST |
| `api/hostel-manager/incidents/route.ts` | GET, POST |
| `api/hostel-manager/rooms/allot/route.ts` | POST |
| `api/hostel-manager/summary/route.ts` | GET |

### `/hostel-roster` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/hostel-roster/route.ts` | — |

### `/hostel-structure` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/hostel-structure/route.ts` | GET, POST |

### `/hub` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/hub/student/route.ts` | GET |

### `/integrations` — 9 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/integrations/[id]/route.ts` | PATCH, DELETE |
| `api/integrations/[id]/sync/route.ts` | POST |
| `api/integrations/lms/attendance/route.ts` | POST |
| `api/integrations/lms/configure/route.ts` | POST |
| `api/integrations/lms/status/route.ts` | GET |
| `api/integrations/lms/sync/route.ts` | POST |
| `api/integrations/logs/route.ts` | GET |
| `api/integrations/route.ts` | GET, POST, PUT |
| `api/integrations/test/route.ts` | POST |

### `/lockdown` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/lockdown/active/route.ts` | GET |

### `/me` — 10 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/me/access-log/route.ts` | GET |
| `api/me/active-lockdown/route.ts` | GET |
| `api/me/consent/route.ts` | GET, POST |
| `api/me/health/route.ts` | GET |
| `api/me/presence/route.ts` | GET |
| `api/me/scope/route.ts` | GET |
| `api/me/sessions/[id]/revoke/route.ts` | POST |
| `api/me/sessions/revoke-others/route.ts` | POST |
| `api/me/sessions/route.ts` | GET |
| `api/me/workspace/route.ts` | GET |

### `/mess` — 68 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/mess/analytics/route.ts` | GET |
| `api/mess/arrivals/route.ts` | GET, POST |
| `api/mess/attendance/route.ts` | GET |
| `api/mess/bills/route.ts` | GET |
| `api/mess/consumption/route.ts` | GET |
| `api/mess/days/[id]/route.ts` | PATCH, DELETE |
| `api/mess/days/route.ts` | GET, POST |
| `api/mess/default/route.ts` | GET, PUT |
| `api/mess/events/[id]/token/[tokenId]/regenerate-code/route.ts` | POST |
| `api/mess/events/[id]/token/[tokenId]/unlock/route.ts` | POST |
| `api/mess/events/[id]/tokens/route.ts` | GET |
| `api/mess/history/route.ts` | GET |
| `api/mess/interest-polls/[id]/close/route.ts` | POST |
| `api/mess/interest-polls/[id]/result/route.ts` | GET |
| `api/mess/interest-polls/[id]/vote/route.ts` | POST |
| `api/mess/interest-polls/route.ts` | GET, POST |
| `api/mess/inventory/route.ts` | GET |
| `api/mess/issues/route.ts` | GET, POST |
| `api/mess/live/route.ts` | GET |
| `api/mess/meal-counts/route.ts` | GET |
| `api/mess/meal-tokens/[mealDayId]/route.ts` | GET |
| `api/mess/menu-items/[id]/interest-poll/results/route.ts` | GET |
| `api/mess/menu-items/[id]/interest-poll/route.ts` | POST |
| `api/mess/menu-items/[id]/interest/route.ts` | POST |
| `api/mess/menu-items/[id]/route.ts` | PATCH, DELETE |
| `api/mess/menu-items/route.ts` | GET, POST |
| `api/mess/menu/[id]/publish/route.ts` | POST |
| `api/mess/menu/catalog/route.ts` | GET |
| `api/mess/menu/route.ts` | GET |
| `api/mess/menus/[id]/items/route.ts` | POST |
| `api/mess/menus/route.ts` | GET |
| `api/mess/my-qr/route.ts` | GET |
| `api/mess/my-token/route.ts` | GET |
| `api/mess/operational-requests/route.ts` | GET, POST |
| `api/mess/preference/route.ts` | GET, POST |
| `api/mess/reconcile/route.ts` | GET, POST |
| `api/mess/register/route.ts` | POST |
| `api/mess/reviews/[id]/reply/route.ts` | POST |
| `api/mess/reviews/[id]/route.ts` | PATCH, DELETE |
| `api/mess/reviews/aggregate/route.ts` | GET |
| `api/mess/reviews/export/route.ts` | GET |
| `api/mess/reviews/route.ts` | GET, POST |
| `api/mess/reviews/summary/route.ts` | GET |
| `api/mess/reviews/today/route.ts` | GET |
| `api/mess/reviews/trends/route.ts` | GET |
| `api/mess/revoke/route.ts` | POST |
| `api/mess/serve/route.ts` | POST |
| `api/mess/special-events/[id]/interests/counts/route.ts` | GET |
| `api/mess/special-events/[id]/interests/route.ts` | POST |
| `api/mess/special-events/[id]/route.ts` | PATCH |
| `api/mess/special-events/[id]/token/audit/route.ts` | GET |
| `api/mess/special-events/[id]/token/revoke/route.ts` | POST |
| `api/mess/special-events/[id]/token/route.ts` | GET |
| `api/mess/special-events/[id]/token/verify/route.ts` | POST |
| `api/mess/special-events/route.ts` | GET, POST |
| `api/mess/special-items/[id]/close/route.ts` | POST |
| `api/mess/special-items/route.ts` | GET, POST |
| `api/mess/token/[code]/regenerate/route.ts` | POST |
| `api/mess/token/[code]/revoke/route.ts` | POST |
| `api/mess/token/[code]/route.ts` | GET |
| `api/mess/token/[code]/send-sms/route.ts` | POST |
| `api/mess/token/bulk-revoke/route.ts` | POST |
| `api/mess/token/verify/route.ts` | GET |
| `api/mess/tokens/[block]/route.ts` | GET |
| `api/mess/tokens/anomaly/route.ts` | GET |
| `api/mess/tokens/id/route.ts` | GET |
| `api/mess/tokens/redeem/route.ts` | POST |
| `api/mess/violations/route.ts` | GET, POST |

### `/metrics` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/metrics/route.ts` | GET |

### `/mobile` — 5 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/mobile/[...path]/route.ts` | GET, POST |
| `api/mobile/history/route.ts` | GET |
| `api/mobile/idcard/route.ts` | GET |
| `api/mobile/login/route.ts` | POST |
| `api/mobile/profile/route.ts` | GET |

### `/monitoring` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/monitoring/heartbeats/route.ts` | GET |

### `/movements` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/movements/csv/route.ts` | GET |
| `api/movements/feed/route.ts` | GET |

### `/muster` — 4 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/muster/[id]/checkin/route.ts` | POST |
| `api/muster/[id]/close/route.ts` | POST |
| `api/muster/active/route.ts` | GET |
| `api/muster/start/route.ts` | POST |

### `/my` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/my/pass-notifications/route.ts` | GET |

### `/notifications` — 5 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/notifications/[id]/route.ts` | PATCH |
| `api/notifications/preferences/route.ts` | GET, PUT, POST |
| `api/notifications/read-all/route.ts` | POST |
| `api/notifications/route.ts` | GET |
| `api/notifications/stream/route.ts` | GET |

### `/occupancy` — 4 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/occupancy/current/route.ts` | GET |
| `api/occupancy/history/route.ts` | GET |
| `api/occupancy/presence-matrix/route.ts` | GET |
| `api/occupancy/stream/route.ts` | GET |

### `/oie` — 7 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/oie/bridge/reply-or-recall/route.ts` | POST |
| `api/oie/harness/route.ts` | POST |
| `api/oie/queue/route.ts` | GET |
| `api/oie/rcrv/process/route.ts` | POST |
| `api/oie/regulations/draft-and-lint/route.ts` | POST |
| `api/oie/results/publish-or-hold/route.ts` | POST |
| `api/oie/state/route.ts` | GET |

### `/onboarding` — 3 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/onboarding/complete/route.ts` | POST |
| `api/onboarding/next/route.ts` | GET |
| `api/onboarding/status/route.ts` | GET |

### `/operator` — 21 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/operator/advanced/route.ts` | GET, POST |
| `api/operator/claim-gate/route.ts` | POST |
| `api/operator/entry-type/route.ts` | POST |
| `api/operator/gate/device-health/route.ts` | POST |
| `api/operator/kiosk-session/route.ts` | POST, GET |
| `api/operator/last-scan/route.ts` | GET |
| `api/operator/location/route.ts` | POST |
| `api/operator/lookup/route.ts` | GET |
| `api/operator/manual-entry/route.ts` | POST, GET |
| `api/operator/mode/route.ts` | GET, POST |
| `api/operator/my-schedule/route.ts` | GET |
| `api/operator/passes/batch-verify/route.ts` | POST |
| `api/operator/recent-scans/summary/route.ts` | GET |
| `api/operator/register-thumbprint/route.ts` | POST |
| `api/operator/scans/[id]/category/route.ts` | PATCH |
| `api/operator/scans/[id]/edits/route.ts` | GET |
| `api/operator/security-presence/route.ts` | GET |
| `api/operator/stats/exit-reasons/route.ts` | GET |
| `api/operator/stats/route.ts` | GET |
| `api/operator/stats/weekly/route.ts` | GET |
| `api/operator/transactions/route.ts` | GET |

### `/ops` — 8 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/ops/caretaker/night-roll/route.ts` | POST |
| `api/ops/caretaker/ticket/route.ts` | POST |
| `api/ops/harness/route.ts` | POST |
| `api/ops/mess/lock-daily-rate/route.ts` | POST |
| `api/ops/state/route.ts` | GET |
| `api/ops/supervisor/dispatch/route.ts` | POST |
| `api/ops/supervisor/verify/route.ts` | POST |
| `api/ops/worker/task-action/route.ts` | POST |

### `/org-map` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/org-map/route.ts` | GET |

### `/parent` — 4 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/parent/child-activity/route.ts` | GET |
| `api/parent/leave/acknowledge/route.ts` | POST |
| `api/parent/now/route.ts` | GET |
| `api/parent/weekly-digest/route.ts` | GET |

### `/parents` — 7 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/parents/link/route.ts` | POST |
| `api/parents/me/children/[childId]/movements/route.ts` | GET |
| `api/parents/me/children/[childId]/passes/route.ts` | GET |
| `api/parents/me/children/route.ts` | GET |
| `api/parents/me/consent/route.ts` | POST |
| `api/parents/me/route.ts` | GET |
| `api/parents/route.ts` | GET, POST |

### `/passes` — 5 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/passes/[passId]/action/route.ts` | POST |
| `api/passes/[passId]/feedback/route.ts` | POST |
| `api/passes/[passId]/route.ts` | GET, PUT |
| `api/passes/[passId]/status/route.ts` | GET |
| `api/passes/route.ts` | GET, POST |

### `/permissions` — 24 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/permissions/[ticket]/amend/route.ts` | POST |
| `api/permissions/[ticket]/biometric/route.ts` | POST |
| `api/permissions/[ticket]/can-act/route.ts` | GET |
| `api/permissions/[ticket]/comments/route.ts` | GET, POST |
| `api/permissions/[ticket]/document/route.ts` | GET |
| `api/permissions/[ticket]/document/verify/route.ts` | GET |
| `api/permissions/[ticket]/escalate/route.ts` | POST |
| `api/permissions/[ticket]/forward-bundle/route.ts` | POST |
| `api/permissions/[ticket]/forward/route.ts` | POST |
| `api/permissions/[ticket]/qr/route.ts` | GET |
| `api/permissions/[ticket]/revoke/route.ts` | POST |
| `api/permissions/[ticket]/route.ts` | GET, PATCH |
| `api/permissions/[ticket]/sign/route.ts` | POST |
| `api/permissions/[ticket]/track/route.ts` | GET |
| `api/permissions/[ticket]/upload/route.ts` | POST |
| `api/permissions/[ticket]/verify/route.ts` | GET |
| `api/permissions/active/route.ts` | GET |
| `api/permissions/approved/route.ts` | GET |
| `api/permissions/bulk/route.ts` | POST |
| `api/permissions/direct-generate/route.ts` | POST |
| `api/permissions/export/route.ts` | GET |
| `api/permissions/my-counts/route.ts` | GET |
| `api/permissions/preview/route.ts` | POST |
| `api/permissions/route.ts` | POST, GET |

### `/persons` — 4 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/persons/[uniqueId]/history/csv/route.ts` | GET |
| `api/persons/[uniqueId]/history/route.ts` | GET |
| `api/persons/[uniqueId]/route.ts` | GET |
| `api/persons/route.ts` | GET, POST, PATCH, DELETE |

### `/positions` — 3 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/positions/[id]/occupants/route.ts` | POST |
| `api/positions/[id]/route.ts` | GET |
| `api/positions/route.ts` | GET |

### `/preferences` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/preferences/route.ts` | GET, PATCH |
| `api/preferences/theme/route.ts` | GET, PATCH |

### `/presence` — 6 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/presence/list/route.ts` | GET |
| `api/presence/matrix/route.ts` | GET |
| `api/presence/person/[id]/timeline/route.ts` | GET |
| `api/presence/taxonomy-tree/route.ts` | GET |
| `api/presence/uncategorized/[personId]/categorize/route.ts` | POST |
| `api/presence/uncategorized/route.ts` | GET |

### `/principal` — 40 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/principal/attention/[id]/resolve/route.ts` | POST |
| `api/principal/attention/route.ts` | GET, POST |
| `api/principal/audit/route.ts` | GET |
| `api/principal/catch-up/route.ts` | GET |
| `api/principal/class-attendance/route.ts` | GET |
| `api/principal/contents/route.ts` | GET, POST |
| `api/principal/csvvalidationpreview/route.ts` | GET |
| `api/principal/dashboard/route.ts` | GET |
| `api/principal/decisions/route.ts` | GET |
| `api/principal/delegations/route.ts` | GET, POST |
| `api/principal/digest/route.ts` | GET |
| `api/principal/emergency/route.ts` | GET |
| `api/principal/escalations/[id]/resolve/route.ts` | POST |
| `api/principal/escalations/route.ts` | GET |
| `api/principal/harness/route.ts` | POST |
| `api/principal/healthdashboard/route.ts` | GET |
| `api/principal/inbound/[flagId]/respond/route.ts` | POST |
| `api/principal/inbound/route.ts` | GET |
| `api/principal/inbox/review/route.ts` | GET |
| `api/principal/minicountpills/route.ts` | GET |
| `api/principal/minidotcluster/route.ts` | GET |
| `api/principal/minidriftpill/route.ts` | GET |
| `api/principal/minigauge/route.ts` | GET |
| `api/principal/miniheatstrip/route.ts` | GET |
| `api/principal/miniseveritychips/route.ts` | GET |
| `api/principal/minisparkline/route.ts` | GET |
| `api/principal/ministackedbar/route.ts` | GET |
| `api/principal/operations/route.ts` | GET |
| `api/principal/policy/lint-and-dryrun/route.ts` | POST |
| `api/principal/policy/publish-or-rollback/route.ts` | POST |
| `api/principal/quorum/sign/route.ts` | POST |
| `api/principal/retention/route.ts` | GET |
| `api/principal/role-activity/route.ts` | GET |
| `api/principal/role-context/route.ts` | GET |
| `api/principal/rollover/execute/route.ts` | POST |
| `api/principal/sla-heatmap/route.ts` | GET |
| `api/principal/state/route.ts` | GET |
| `api/principal/student-overview/matrix/route.ts` | GET |
| `api/principal/student-overview/route.ts` | GET |
| `api/principal/week-digest/route.ts` | GET |

### `/profile` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/profile/route.ts` | GET, PATCH |

### `/profiles` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/profiles/[userId]/route.ts` | GET |

### `/qr` — 3 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/qr/me/identity/route.ts` | GET |
| `api/qr/me/rotating/route.ts` | GET |
| `api/qr/verify/route.ts` | POST |

### `/reconciliation` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/reconciliation/anomalies/[id]/action/route.ts` | POST |
| `api/reconciliation/anomalies/route.ts` | GET |

### `/records` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/records/me/route.ts` | GET |

### `/ref` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/ref/categories/route.ts` | GET |

### `/registrations` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/registrations/submit/route.ts` | POST |

### `/regulations` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/regulations/publish/dry-run/route.ts` | GET, POST |
| `api/regulations/publish/route.ts` | POST |

### `/roles-graph` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/roles-graph/route.ts` | GET |

### `/rules` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/rules/route.ts` | GET, POST |

### `/scans` — 2 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/scans/apply/route.ts` | POST |
| `api/scans/extract/route.ts` | POST |

### `/schedules` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/schedules/exceptions/route.ts` | GET, POST |

### `/security` — 19 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/security/gates/[gateId]/logs.csv/route.ts` | GET |
| `api/security/gates/[gateId]/logs/route.ts` | GET |
| `api/security/live/route.ts` | GET |
| `api/security/locations/route.ts` | GET, POST, PATCH, DELETE |
| `api/security/notify/route.ts` | POST |
| `api/security/ping/route.ts` | POST |
| `api/security/posts/route.ts` | GET, POST, PATCH, DELETE |
| `api/security/protocols/route.ts` | GET, POST |
| `api/security/shifts/[id]/assignments/[aid]/route.ts` | PATCH, DELETE |
| `api/security/shifts/[id]/assignments/route.ts` | GET, POST |
| `api/security/shifts/[id]/close/route.ts` | POST |
| `api/security/shifts/extra/route.ts` | POST |
| `api/security/shifts/handover/[id]/accept/route.ts` | POST |
| `api/security/shifts/handover/route.ts` | GET, POST |
| `api/security/shifts/pending-slots/route.ts` | GET |
| `api/security/shifts/publish/route.ts` | POST |
| `api/security/shifts/route.ts` | GET |
| `api/security/shifts/templates/route.ts` | GET, POST, PATCH |
| `api/security/stats/route.ts` | GET |

### `/sos` — 10 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/sos/[id]/cancel/route.ts` | POST |
| `api/sos/[id]/dispatch/[did]/accept/route.ts` | POST |
| `api/sos/[id]/dispatch/[did]/cleared/route.ts` | POST |
| `api/sos/[id]/dispatch/[did]/decline/route.ts` | POST |
| `api/sos/[id]/dispatch/[did]/en_route/route.ts` | POST |
| `api/sos/[id]/dispatch/[did]/on_scene/route.ts` | POST |
| `api/sos/[id]/note/route.ts` | POST |
| `api/sos/[id]/route.ts` | GET |
| `api/sos/me/route.ts` | GET |
| `api/sos/route.ts` | POST |

### `/spatial-roster` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/spatial-roster/route.ts` | GET |

### `/staff` — 8 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/staff/attendance-exceptions/route.ts` | GET |
| `api/staff/attendance/route.ts` | GET |
| `api/staff/history/route.ts` | GET |
| `api/staff/my-day/route.ts` | GET |
| `api/staff/register/route.ts` | GET |
| `api/staff/requests-status/route.ts` | GET |
| `api/staff/roster/route.ts` | GET |
| `api/staff/stats/route.ts` | GET |

### `/status` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/status/route.ts` | GET |

### `/student` — 36 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/student/academic-plan/route.ts` | GET, POST |
| `api/student/assignments/route.ts` | GET |
| `api/student/attendance-calendar/route.ts` | GET |
| `api/student/attendance/condonation/route.ts` | GET, POST |
| `api/student/attendance/dispute/route.ts` | POST |
| `api/student/attendance/live/route.ts` | GET, POST |
| `api/student/attendance/overview/route.ts` | GET |
| `api/student/attendance/route.ts` | GET |
| `api/student/attendance/threshold/route.ts` | GET |
| `api/student/capabilities/route.ts` | GET |
| `api/student/curfew-acknowledge/route.ts` | POST |
| `api/student/dashboard/route.ts` | GET |
| `api/student/emergency-alert/route.ts` | POST |
| `api/student/facility-feedback/route.ts` | GET, POST |
| `api/student/fees/route.ts` | GET, POST |
| `api/student/guardian-link/route.ts` | POST, GET |
| `api/student/guardian/route.ts` | GET |
| `api/student/insights/route.ts` | GET |
| `api/student/library/route.ts` | GET |
| `api/student/marks/route.ts` | GET |
| `api/student/me/class/route.ts` | GET |
| `api/student/meal-opt-out/[id]/route.ts` | DELETE |
| `api/student/meal-opt-out/route.ts` | POST, GET |
| `api/student/mentor/route.ts` | GET |
| `api/student/mess-bill/route.ts` | GET |
| `api/student/next-exam/route.ts` | GET |
| `api/student/parent-visits/route.ts` | GET, POST |
| `api/student/registration/route.ts` | GET, POST |
| `api/student/registration/upload/route.ts` | POST |
| `api/student/scholarships/route.ts` | GET |
| `api/student/security-presence/route.ts` | POST |
| `api/student/session-distribution/route.ts` | GET |
| `api/student/session-overview/route.ts` | GET |
| `api/student/state/route.ts` | GET |
| `api/student/subject-detail/route.ts` | GET |
| `api/student/timetable/route.ts` | GET |

### `/students` — 12 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/students/[id]/attendance/route.ts` | GET |
| `api/students/[id]/history/route.ts` | GET |
| `api/students/[id]/movement-stop/route.ts` | POST |
| `api/students/[id]/movements/route.ts` | GET |
| `api/students/[id]/overview/route.ts` | GET |
| `api/students/[id]/route.ts` | GET, PATCH, DELETE |
| `api/students/me/class/route.ts` | GET |
| `api/students/me/guardian/route.ts` | GET |
| `api/students/qr-token/route.ts` | GET |
| `api/students/register/route.ts` | GET |
| `api/students/route.ts` | GET |
| `api/students/stats/route.ts` | GET |

### `/supervisor` — 25 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/supervisor/assignees/route.ts` | GET |
| `api/supervisor/claim-codes/route.ts` | POST, GET, DELETE |
| `api/supervisor/coverage-summary/route.ts` | GET |
| `api/supervisor/dashboard/route.ts` | GET |
| `api/supervisor/escalations/route.ts` | GET |
| `api/supervisor/feedback/route.ts` | GET, POST |
| `api/supervisor/gate-live/route.ts` | GET |
| `api/supervisor/gates/devices/replace/route.ts` | POST |
| `api/supervisor/gates/hardware-health/route.ts` | GET |
| `api/supervisor/gates/headcount/route.ts` | GET |
| `api/supervisor/guard-posts/audit/route.ts` | GET |
| `api/supervisor/guard-posts/route.ts` | GET, POST, PATCH, DELETE |
| `api/supervisor/guards/live/route.ts` | GET |
| `api/supervisor/retention/route.ts` | GET |
| `api/supervisor/security-presence/history/route.ts` | GET |
| `api/supervisor/shift/history/route.ts` | GET |
| `api/supervisor/shift/live/route.ts` | GET |
| `api/supervisor/shift/route.ts` | GET, POST |
| `api/supervisor/team-roster/route.ts` | GET |
| `api/supervisor/team/posts/route.ts` | GET |
| `api/supervisor/team/shifts/route.ts` | GET |
| `api/supervisor/team/workers/route.ts` | GET |
| `api/supervisor/visitors/overstay/route.ts` | GET |
| `api/supervisor/visitors/pre-register/route.ts` | GET, POST |
| `api/supervisor/visitors/watchlist/route.ts` | GET, POST |

### `/support` — 3 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/support/tickets/[id]/comments/route.ts` | GET, POST |
| `api/support/tickets/[id]/route.ts` | PATCH |
| `api/support/tickets/route.ts` | GET, POST |

### `/sysadmin` — 57 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/sysadmin/actions/[id]/approve/route.ts` | POST |
| `api/sysadmin/actions/[id]/route.ts` | PATCH |
| `api/sysadmin/actions/route.ts` | GET |
| `api/sysadmin/adapters/upsert-or-test/route.ts` | POST |
| `api/sysadmin/agent-traces/route.ts` | GET |
| `api/sysadmin/application-health/route.ts` | GET |
| `api/sysadmin/approvals/two-person/route.ts` | GET, POST |
| `api/sysadmin/automation-controls/[id]/route.ts` | PATCH |
| `api/sysadmin/automation-controls/route.ts` | GET |
| `api/sysadmin/autonomous-monitoring/route.ts` | GET, POST |
| `api/sysadmin/autopilot/route.ts` | GET, POST |
| `api/sysadmin/backup-maintenance-center/route.ts` | GET, POST |
| `api/sysadmin/backup-repo/route.ts` | — |
| `api/sysadmin/backup-status/route.ts` | GET |
| `api/sysadmin/bot/anomaly/route.ts` | GET, POST |
| `api/sysadmin/center/route.ts` | GET, POST |
| `api/sysadmin/conduct/route.ts` | GET |
| `api/sysadmin/database-health/route.ts` | GET |
| `api/sysadmin/deployments/route.ts` | GET |
| `api/sysadmin/domains/monthly-review/route.ts` | GET |
| `api/sysadmin/drills/rearm/[id]/approve/route.ts` | POST |
| `api/sysadmin/drills/rearm/route.ts` | POST, GET |
| `api/sysadmin/drills/route.ts` | GET |
| `api/sysadmin/forecasts/route.ts` | GET |
| `api/sysadmin/form-schemas/route.ts` | POST |
| `api/sysadmin/grafana/embed/route.ts` | GET |
| `api/sysadmin/grafana/health/route.ts` | GET |
| `api/sysadmin/harness/route.ts` | POST |
| `api/sysadmin/infrastructure/route.ts` | GET |
| `api/sysadmin/logs/route.ts` | GET |
| `api/sysadmin/loki-logs/route.ts` | GET |
| `api/sysadmin/mess/overview/route.ts` | GET |
| `api/sysadmin/modules/route.ts` | GET |
| `api/sysadmin/network/route.ts` | GET |
| `api/sysadmin/operations/agent-status/route.ts` | GET |
| `api/sysadmin/operations/route.ts` | POST |
| `api/sysadmin/outbox/replay/route.ts` | POST |
| `api/sysadmin/policy-console/dry-run-verify/route.ts` | POST |
| `api/sysadmin/policy-console/route.ts` | GET, POST |
| `api/sysadmin/quorum/cosign/route.ts` | POST |
| `api/sysadmin/recovery/route.ts` | — |
| `api/sysadmin/redis-worker/route.ts` | GET |
| `api/sysadmin/redis/route.ts` | GET |
| `api/sysadmin/regulation/clone/route.ts` | POST |
| `api/sysadmin/regulations/clone/route.ts` | POST |
| `api/sysadmin/rls/drift/route.ts` | GET |
| `api/sysadmin/runtime/update/route.ts` | POST |
| `api/sysadmin/security-posture/route.ts` | GET |
| `api/sysadmin/services/route.ts` | GET |
| `api/sysadmin/state/route.ts` | GET |
| `api/sysadmin/storage-devices/route.ts` | — |
| `api/sysadmin/topology/execute/route.ts` | POST |
| `api/sysadmin/topology/manage/route.ts` | POST |
| `api/sysadmin/topology/route.ts` | POST, GET |
| `api/sysadmin/usb-discovery/route.ts` | — |
| `api/sysadmin/worker-jobs/route.ts` | GET |
| `api/sysadmin/workspace-presets/route.ts` | GET, POST |

### `/system` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/system/config/route.ts` | GET, PATCH |

### `/teaching-bindings` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/teaching-bindings/route.ts` | GET |

### `/telegram` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/telegram/webhook/route.ts` | POST |

### `/traits` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/traits/context/route.ts` | GET |

### `/users` — 9 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/users/[id]/route.ts` | PATCH, DELETE |
| `api/users/bulk-graduate/route.ts` | POST |
| `api/users/bulk/commit/route.ts` | POST |
| `api/users/bulk/route.ts` | POST |
| `api/users/bulk/validate/route.ts` | POST |
| `api/users/lookup/route.ts` | GET |
| `api/users/me/export/route.ts` | GET, POST |
| `api/users/me/gate/route.ts` | PATCH |
| `api/users/route.ts` | GET, POST, PATCH |

### `/visitors` — 8 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/visitors/[id]/check-in/route.ts` | POST |
| `api/visitors/[id]/check-out/route.ts` | POST |
| `api/visitors/[id]/route.ts` | GET |
| `api/visitors/freeze/route.ts` | POST |
| `api/visitors/me/check-in/route.ts` | POST |
| `api/visitors/me/check-out/route.ts` | POST |
| `api/visitors/mine/route.ts` | GET |
| `api/visitors/route.ts` | GET, POST, PUT |

### `/voice` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/voice/interpret/route.ts` | POST |

### `/vp` — 6 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/vp/academics/route.ts` | GET |
| `api/vp/bridge/route.ts` | GET, POST |
| `api/vp/dashboard/route.ts` | GET |
| `api/vp/history/route.ts` | GET |
| `api/vp/hostel-summary/route.ts` | GET |
| `api/vp/retention/route.ts` | GET |

### `/webhooks` — 3 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/webhooks/alertmanager/route.ts` | POST |
| `api/webhooks/sbicollect/route.ts` | POST |
| `api/webhooks/sms/route.ts` | POST |

### `/workers` — 8 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/workers/assignments/route.ts` | GET, POST |
| `api/workers/attendance/route.ts` | GET, POST, DELETE |
| `api/workers/my-shift/route.ts` | GET |
| `api/workers/my-work-orders/route.ts` | GET |
| `api/workers/my-work/route.ts` | GET |
| `api/workers/personal-history/route.ts` | GET |
| `api/workers/shifts/route.ts` | GET |
| `api/workers/types/route.ts` | GET, POST |

### `/ws` — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `api/ws/route.ts` | GET |

### `/(sysadmin)/api` (route-group-scoped, outside `src/app/api/`) — 1 route handler(s)

| Route file (relative to repo root) | HTTP methods |
|---|---|
| `(sysadmin)/api/dev/app-map/route.ts` | GET |

## Non-API route handlers (`src/app/**/route.ts` outside `src/app/api/` and route groups) — 2

| Route file | HTTP methods |
|---|---|
| `metrics/route.ts` | GET (Prometheus `/metrics` export, also at `src/app/api/metrics/route.ts`) |

## Pages (non-API, `src/app/**/page.tsx`) — all 645

| Page file (relative to repo root) | Route (URL path) |
|---|---|
| `(admin)/admin/academic-automation` | `/admin/academic-automation` |
| `(admin)/admin/academic` | `/admin/academic` |
| `(admin)/admin/alerts` | `/admin/alerts` |
| `(admin)/admin/alumni` | `/admin/alumni` |
| `(admin)/admin/analytics/advanced` | `/admin/analytics/advanced` |
| `(admin)/admin/analytics/occupancy` | `/admin/analytics/occupancy` |
| `(admin)/admin/analytics` | `/admin/analytics` |
| `(admin)/admin/analytics/predictive` | `/admin/analytics/predictive` |
| `(admin)/admin/analytics/sustainability` | `/admin/analytics/sustainability` |
| `(admin)/admin/analytics/traffic` | `/admin/analytics/traffic` |
| `(admin)/admin/analytics/users` | `/admin/analytics/users` |
| `(admin)/admin/announcements` | `/admin/announcements` |
| `(admin)/admin/anomalies` | `/admin/anomalies` |
| `(admin)/admin/anti-ragging-config` | `/admin/anti-ragging-config` |
| `(admin)/admin/assignment-tree` | `/admin/assignment-tree` |
| `(admin)/admin/attendance/bulk-import` | `/admin/attendance/bulk-import` |
| `(admin)/admin/attendance/hierarchy` | `/admin/attendance/hierarchy` |
| `(admin)/admin/attendance` | `/admin/attendance` |
| `(admin)/admin/attendance/reconciliation` | `/admin/attendance/reconciliation` |
| `(admin)/admin/audit-logs` | `/admin/audit-logs` |
| `(admin)/admin/cases` | `/admin/cases` |
| `(admin)/admin/circulars` | `/admin/circulars` |
| `(admin)/admin/classes/[id]` | `/admin/classes/[id]` |
| `(admin)/admin/classes/[id]/timetable` | `/admin/classes/[id]/timetable` |
| `(admin)/admin/classes/lifecycle` | `/admin/classes/lifecycle` |
| `(admin)/admin/classes` | `/admin/classes` |
| `(admin)/admin/complaints/categories` | `/admin/complaints/categories` |
| `(admin)/admin/complaints/chains` | `/admin/complaints/chains` |
| `(admin)/admin/dashboard` | `/admin/dashboard` |
| `(admin)/admin/departments/import` | `/admin/departments/import` |
| `(admin)/admin/departments` | `/admin/departments` |
| `(admin)/admin/events` | `/admin/events` |
| `(admin)/admin/exceptions` | `/admin/exceptions` |
| `(admin)/admin/faculty-assignments` | `/admin/faculty-assignments` |
| `(admin)/admin/faculty/[id]` | `/admin/faculty/[id]` |
| `(admin)/admin/faculty` | `/admin/faculty` |
| `(admin)/admin/gate-device-configuration` | `/admin/gate-device-configuration` |
| `(admin)/admin/gates/[id]` | `/admin/gates/[id]` |
| `(admin)/admin/gates` | `/admin/gates` |
| `(admin)/admin/gates/schedule` | `/admin/gates/schedule` |
| `(admin)/admin/health` | `/admin/health` |
| `(admin)/admin/holidays` | `/admin/holidays` |
| `(admin)/admin/institutional-configuration` | `/admin/institutional-configuration` |
| `(admin)/admin/kb` | `/admin/kb` |
| `(admin)/admin/lockdown` | `/admin/lockdown` |
| `(admin)/admin/mess/analytics` | `/admin/mess/analytics` |
| `(admin)/admin/mess/days` | `/admin/mess/days` |
| `(admin)/admin/mess/items` | `/admin/mess/items` |
| `(admin)/admin/mess` | `/admin/mess` |
| `(admin)/admin/mess/today` | `/admin/mess/today` |
| `(admin)/admin/movements` | `/admin/movements` |
| `(admin)/admin/muster` | `/admin/muster` |
| `(admin)/admin/notification-settings` | `/admin/notification-settings` |
| `(admin)/admin/occupancy` | `/admin/occupancy` |
| `(admin)/admin/ops` | `/admin/ops` |
| `(admin)/admin/overview` | `/admin/overview` |
| `(admin)/admin` | `/admin` |
| `(admin)/admin/parents` | `/admin/parents` |
| `(admin)/admin/passes` | `/admin/passes` |
| `(admin)/admin/permission-policies` | `/admin/permission-policies` |
| `(admin)/admin/presence` | `/admin/presence` |
| `(admin)/admin/profile/appearance` | `/admin/profile/appearance` |
| `(admin)/admin/profile` | `/admin/profile` |
| `(admin)/admin/profile/personal` | `/admin/profile/personal` |
| `(admin)/admin/profile/security` | `/admin/profile/security` |
| `(admin)/admin/reports` | `/admin/reports` |
| `(admin)/admin/roles` | `/admin/roles` |
| `(admin)/admin/sessions` | `/admin/sessions` |
| `(admin)/admin/settings` | `/admin/settings` |
| `(admin)/admin/sms/compose` | `/admin/sms/compose` |
| `(admin)/admin/sms/queue` | `/admin/sms/queue` |
| `(admin)/admin/staff/[id]` | `/admin/staff/[id]` |
| `(admin)/admin/staff` | `/admin/staff` |
| `(admin)/admin/student-representatives` | `/admin/student-representatives` |
| `(admin)/admin/students/[id]` | `/admin/students/[id]` |
| `(admin)/admin/students/import` | `/admin/students/import` |
| `(admin)/admin/students` | `/admin/students` |
| `(admin)/admin/subjects` | `/admin/subjects` |
| `(admin)/admin/support` | `/admin/support` |
| `(admin)/admin/sustainability` | `/admin/sustainability` |
| `(admin)/admin/users` | `/admin/users` |
| `(admin)/admin/visitors` | `/admin/visitors` |
| `(admin)/admin/workers/[id]` | `/admin/workers/[id]` |
| `(admin)/admin/workers` | `/admin/workers` |
| `(admin)/admin/workflow-configuration` | `/admin/workflow-configuration` |
| `(approver)/caretaker/audit` | `/caretaker/audit` |
| `(approver)/caretaker/complaints/[id]` | `/caretaker/complaints/[id]` |
| `(approver)/caretaker/complaints` | `/caretaker/complaints` |
| `(approver)/caretaker/duty` | `/caretaker/duty` |
| `(approver)/caretaker/home` | `/caretaker/home` |
| `(approver)/caretaker/maintenance` | `/caretaker/maintenance` |
| `(approver)/caretaker/mess` | `/caretaker/mess` |
| `(approver)/caretaker/mess/presence` | `/caretaker/mess/presence` |
| `(approver)/caretaker` | `/caretaker` |
| `(approver)/caretaker/profile` | `/caretaker/profile` |
| `(approver)/caretaker/roster` | `/caretaker/roster` |
| `(approver)/caretaker/students/[id]` | `/caretaker/students/[id]` |
| `(approver)/caretaker/students` | `/caretaker/students` |
| `(approver)/caretaker/workers` | `/caretaker/workers` |
| `(approver)/deputy-warden/complaints/[id]` | `/deputy-warden/complaints/[id]` |
| `(approver)/deputy-warden/complaints` | `/deputy-warden/complaints` |
| `(approver)/deputy-warden/curfew-oversight` | `/deputy-warden/curfew-oversight` |
| `(approver)/deputy-warden/curfew` | `/deputy-warden/curfew` |
| `(approver)/deputy-warden/daily-overview` | `/deputy-warden/daily-overview` |
| `(approver)/deputy-warden/decision-history` | `/deputy-warden/decision-history` |
| `(approver)/deputy-warden/delegated-approvals` | `/deputy-warden/delegated-approvals` |
| `(approver)/deputy-warden/gate-movement` | `/deputy-warden/gate-movement` |
| `(approver)/deputy-warden/hierarchy` | `/deputy-warden/hierarchy` |
| `(approver)/deputy-warden/home` | `/deputy-warden/home` |
| `(approver)/deputy-warden/incident-reporting` | `/deputy-warden/incident-reporting` |
| `(approver)/deputy-warden/leave-requests` | `/deputy-warden/leave-requests` |
| `(approver)/deputy-warden` | `/deputy-warden` |
| `(approver)/deputy-warden/profile` | `/deputy-warden/profile` |
| `(approver)/deputy-warden/shift-handover` | `/deputy-warden/shift-handover` |
| `(approver)/emo/complaints/[id]` | `/emo/complaints/[id]` |
| `(approver)/emo/complaints` | `/emo/complaints` |
| `(approver)/emo` | `/emo` |
| `(approver)/emo/profile` | `/emo/profile` |
| `(approver)/exam/permissions/oie` | `/exam/permissions/oie` |
| `(approver)/exam/permissions` | `/exam/permissions` |
| `(approver)/exam/permissions/vice-principal` | `/exam/permissions/vice-principal` |
| `(approver)/guardian/child-attendance` | `/guardian/child-attendance` |
| `(approver)/guardian/child-movement` | `/guardian/child-movement` |
| `(approver)/guardian/child-requests` | `/guardian/child-requests` |
| `(approver)/guardian/child-status` | `/guardian/child-status` |
| `(approver)/guardian/child` | `/guardian/child` |
| `(approver)/guardian/contact-info` | `/guardian/contact-info` |
| `(approver)/guardian/movement-info` | `/guardian/movement-info` |
| `(approver)/guardian/notifications` | `/guardian/notifications` |
| `(approver)/guardian` | `/guardian` |
| `(approver)/guardian/pass-leave-submission` | `/guardian/pass-leave-submission` |
| `(approver)/guardian/passes` | `/guardian/passes` |
| `(approver)/guardian/profile` | `/guardian/profile` |
| `(approver)/guardian/request-status` | `/guardian/request-status` |
| `(approver)/guardian/settings` | `/guardian/settings` |
| `(approver)/guardian/visit-schedule` | `/guardian/visit-schedule` |
| `(approver)/hod/anomalies` | `/hod/anomalies` |
| `(approver)/hod/approvals/escalated` | `/hod/approvals/escalated` |
| `(approver)/hod/approvals` | `/hod/approvals` |
| `(approver)/hod/approvals/pending` | `/hod/approvals/pending` |
| `(approver)/hod/attendance` | `/hod/attendance` |
| `(approver)/hod/class-reviews` | `/hod/class-reviews` |
| `(approver)/hod/classes/[id]/attendance` | `/hod/classes/[id]/attendance` |
| `(approver)/hod/classes/[id]/representatives` | `/hod/classes/[id]/representatives` |
| `(approver)/hod/classes/[id]/teacher` | `/hod/classes/[id]/teacher` |
| `(approver)/hod/classes/[id]/timetable` | `/hod/classes/[id]/timetable` |
| `(approver)/hod/classes/create` | `/hod/classes/create` |
| `(approver)/hod/classes` | `/hod/classes` |
| `(approver)/hod/complaints/[id]` | `/hod/complaints/[id]` |
| `(approver)/hod/contents` | `/hod/contents` |
| `(approver)/hod/dashboard` | `/hod/dashboard` |
| `(approver)/hod/eligibility` | `/hod/eligibility` |
| `(approver)/hod/exam-review` | `/hod/exam-review` |
| `(approver)/hod/faculty/[id]/classes` | `/hod/faculty/[id]/classes` |
| `(approver)/hod/faculty/attendance` | `/hod/faculty/attendance` |
| `(approver)/hod/faculty/directory` | `/hod/faculty/directory` |
| `(approver)/hod/faculty` | `/hod/faculty` |
| `(approver)/hod/flexible-class` | `/hod/flexible-class` |
| `(approver)/hod/freeze-status` | `/hod/freeze-status` |
| `(approver)/hod/hierarchy` | `/hod/hierarchy` |
| `(approver)/hod/home` | `/hod/home` |
| `(approver)/hod/member/[id]` | `/hod/member/[id]` |
| `(approver)/hod/os` | `/hod/os` |
| `(approver)/hod` | `/hod` |
| `(approver)/hod/profile` | `/hod/profile` |
| `(approver)/hod/pulse` | `/hod/pulse` |
| `(approver)/hod/reconciliation` | `/hod/reconciliation` |
| `(approver)/hod/records` | `/hod/records` |
| `(approver)/hod/reports` | `/hod/reports` |
| `(approver)/hod/representatives` | `/hod/representatives` |
| `(approver)/hod/schedule` | `/hod/schedule` |
| `(approver)/hod/students/[id]` | `/hod/students/[id]` |
| `(approver)/hod/students` | `/hod/students` |
| `(approver)/hostel-manager/allocation` | `/hostel-manager/allocation` |
| `(approver)/hostel-manager/complaints/[id]` | `/hostel-manager/complaints/[id]` |
| `(approver)/hostel-manager/complaints` | `/hostel-manager/complaints` |
| `(approver)/hostel-manager/hierarchy` | `/hostel-manager/hierarchy` |
| `(approver)/hostel-manager/home` | `/hostel-manager/home` |
| `(approver)/hostel-manager/housekeeping-tasks` | `/hostel-manager/housekeeping-tasks` |
| `(approver)/hostel-manager/maintenance` | `/hostel-manager/maintenance` |
| `(approver)/hostel-manager` | `/hostel-manager` |
| `(approver)/hostel-manager/profile` | `/hostel-manager/profile` |
| `(approver)/hostel-manager/residents` | `/hostel-manager/residents` |
| `(approver)/hostel-manager/resource-management` | `/hostel-manager/resource-management` |
| `(approver)/hostel-manager/rooms` | `/hostel-manager/rooms` |
| `(approver)/hostel/bridge-and-telemetry` | `/hostel/bridge-and-telemetry` |
| `(approver)/hostel/mess-and-config` | `/hostel/mess-and-config` |
| `(approver)/hostel` | `/hostel` |
| `(approver)/hostel/permissions` | `/hostel/permissions` |
| `(approver)/oie/access-exceptions` | `/oie/access-exceptions` |
| `(approver)/oie/bridge` | `/oie/bridge` |
| `(approver)/oie/candidate-attendance` | `/oie/candidate-attendance` |
| `(approver)/oie/decision-history` | `/oie/decision-history` |
| `(approver)/oie/exam-branch-coordination` | `/oie/exam-branch-coordination` |
| `(approver)/oie/exam-ops` | `/oie/exam-ops` |
| `(approver)/oie/examination-day-access` | `/oie/examination-day-access` |
| `(approver)/oie/examination-reports` | `/oie/examination-reports` |
| `(approver)/oie/hierarchy` | `/oie/hierarchy` |
| `(approver)/oie/marks-publish` | `/oie/marks-publish` |
| `(approver)/oie` | `/oie` |
| `(approver)/oie/profile` | `/oie/profile` |
| `(approver)/oie/queue/escalated` | `/oie/queue/escalated` |
| `(approver)/oie/queue/history` | `/oie/queue/history` |
| `(approver)/oie/queue` | `/oie/queue` |
| `(approver)/oie/queue/pending` | `/oie/queue/pending` |
| `(approver)/oie/records` | `/oie/records` |
| `(approver)/oie/regulations` | `/oie/regulations` |
| `(approver)/permissions/[ticket]` | `/permissions/[ticket]` |
| `(approver)/principal/anomalies` | `/principal/anomalies` |
| `(approver)/principal/approvals/delegated` | `/principal/approvals/delegated` |
| `(approver)/principal/approvals/escalated` | `/principal/approvals/escalated` |
| `(approver)/principal/approvals/overdue` | `/principal/approvals/overdue` |
| `(approver)/principal/approvals` | `/principal/approvals` |
| `(approver)/principal/approvals/pending` | `/principal/approvals/pending` |
| `(approver)/principal/attention` | `/principal/attention` |
| `(approver)/principal/cases` | `/principal/cases` |
| `(approver)/principal/circulars` | `/principal/circulars` |
| `(approver)/principal/contents` | `/principal/contents` |
| `(approver)/principal/decisions` | `/principal/decisions` |
| `(approver)/principal/emergency` | `/principal/emergency` |
| `(approver)/principal/escalations` | `/principal/escalations` |
| `(approver)/principal/examinations` | `/principal/examinations` |
| `(approver)/principal/governance/analytics` | `/principal/governance/analytics` |
| `(approver)/principal/governance/audit` | `/principal/governance/audit` |
| `(approver)/principal/governance/delegations` | `/principal/governance/delegations` |
| `(approver)/principal/governance` | `/principal/governance` |
| `(approver)/principal/governance/regulations` | `/principal/governance/regulations` |
| `(approver)/principal/governance/reports` | `/principal/governance/reports` |
| `(approver)/principal/hierarchy` | `/principal/hierarchy` |
| `(approver)/principal/home` | `/principal/home` |
| `(approver)/principal/muster` | `/principal/muster` |
| `(approver)/principal/operations/gates/[id]` | `/principal/operations/gates/[id]` |
| `(approver)/principal/operations/gates` | `/principal/operations/gates` |
| `(approver)/principal/operations/hostel` | `/principal/operations/hostel` |
| `(approver)/principal/operations/incidents` | `/principal/operations/incidents` |
| `(approver)/principal/operations` | `/principal/operations` |
| `(approver)/principal/os/oversight` | `/principal/os/oversight` |
| `(approver)/principal/os` | `/principal/os` |
| `(approver)/principal/os/policies` | `/principal/os/policies` |
| `(approver)/principal` | `/principal` |
| `(approver)/principal/passes` | `/principal/passes` |
| `(approver)/principal/people/assignment-tree` | `/principal/people/assignment-tree` |
| `(approver)/principal/people/attendance` | `/principal/people/attendance` |
| `(approver)/principal/people/departments/[code]` | `/principal/people/departments/[code]` |
| `(approver)/principal/people/departments` | `/principal/people/departments` |
| `(approver)/principal/people/movements` | `/principal/people/movements` |
| `(approver)/principal/people` | `/principal/people` |
| `(approver)/principal/people/presence` | `/principal/people/presence` |
| `(approver)/principal/people/reconciliation` | `/principal/people/reconciliation` |
| `(approver)/principal/profile` | `/principal/profile` |
| `(approver)/principal/role-overview` | `/principal/role-overview` |
| `(approver)/principal/staff` | `/principal/staff` |
| `(approver)/principal/students/[id]` | `/principal/students/[id]` |
| `(approver)/principal/students` | `/principal/students` |
| `(approver)/staff/assigned-tasks` | `/staff/assigned-tasks` |
| `(approver)/staff/circulars` | `/staff/circulars` |
| `(approver)/staff/duties` | `/staff/duties` |
| `(approver)/staff/history` | `/staff/history` |
| `(approver)/staff/leaves` | `/staff/leaves` |
| `(approver)/staff/my-day` | `/staff/my-day` |
| `(approver)/staff/my-profile` | `/staff/my-profile` |
| `(approver)/staff/notifications` | `/staff/notifications` |
| `(approver)/staff` | `/staff` |
| `(approver)/staff/profile` | `/staff/profile` |
| `(approver)/staff/request-status` | `/staff/request-status` |
| `(approver)/staff/requests` | `/staff/requests` |
| `(approver)/vice-principal/academics/departments` | `/vice-principal/academics/departments` |
| `(approver)/vice-principal/academics/exceptions` | `/vice-principal/academics/exceptions` |
| `(approver)/vice-principal/academics` | `/vice-principal/academics` |
| `(approver)/vice-principal/analytics` | `/vice-principal/analytics` |
| `(approver)/vice-principal/anomalies` | `/vice-principal/anomalies` |
| `(approver)/vice-principal/approvals/all` | `/vice-principal/approvals/all` |
| `(approver)/vice-principal/approvals/escalated` | `/vice-principal/approvals/escalated` |
| `(approver)/vice-principal/approvals` | `/vice-principal/approvals` |
| `(approver)/vice-principal/approvals/pending` | `/vice-principal/approvals/pending` |
| `(approver)/vice-principal/attendance-exceptions` | `/vice-principal/attendance-exceptions` |
| `(approver)/vice-principal/decision-history` | `/vice-principal/decision-history` |
| `(approver)/vice-principal/delegated-responsibilities` | `/vice-principal/delegated-responsibilities` |
| `(approver)/vice-principal/department-performance` | `/vice-principal/department-performance` |
| `(approver)/vice-principal/escalated-requests` | `/vice-principal/escalated-requests` |
| `(approver)/vice-principal/examination-coordination` | `/vice-principal/examination-coordination` |
| `(approver)/vice-principal/examinations` | `/vice-principal/examinations` |
| `(approver)/vice-principal/hierarchy` | `/vice-principal/hierarchy` |
| `(approver)/vice-principal/history/30-days` | `/vice-principal/history/30-days` |
| `(approver)/vice-principal/history/7-days` | `/vice-principal/history/7-days` |
| `(approver)/vice-principal/history/90-days` | `/vice-principal/history/90-days` |
| `(approver)/vice-principal/history` | `/vice-principal/history` |
| `(approver)/vice-principal/home` | `/vice-principal/home` |
| `(approver)/vice-principal/hostel-security-summaries` | `/vice-principal/hostel-security-summaries` |
| `(approver)/vice-principal/movements` | `/vice-principal/movements` |
| `(approver)/vice-principal` | `/vice-principal` |
| `(approver)/vice-principal/pending-approvals` | `/vice-principal/pending-approvals` |
| `(approver)/vice-principal/presence` | `/vice-principal/presence` |
| `(approver)/vice-principal/profile` | `/vice-principal/profile` |
| `(approver)/vice-principal/students/[id]` | `/vice-principal/students/[id]` |
| `(approver)/vice-principal/students` | `/vice-principal/students` |
| `(family)/family` | `/family` |
| `(family)/family/passes` | `/family/passes` |
| `(home)` | `(home)` |
| `(mess)/mess/consumption-reports` | `/mess/consumption-reports` |
| `(mess)/mess/daily-meal-counts` | `/mess/daily-meal-counts` |
| `(mess)/mess/inventory-stock` | `/mess/inventory-stock` |
| `(mess)/mess/live` | `/mess/live` |
| `(mess)/mess/meal-attendance` | `/mess/meal-attendance` |
| `(mess)/mess/menu-management` | `/mess/menu-management` |
| `(mess)/mess/mess-issues` | `/mess/mess-issues` |
| `(mess)/mess/operational-requests` | `/mess/operational-requests` |
| `(mess)/mess` | `/mess` |
| `(mess)/mess/polls` | `/mess/polls` |
| `(mess)/mess/profile` | `/mess/profile` |
| `(mess)/mess/reviews` | `/mess/reviews` |
| `(mess)/mess/scan-v2` | `/mess/scan-v2` |
| `(mess)/mess/scan` | `/mess/scan` |
| `(mess)/mess/special-events` | `/mess/special-events` |
| `(mess)/mess/special` | `/mess/special` |
| `(mess)/mess/token-claims` | `/mess/token-claims` |
| `(mess)/mess/token-usage/[block]` | `/mess/token-usage/[block]` |
| `(mess)/mess/verify-token` | `/mess/verify-token` |
| `(operator)/gate/[gateId]` | `/gate/[gateId]` |
| `(operator)/gate` | `/gate` |
| `(operator)/operator/advanced` | `/operator/advanced` |
| `(operator)/operator/announcements` | `/operator/announcements` |
| `(operator)/operator/cctv-emergency` | `/operator/cctv-emergency` |
| `(operator)/operator/claim` | `/operator/claim` |
| `(operator)/operator/exceptions` | `/operator/exceptions` |
| `(operator)/operator/gate-records` | `/operator/gate-records` |
| `(operator)/operator/hierarchy` | `/operator/hierarchy` |
| `(operator)/operator/kiosk-pin` | `/operator/kiosk-pin` |
| `(operator)/operator/lookup` | `/operator/lookup` |
| `(operator)/operator/manual-entry` | `/operator/manual-entry` |
| `(operator)/operator/mode` | `/operator/mode` |
| `(operator)/operator/notifications` | `/operator/notifications` |
| `(operator)/operator` | `/operator` |
| `(operator)/operator/pass-verification` | `/operator/pass-verification` |
| `(operator)/operator/password` | `/operator/password` |
| `(operator)/operator/profile` | `/operator/profile` |
| `(operator)/operator/stats` | `/operator/stats` |
| `(operator)/operator/transactions` | `/operator/transactions` |
| `(operator)/worker-shifts` | `/worker-shifts` |
| `(operator)/worker/history` | `/worker/history` |
| `(operator)/worker` | `/worker` |
| `(operator)/worker/profile` | `/worker/profile` |
| `(operator)/worker/shifts` | `/worker/shifts` |
| `(operator)/worker/work-orders` | `/worker/work-orders` |
| `(ops)/ops` | `/ops` |
| `(ops)/ops/work-orders` | `/ops/work-orders` |
| `(person)/person/[id]` | `/person/[id]` |
| `(person)/person` | `/person` |
| `(student)/student/academics` | `/student/academics` |
| `(student)/student/achievements` | `/student/achievements` |
| `(student)/student/activity` | `/student/activity` |
| `(student)/student/anti-ragging` | `/student/anti-ragging` |
| `(student)/student/assignments` | `/student/assignments` |
| `(student)/student/attendance-calendar` | `/student/attendance-calendar` |
| `(student)/student/attendance/dispute` | `/student/attendance/dispute` |
| `(student)/student/attendance/live` | `/student/attendance/live` |
| `(student)/student/attendance` | `/student/attendance` |
| `(student)/student/bridge` | `/student/bridge` |
| `(student)/student/calendar` | `/student/calendar` |
| `(student)/student/campus` | `/student/campus` |
| `(student)/student/class-dashboard` | `/student/class-dashboard` |
| `(student)/student/class-requests` | `/student/class-requests` |
| `(student)/student/complaints/[id]` | `/student/complaints/[id]` |
| `(student)/student/complaints/new` | `/student/complaints/new` |
| `(student)/student/complaints` | `/student/complaints` |
| `(student)/student/coordinator` | `/student/coordinator` |
| `(student)/student/dashboard` | `/student/dashboard` |
| `(student)/student/exams` | `/student/exams` |
| `(student)/student/faculty/[id]` | `/student/faculty/[id]` |
| `(student)/student/fees` | `/student/fees` |
| `(student)/student/gate-pass` | `/student/gate-pass` |
| `(student)/student/history` | `/student/history` |
| `(student)/student/hostel-mess` | `/student/hostel-mess` |
| `(student)/student/hub` | `/student/hub` |
| `(student)/student/id` | `/student/id` |
| `(student)/student/knowledge` | `/student/knowledge` |
| `(student)/student/leave-requests` | `/student/leave-requests` |
| `(student)/student/library` | `/student/library` |
| `(student)/student/marks` | `/student/marks` |
| `(student)/student/materials` | `/student/materials` |
| `(student)/student/mess-bill` | `/student/mess-bill` |
| `(student)/student/mess/hierarchy` | `/student/mess/hierarchy` |
| `(student)/student/mess` | `/student/mess` |
| `(student)/student/mess/qr` | `/student/mess/qr` |
| `(student)/student/mess/reviews` | `/student/mess/reviews` |
| `(student)/student/mess/special` | `/student/mess/special` |
| `(student)/student/mess/token/[eventId]` | `/student/mess/token/[eventId]` |
| `(student)/student/mess/token` | `/student/mess/token` |
| `(student)/student/my-events` | `/student/my-events` |
| `(student)/student/notifications/alerts` | `/student/notifications/alerts` |
| `(student)/student/notifications/announcements` | `/student/notifications/announcements` |
| `(student)/student/notifications` | `/student/notifications` |
| `(student)/student` | `/student` |
| `(student)/student/pass-application` | `/student/pass-application` |
| `(student)/student/passes/[ticket]` | `/student/passes/[ticket]` |
| `(student)/student/passes` | `/student/passes` |
| `(student)/student/permissions/new` | `/student/permissions/new` |
| `(student)/student/permissions` | `/student/permissions` |
| `(student)/student/profile-security` | `/student/profile-security` |
| `(student)/student/profile-security/pass-qr` | `/student/profile-security/pass-qr` |
| `(student)/student/profile-security/sessions` | `/student/profile-security/sessions` |
| `(student)/student/profile` | `/student/profile` |
| `(student)/student/profile/privacy` | `/student/profile/privacy` |
| `(student)/student/qr` | `/student/qr` |
| `(student)/student/recap` | `/student/recap` |
| `(student)/student/register` | `/student/register` |
| `(student)/student/request-tracking` | `/student/request-tracking` |
| `(student)/student/scholarships` | `/student/scholarships` |
| `(student)/student/services` | `/student/services` |
| `(student)/student/session-distribution` | `/student/session-distribution` |
| `(student)/student/session-overview` | `/student/session-overview` |
| `(student)/student/sos` | `/student/sos` |
| `(student)/student/subject/[code]` | `/student/subject/[code]` |
| `(student)/student/timetable` | `/student/timetable` |
| `(student)/student/today-class` | `/student/today-class` |
| `(supervisor)/supervisor/gates/activity` | `/supervisor/gates/activity` |
| `(supervisor)/supervisor/gates/live` | `/supervisor/gates/live` |
| `(supervisor)/supervisor/gates/monitoring` | `/supervisor/gates/monitoring` |
| `(supervisor)/supervisor/gates` | `/supervisor/gates` |
| `(supervisor)/supervisor/gates/wall` | `/supervisor/gates/wall` |
| `(supervisor)/supervisor/hierarchy` | `/supervisor/hierarchy` |
| `(supervisor)/supervisor/home` | `/supervisor/home` |
| `(supervisor)/supervisor/muster` | `/supervisor/muster` |
| `(supervisor)/supervisor` | `/supervisor` |
| `(supervisor)/supervisor/profile` | `/supervisor/profile` |
| `(supervisor)/supervisor/reports` | `/supervisor/reports` |
| `(supervisor)/supervisor/response/escalations` | `/supervisor/response/escalations` |
| `(supervisor)/supervisor/response/exceptions` | `/supervisor/response/exceptions` |
| `(supervisor)/supervisor/response/incidents` | `/supervisor/response/incidents` |
| `(supervisor)/supervisor/response` | `/supervisor/response` |
| `(supervisor)/supervisor/security` | `/supervisor/security` |
| `(supervisor)/supervisor/security/presence` | `/supervisor/security/presence` |
| `(supervisor)/supervisor/shift/handover` | `/supervisor/shift/handover` |
| `(supervisor)/supervisor/shift/history` | `/supervisor/shift/history` |
| `(supervisor)/supervisor/shift/live` | `/supervisor/shift/live` |
| `(supervisor)/supervisor/shift` | `/supervisor/shift` |
| `(supervisor)/supervisor/shifts` | `/supervisor/shifts` |
| `(supervisor)/supervisor/team/curfew` | `/supervisor/team/curfew` |
| `(supervisor)/supervisor/team` | `/supervisor/team` |
| `(supervisor)/supervisor/team/posts` | `/supervisor/team/posts` |
| `(supervisor)/supervisor/team/shifts` | `/supervisor/team/shifts` |
| `(supervisor)/supervisor/team/workers` | `/supervisor/team/workers` |
| `(sysadmin)/sysadmin/academic-status` | `/sysadmin/academic-status` |
| `(sysadmin)/sysadmin/access-keys` | `/sysadmin/access-keys` |
| `(sysadmin)/sysadmin/access` | `/sysadmin/access` |
| `(sysadmin)/sysadmin/achievements` | `/sysadmin/achievements` |
| `(sysadmin)/sysadmin/actions` | `/sysadmin/actions` |
| `(sysadmin)/sysadmin/adapters-and-runtime` | `/sysadmin/adapters-and-runtime` |
| `(sysadmin)/sysadmin/admin-center` | `/sysadmin/admin-center` |
| `(sysadmin)/sysadmin/agent-command-center` | `/sysadmin/agent-command-center` |
| `(sysadmin)/sysadmin/ai` | `/sysadmin/ai` |
| `(sysadmin)/sysadmin/alerts` | `/sysadmin/alerts` |
| `(sysadmin)/sysadmin/alerts/rules` | `/sysadmin/alerts/rules` |
| `(sysadmin)/sysadmin/alumni/auto` | `/sysadmin/alumni/auto` |
| `(sysadmin)/sysadmin/alumni/deprovisioned` | `/sysadmin/alumni/deprovisioned` |
| `(sysadmin)/sysadmin/alumni/graduated` | `/sysadmin/alumni/graduated` |
| `(sysadmin)/sysadmin/alumni` | `/sysadmin/alumni` |
| `(sysadmin)/sysadmin/analytics` | `/sysadmin/analytics` |
| `(sysadmin)/sysadmin/announcements` | `/sysadmin/announcements` |
| `(sysadmin)/sysadmin/app-map` | `/sysadmin/app-map` |
| `(sysadmin)/sysadmin/application-health` | `/sysadmin/application-health` |
| `(sysadmin)/sysadmin/approvals` | `/sysadmin/approvals` |
| `(sysadmin)/sysadmin/attendance` | `/sysadmin/attendance` |
| `(sysadmin)/sysadmin/audit` | `/sysadmin/audit` |
| `(sysadmin)/sysadmin/autonomous` | `/sysadmin/autonomous` |
| `(sysadmin)/sysadmin/autopilot` | `/sysadmin/autopilot` |
| `(sysadmin)/sysadmin/backup-maintenance` | `/sysadmin/backup-maintenance` |
| `(sysadmin)/sysadmin/backup` | `/sysadmin/backup` |
| `(sysadmin)/sysadmin/bot` | `/sysadmin/bot` |
| `(sysadmin)/sysadmin/campus-map` | `/sysadmin/campus-map` |
| `(sysadmin)/sysadmin/center` | `/sysadmin/center` |
| `(sysadmin)/sysadmin/classes` | `/sysadmin/classes` |
| `(sysadmin)/sysadmin/coc` | `/sysadmin/coc` |
| `(sysadmin)/sysadmin/communities` | `/sysadmin/communities` |
| `(sysadmin)/sysadmin/compliance` | `/sysadmin/compliance` |
| `(sysadmin)/sysadmin/consent` | `/sysadmin/consent` |
| `(sysadmin)/sysadmin/cron` | `/sysadmin/cron` |
| `(sysadmin)/sysadmin/data` | `/sysadmin/data` |
| `(sysadmin)/sysadmin/database-health` | `/sysadmin/database-health` |
| `(sysadmin)/sysadmin/departments` | `/sysadmin/departments` |
| `(sysadmin)/sysadmin/deployments` | `/sysadmin/deployments` |
| `(sysadmin)/sysadmin/devices` | `/sysadmin/devices` |
| `(sysadmin)/sysadmin/docker-services` | `/sysadmin/docker-services` |
| `(sysadmin)/sysadmin/events` | `/sysadmin/events` |
| `(sysadmin)/sysadmin/exam-day` | `/sysadmin/exam-day` |
| `(sysadmin)/sysadmin/exit-reasons` | `/sysadmin/exit-reasons` |
| `(sysadmin)/sysadmin/faculty-assignments` | `/sysadmin/faculty-assignments` |
| `(sysadmin)/sysadmin/feature-flags` | `/sysadmin/feature-flags` |
| `(sysadmin)/sysadmin/gate-schedule` | `/sysadmin/gate-schedule` |
| `(sysadmin)/sysadmin/gates` | `/sysadmin/gates` |
| `(sysadmin)/sysadmin/governance` | `/sysadmin/governance` |
| `(sysadmin)/sysadmin/health/[tab]` | `/sysadmin/health/[tab]` |
| `(sysadmin)/sysadmin/health` | `/sysadmin/health` |
| `(sysadmin)/sysadmin/hostel-tickets` | `/sysadmin/hostel-tickets` |
| `(sysadmin)/sysadmin/infrastructure` | `/sysadmin/infrastructure` |
| `(sysadmin)/sysadmin/integrations` | `/sysadmin/integrations` |
| `(sysadmin)/sysadmin/jobs` | `/sysadmin/jobs` |
| `(sysadmin)/sysadmin/kernel-health` | `/sysadmin/kernel-health` |
| `(sysadmin)/sysadmin/kernel` | `/sysadmin/kernel` |
| `(sysadmin)/sysadmin/maintenance` | `/sysadmin/maintenance` |
| `(sysadmin)/sysadmin/manage` | `/sysadmin/manage` |
| `(sysadmin)/sysadmin/mess/analytics` | `/sysadmin/mess/analytics` |
| `(sysadmin)/sysadmin/mess/days` | `/sysadmin/mess/days` |
| `(sysadmin)/sysadmin/mess/items` | `/sysadmin/mess/items` |
| `(sysadmin)/sysadmin/mess` | `/sysadmin/mess` |
| `(sysadmin)/sysadmin/mess/today` | `/sysadmin/mess/today` |
| `(sysadmin)/sysadmin/modules` | `/sysadmin/modules` |
| `(sysadmin)/sysadmin/monitoring/containers` | `/sysadmin/monitoring/containers` |
| `(sysadmin)/sysadmin/monitoring/database` | `/sysadmin/monitoring/database` |
| `(sysadmin)/sysadmin/monitoring/grafana` | `/sysadmin/monitoring/grafana` |
| `(sysadmin)/sysadmin/monitoring/logs` | `/sysadmin/monitoring/logs` |
| `(sysadmin)/sysadmin/monitoring/metrics` | `/sysadmin/monitoring/metrics` |
| `(sysadmin)/sysadmin/monitoring` | `/sysadmin/monitoring` |
| `(sysadmin)/sysadmin/navigation` | `/sysadmin/navigation` |
| `(sysadmin)/sysadmin/notifications` | `/sysadmin/notifications` |
| `(sysadmin)/sysadmin` | `/sysadmin` |
| `(sysadmin)/sysadmin/parents` | `/sysadmin/parents` |
| `(sysadmin)/sysadmin/people` | `/sysadmin/people` |
| `(sysadmin)/sysadmin/policy-console` | `/sysadmin/policy-console` |
| `(sysadmin)/sysadmin/policy` | `/sysadmin/policy` |
| `(sysadmin)/sysadmin/profile` | `/sysadmin/profile` |
| `(sysadmin)/sysadmin/promotions` | `/sysadmin/promotions` |
| `(sysadmin)/sysadmin/reasons` | `/sysadmin/reasons` |
| `(sysadmin)/sysadmin/redis-worker` | `/sysadmin/redis-worker` |
| `(sysadmin)/sysadmin/reports` | `/sysadmin/reports` |
| `(sysadmin)/sysadmin/retention-policies` | `/sysadmin/retention-policies` |
| `(sysadmin)/sysadmin/roles` | `/sysadmin/roles` |
| `(sysadmin)/sysadmin/runbooks` | `/sysadmin/runbooks` |
| `(sysadmin)/sysadmin/runtime` | `/sysadmin/runtime` |
| `(sysadmin)/sysadmin/safety` | `/sysadmin/safety` |
| `(sysadmin)/sysadmin/scheduled-jobs` | `/sysadmin/scheduled-jobs` |
| `(sysadmin)/sysadmin/scheduling` | `/sysadmin/scheduling` |
| `(sysadmin)/sysadmin/security-and-topology` | `/sysadmin/security-and-topology` |
| `(sysadmin)/sysadmin/security` | `/sysadmin/security` |
| `(sysadmin)/sysadmin/security/posture` | `/sysadmin/security/posture` |
| `(sysadmin)/sysadmin/sessions` | `/sysadmin/sessions` |
| `(sysadmin)/sysadmin/settings` | `/sysadmin/settings` |
| `(sysadmin)/sysadmin/sms/templates` | `/sysadmin/sms/templates` |
| `(sysadmin)/sysadmin/staff` | `/sysadmin/staff` |
| `(sysadmin)/sysadmin/students/[id]` | `/sysadmin/students/[id]` |
| `(sysadmin)/sysadmin/students` | `/sysadmin/students` |
| `(sysadmin)/sysadmin/subjects` | `/sysadmin/subjects` |
| `(sysadmin)/sysadmin/support` | `/sysadmin/support` |
| `(sysadmin)/sysadmin/system` | `/sysadmin/system` |
| `(sysadmin)/sysadmin/topology` | `/sysadmin/topology` |
| `(sysadmin)/sysadmin/webhooks` | `/sysadmin/webhooks` |
| `about` | `about` |
| `admin/duty-schedule` | `admin/duty-schedule` |
| `admin/hierarchy` | `admin/hierarchy` |
| `admin/hostel-structure` | `admin/hostel-structure` |
| `admin/profile-config` | `admin/profile-config` |
| `admin/spatial-map` | `admin/spatial-map` |
| `alerts/[id]` | `alerts/[id]` |
| `autopilot` | `autopilot` |
| `bootstrap` | `bootstrap` |
| `campus/events/[id]` | `campus/events/[id]` |
| `campus` | `campus` |
| `chat` | `chat` |
| `circulars/share/[token]` | `circulars/share/[token]` |
| `class-advisor/spatial-map` | `class-advisor/spatial-map` |
| `class-sessions/[sessionId]` | `class-sessions/[sessionId]` |
| `dean/spatial-map` | `dean/spatial-map` |
| `directory` | `directory` |
| `exam-branch/calendar` | `exam-branch/calendar` |
| `exam-branch/discrepancies` | `exam-branch/discrepancies` |
| `exam-branch/docs` | `exam-branch/docs` |
| `exam-branch/hierarchy` | `exam-branch/hierarchy` |
| `exam-branch/home` | `exam-branch/home` |
| `exam-branch/oie-approval-requests` | `exam-branch/oie-approval-requests` |
| `exam-branch/oie-handoff` | `exam-branch/oie-handoff` |
| `exam-branch` | `exam-branch` |
| `exam-branch/profile` | `exam-branch/profile` |
| `exam-branch/records` | `exam-branch/records` |
| `exam-branch/reports` | `exam-branch/reports` |
| `exam-branch/spatial-map` | `exam-branch/spatial-map` |
| `exam-branch/verification` | `exam-branch/verification` |
| `exam-superintendent/spatial-map` | `exam-superintendent/spatial-map` |
| `exam/superintendent/hierarchy` | `exam/superintendent/hierarchy` |
| `exam/superintendent/home` | `exam/superintendent/home` |
| `exam/superintendent/incidents` | `exam/superintendent/incidents` |
| `exam/superintendent` | `exam/superintendent` |
| `exam/superintendent/reports` | `exam/superintendent/reports` |
| `exam/superintendent/schedule` | `exam/superintendent/schedule` |
| `faculty/academics` | `faculty/academics` |
| `faculty/assignments/[assignmentId]` | `faculty/assignments/[assignmentId]` |
| `faculty/assignments` | `faculty/assignments` |
| `faculty/attendance/command-center` | `faculty/attendance/command-center` |
| `faculty/attendance/live/[id]` | `faculty/attendance/live/[id]` |
| `faculty/attendance/live` | `faculty/attendance/live` |
| `faculty/attendance` | `faculty/attendance` |
| `faculty/attendance/pre-class` | `faculty/attendance/pre-class` |
| `faculty/attendance/take` | `faculty/attendance/take` |
| `faculty/bridge` | `faculty/bridge` |
| `faculty/evaluations` | `faculty/evaluations` |
| `faculty/internal-exams` | `faculty/internal-exams` |
| `faculty/marks` | `faculty/marks` |
| `faculty/marks/student/[studentId]` | `faculty/marks/student/[studentId]` |
| `faculty/materials` | `faculty/materials` |
| `faculty/mentees/[studentId]` | `faculty/mentees/[studentId]` |
| `faculty/mentees` | `faculty/mentees` |
| `faculty` | `faculty` |
| `faculty/periods/[periodNo]` | `faculty/periods/[periodNo]` |
| `faculty/profile` | `faculty/profile` |
| `faculty/schedule` | `faculty/schedule` |
| `faculty/spatial-map` | `faculty/spatial-map` |
| `forbidden` | `forbidden` |
| `help` | `help` |
| `hierarchy` | `hierarchy` |
| `lock` | `lock` |
| `login/[role]` | `login/[role]` |
| `login/operator` | `login/operator` |
| `login` | `login` |
| `mentor/spatial-map` | `mentor/spatial-map` |
| `mess-incharge/spatial-map` | `mess-incharge/spatial-map` |
| `mess/default` | `mess/default` |
| `movements/[id]` | `movements/[id]` |
| `org-map` | `org-map` |
| `positions/[positionId]` | `positions/[positionId]` |
| `profile/[userId]` | `profile/[userId]` |
| `profile` | `profile` |
| `profile/personal` | `profile/personal` |
| `record/[type]/[id]` | `record/[type]/[id]` |
| `reset-password` | `reset-password` |
| `security-lead/spatial-map` | `security-lead/spatial-map` |
| `security/[category]` | `security/[category]` |
| `security` | `security` |
| `settings/notifications` | `settings/notifications` |
| `settings` | `settings` |
| `settings/password` | `settings/password` |
| `student/attendance/confirm` | `student/attendance/confirm` |
| `super-admin/spatial-map` | `super-admin/spatial-map` |
| `supervisor/spatial-map` | `supervisor/spatial-map` |
| `support` | `support` |
| `sysadmin/roles-hierarchy` | `sysadmin/roles-hierarchy` |
| `visitor/approval-status` | `visitor/approval-status` |
| `visitor/checkin-out` | `visitor/checkin-out` |
| `visitor/history` | `visitor/history` |
| `visitor/host-info` | `visitor/host-info` |
| `visitor` | `visitor` |
| `visitor/profile` | `visitor/profile` |
| `visitor/registration` | `visitor/registration` |
| `visitor/request` | `visitor/request` |
| `visitor/visit-details` | `visitor/visit-details` |
| `visitor/visit` | `visitor/visit` |
| `warden` | `warden` |