# API Reference

Total API endpoints: 1112

## /api/[...path]
- `src/app/api/mobile/[...path]/route.ts`

## /api/[assignmentId]
- `src/app/api/assignments/[assignmentId]/bulk-grade/route.ts`
- `src/app/api/assignments/[assignmentId]/confirm-complete/route.ts`
- `src/app/api/assignments/[assignmentId]/grade/[studentId]/route.ts`
- `src/app/api/assignments/[assignmentId]/submit/route.ts`

## /api/[dept]
- `src/app/api/departments/[dept]/classes/route.ts`

## /api/[id]
- `src/app/api/access-requests/[id]/decide/route.ts`
- `src/app/api/achievements/[id]/share/route.ts`
- `src/app/api/alerts/[id]/route.ts`
- `src/app/api/announcements/[id]/dismiss/route.ts`
- `src/app/api/announcements/[id]/follow/route.ts`
- `src/app/api/announcements/[id]/route.ts`
- `src/app/api/anomalies/[id]/action/route.ts`
- `src/app/api/campus-feed/[id]/dismiss/route.ts`
- `src/app/api/campus-feed/[id]/seen/route.ts`
- `src/app/api/cases/[id]/route.ts`
- `src/app/api/circulars/[id]/compliance/route.ts`
- `src/app/api/circulars/[id]/decide/route.ts`
- `src/app/api/circulars/[id]/noted/route.ts`
- `src/app/api/circulars/[id]/relay/route.ts`
- `src/app/api/circulars/[id]/remind/route.ts`
- `src/app/api/class-level-issues/[id]/resolve/route.ts`
- `src/app/api/class-messages/[id]/release/route.ts`
- `src/app/api/class-requests/[id]/interest/route.ts`
- `src/app/api/class-requests/[id]/metrics.csv/route.ts`
- `src/app/api/class-requests/[id]/metrics/route.ts`
- `src/app/api/class-requests/[id]/resolve/route.ts`
- `src/app/api/class-requests/[id]/schedule/route.ts`
- `src/app/api/class/[id]/leaderboard.csv/route.ts`
- `src/app/api/class/[id]/leaderboard/route.ts`
- `src/app/api/classes/[id]/attendance/route.ts`
- `src/app/api/classes/[id]/route.ts`
- `src/app/api/classes/[id]/students/route.ts`
- `src/app/api/complaints/[id]/attachments/[attId]/route.ts`
- `src/app/api/complaints/[id]/attachments/route.ts`
- `src/app/api/complaints/[id]/call/route.ts`
- `src/app/api/complaints/[id]/cosign/route.ts`
- `src/app/api/complaints/[id]/feedback/route.ts`
- `src/app/api/complaints/[id]/reopen/route.ts`
- `src/app/api/complaints/[id]/route.ts`
- `src/app/api/complaints/[id]/timeline/route.ts`
- `src/app/api/complaints/[id]/viewers/route.ts`
- `src/app/api/confirmations/[id]/decide/route.ts`
- `src/app/api/faculty-assignments/[id]/route.ts`
- `src/app/api/gates/[id]/route.ts`
- `src/app/api/integrations/[id]/route.ts`
- `src/app/api/integrations/[id]/sync/route.ts`
- `src/app/api/muster/[id]/checkin/route.ts`
- `src/app/api/muster/[id]/close/route.ts`
- `src/app/api/notifications/[id]/route.ts`
- `src/app/api/positions/[id]/occupants/route.ts`
- `src/app/api/positions/[id]/route.ts`
- `src/app/api/sos/[id]/cancel/route.ts`
- `src/app/api/sos/[id]/dispatch/[did]/accept/route.ts`
- `src/app/api/sos/[id]/dispatch/[did]/cleared/route.ts`
- `src/app/api/sos/[id]/dispatch/[did]/decline/route.ts`
- `src/app/api/sos/[id]/dispatch/[did]/en_route/route.ts`
- `src/app/api/sos/[id]/dispatch/[did]/on_scene/route.ts`
- `src/app/api/sos/[id]/note/route.ts`
- `src/app/api/sos/[id]/route.ts`
- `src/app/api/students/[id]/attendance/route.ts`
- `src/app/api/students/[id]/history/route.ts`
- `src/app/api/students/[id]/movement-stop/route.ts`
- `src/app/api/students/[id]/movements/route.ts`
- `src/app/api/students/[id]/overview/route.ts`
- `src/app/api/students/[id]/route.ts`
- `src/app/api/users/[id]/route.ts`
- `src/app/api/visitors/[id]/check-in/route.ts`
- `src/app/api/visitors/[id]/check-out/route.ts`
- `src/app/api/visitors/[id]/route.ts`

## /api/[passId]
- `src/app/api/passes/[passId]/action/route.ts`
- `src/app/api/passes/[passId]/feedback/route.ts`
- `src/app/api/passes/[passId]/route.ts`
- `src/app/api/passes/[passId]/status/route.ts`

## /api/[sessionId]
- `src/app/api/class-sessions/[sessionId]/confirm/route.ts`
- `src/app/api/class-sessions/[sessionId]/review/route.ts`
- `src/app/api/class-sessions/[sessionId]/route.ts`

## /api/[ticket]
- `src/app/api/permissions/[ticket]/amend/route.ts`
- `src/app/api/permissions/[ticket]/biometric/route.ts`
- `src/app/api/permissions/[ticket]/can-act/route.ts`
- `src/app/api/permissions/[ticket]/comments/route.ts`
- `src/app/api/permissions/[ticket]/document/route.ts`
- `src/app/api/permissions/[ticket]/document/verify/route.ts`
- `src/app/api/permissions/[ticket]/escalate/route.ts`
- `src/app/api/permissions/[ticket]/forward-bundle/route.ts`
- `src/app/api/permissions/[ticket]/forward/route.ts`
- `src/app/api/permissions/[ticket]/qr/route.ts`
- `src/app/api/permissions/[ticket]/revoke/route.ts`
- `src/app/api/permissions/[ticket]/route.ts`
- `src/app/api/permissions/[ticket]/sign/route.ts`
- `src/app/api/permissions/[ticket]/track/route.ts`
- `src/app/api/permissions/[ticket]/upload/route.ts`
- `src/app/api/permissions/[ticket]/verify/route.ts`

## /api/[uniqueId]
- `src/app/api/persons/[uniqueId]/history/csv/route.ts`
- `src/app/api/persons/[uniqueId]/history/route.ts`
- `src/app/api/persons/[uniqueId]/route.ts`

## /api/[userId]
- `src/app/api/profiles/[userId]/route.ts`

## /api/_drill
- `src/app/api/auth/_drill/token-short/route.ts`

## /api/academic
- `src/app/api/admin/academic/route.ts`

## /api/academic-automation
- `src/app/api/admin/academic-automation/route.ts`
- `src/app/api/cron/academic-automation/route.ts`

## /api/academic-plan
- `src/app/api/student/academic-plan/route.ts`

## /api/academics
- `src/app/api/vp/academics/route.ts`

## /api/academics-department
- `src/app/api/approver/academics-department/route.ts`

## /api/access
- `src/app/api/admin/access/overview/route.ts`
- `src/app/api/exam/access/route.ts`

## /api/access-exceptions
- `src/app/api/exam/access-exceptions/route.ts`

## /api/access-log
- `src/app/api/me/access-log/route.ts`

## /api/achievements
- `src/app/api/admin/achievements/verify/route.ts`
- `src/app/api/campus/achievements/route.ts`
- `src/app/api/engagement/achievements/review/route.ts`

## /api/actions
- `src/app/api/admin/actions/route.ts`
- `src/app/api/sysadmin/actions/[id]/approve/route.ts`
- `src/app/api/sysadmin/actions/[id]/route.ts`
- `src/app/api/sysadmin/actions/route.ts`

## /api/active
- `src/app/api/announcements/active/route.ts`
- `src/app/api/lockdown/active/route.ts`
- `src/app/api/muster/active/route.ts`
- `src/app/api/permissions/active/route.ts`

## /api/active-lockdown
- `src/app/api/me/active-lockdown/route.ts`

## /api/adapters
- `src/app/api/sysadmin/adapters/upsert-or-test/route.ts`

## /api/advanced
- `src/app/api/analytics/advanced/route.ts`
- `src/app/api/operator/advanced/route.ts`

## /api/agent-traces
- `src/app/api/sysadmin/agent-traces/route.ts`

## /api/alertmanager
- `src/app/api/webhooks/alertmanager/route.ts`

## /api/alerts
- `src/app/api/admin/alerts/overview/route.ts`
- `src/app/api/admin/alerts/route.ts`
- `src/app/api/admin/alerts/rules/route.ts`
- `src/app/api/admin/alerts/runbooks/overview/route.ts`
- `src/app/api/admin/alerts/safety/overview/route.ts`
- `src/app/api/admin/alerts/stream/route.ts`
- `src/app/api/emergency/alerts/[id]/acknowledge/route.ts`
- `src/app/api/emergency/alerts/[id]/resolve/route.ts`
- `src/app/api/emergency/alerts/route.ts`

## /api/alerts-eval
- `src/app/api/cron/alerts-eval/route.ts`

## /api/allocation-windows
- `src/app/api/admin/allocation-windows/[id]/toggle/route.ts`
- `src/app/api/admin/allocation-windows/route.ts`

## /api/alumni
- `src/app/api/admin/alumni/overview/route.ts`
- `src/app/api/admin/alumni/route.ts`

## /api/analytics
- `src/app/api/admin/analytics/alyze/route.ts`
- `src/app/api/admin/analytics/live/route.ts`
- `src/app/api/admin/analytics/route.ts`
- `src/app/api/admin/analytics/users/engagement/route.ts`
- `src/app/api/admin/analytics/users/inactive/route.ts`
- `src/app/api/admin/analytics/users/trends/route.ts`
- `src/app/api/campus-extra/analytics/route.ts`
- `src/app/api/complaints/analytics/domain-breakdown/route.ts`
- `src/app/api/complaints/analytics/satisfaction/route.ts`
- `src/app/api/complaints/analytics/sla-breaches/route.ts`
- `src/app/api/complaints/analytics/summary/route.ts`
- `src/app/api/mess/analytics/route.ts`

## /api/announcements
- `src/app/api/admin/announcements/[id]/route.ts`
- `src/app/api/admin/announcements/route.ts`
- `src/app/api/chat/announcements/dispatch/route.ts`
- `src/app/api/chat/announcements/prepare/route.ts`

## /api/anomalies
- `src/app/api/reconciliation/anomalies/[id]/action/route.ts`
- `src/app/api/reconciliation/anomalies/route.ts`

## /api/anti-ragging-alert-config
- `src/app/api/admin/anti-ragging-alert-config/route.ts`

## /api/anti-ragging-config
- `src/app/api/admin/anti-ragging-config/route.ts`

## /api/application-health
- `src/app/api/sysadmin/application-health/route.ts`

## /api/apply
- `src/app/api/scans/apply/route.ts`

## /api/approval-password
- `src/app/api/auth/approval-password/rotate/route.ts`
- `src/app/api/auth/approval-password/set/route.ts`

## /api/approval-password-status
- `src/app/api/admin/approval-password-status/[userId]/route.ts`

## /api/approvals
- `src/app/api/sysadmin/approvals/two-person/route.ts`

## /api/approved
- `src/app/api/permissions/approved/route.ts`

## /api/arrivals
- `src/app/api/mess/arrivals/route.ts`

## /api/assign
- `src/app/api/alerts/assign/route.ts`

## /api/assignees
- `src/app/api/supervisor/assignees/route.ts`

## /api/assignment-due-reminders
- `src/app/api/cron/assignment-due-reminders/route.ts`

## /api/assignment-tree
- `src/app/api/admin/assignment-tree/route.ts`

## /api/assignments
- `src/app/api/faculty/assignments/route.ts`
- `src/app/api/student/assignments/route.ts`
- `src/app/api/workers/assignments/route.ts`

## /api/assistant
- `src/app/api/campus/assistant/route.ts`

## /api/attendance
- `src/app/api/admin/attendance/bulk-import/route.ts`
- `src/app/api/admin/attendance/route.ts`
- `src/app/api/faculty/attendance/amend/route.ts`
- `src/app/api/faculty/attendance/confirm/route.ts`
- `src/app/api/faculty/attendance/export/route.ts`
- `src/app/api/faculty/attendance/lock/route.ts`
- `src/app/api/faculty/attendance/roster/[studentId]/route.ts`
- `src/app/api/faculty/attendance/roster/route.ts`
- `src/app/api/faculty/attendance/route.ts`
- `src/app/api/faculty/attendance/session/route.ts`
- `src/app/api/faculty/attendance/student-disputes/route.ts`
- `src/app/api/faculty/attendance/take/route.ts`
- `src/app/api/faculty/attendance/upcoming/route.ts`
- `src/app/api/hod/attendance/performance/route.ts`
- `src/app/api/mess/attendance/route.ts`
- `src/app/api/staff/attendance/route.ts`
- `src/app/api/student/attendance/condonation/route.ts`
- `src/app/api/student/attendance/dispute/route.ts`
- `src/app/api/student/attendance/live/route.ts`
- `src/app/api/student/attendance/overview/route.ts`
- `src/app/api/student/attendance/route.ts`
- `src/app/api/student/attendance/threshold/route.ts`
- `src/app/api/workers/attendance/route.ts`

## /api/attendance-calendar
- `src/app/api/student/attendance-calendar/route.ts`

## /api/attendance-exceptions
- `src/app/api/staff/attendance-exceptions/route.ts`

## /api/attention
- `src/app/api/principal/attention/[id]/resolve/route.ts`
- `src/app/api/principal/attention/route.ts`

## /api/audit
- `src/app/api/admin/audit/export/route.ts`
- `src/app/api/admin/audit/route.ts`
- `src/app/api/admin/audit/stats/route.ts`
- `src/app/api/complaints/audit/trail/route.ts`
- `src/app/api/principal/audit/route.ts`

## /api/audit-chain
- `src/app/api/cron/audit-chain/route.ts`

## /api/audit-logs
- `src/app/api/admin/audit-logs/route.ts`

## /api/audit-rotate
- `src/app/api/cron/audit-rotate/route.ts`

## /api/authority-add
- `src/app/api/activity/authority-add/route.ts`

## /api/auto-assign
- `src/app/api/admin/auto-assign/apply/route.ts`

## /api/automation
- `src/app/api/admin/automation/deployments/overview/route.ts`
- `src/app/api/admin/automation/jobs/overview/route.ts`
- `src/app/api/admin/automation/maintenance/overview/route.ts`

## /api/automation-controls
- `src/app/api/sysadmin/automation-controls/[id]/route.ts`
- `src/app/api/sysadmin/automation-controls/route.ts`

## /api/autonomous-monitoring
- `src/app/api/sysadmin/autonomous-monitoring/route.ts`

## /api/autopilot
- `src/app/api/sysadmin/autopilot/route.ts`

## /api/award
- `src/app/api/achievements/award/route.ts`

## /api/backup
- `src/app/api/admin/backup/route.ts`
- `src/app/api/admin/backup/stats/route.ts`
- `src/app/api/admin/backup/verify/route.ts`

## /api/backup-maintenance-center
- `src/app/api/sysadmin/backup-maintenance-center/route.ts`

## /api/backup-repo
- `src/app/api/sysadmin/backup-repo/route.ts`

## /api/backup-status
- `src/app/api/sysadmin/backup-status/route.ts`

## /api/bills
- `src/app/api/mess/bills/route.ts`

## /api/birthday-check
- `src/app/api/cron/birthday-check/route.ts`

## /api/blocks
- `src/app/api/hostel/blocks/[block]/rooms/route.ts`
- `src/app/api/hostel/blocks/[block]/students/route.ts`
- `src/app/api/hostel/blocks/route.ts`

## /api/bootstrap
- `src/app/api/auth/bootstrap/route.ts`

## /api/bot
- `src/app/api/sysadmin/bot/anomaly/route.ts`

## /api/branch-regulation-bindings
- `src/app/api/admin/branch-regulation-bindings/[branchCode]/[regulationCode]/window/route.ts`

## /api/branches
- `src/app/api/admin/branches/[code]/assignment-mode/route.ts`
- `src/app/api/admin/branches/route.ts`

## /api/bridge
- `src/app/api/faculty/bridge/reply/route.ts`
- `src/app/api/hostel/bridge/reply-or-recall/route.ts`
- `src/app/api/oie/bridge/reply-or-recall/route.ts`
- `src/app/api/vp/bridge/route.ts`

## /api/bulk
- `src/app/api/permissions/bulk/route.ts`
- `src/app/api/users/bulk/commit/route.ts`
- `src/app/api/users/bulk/route.ts`
- `src/app/api/users/bulk/validate/route.ts`

## /api/bulk-graduate
- `src/app/api/users/bulk-graduate/route.ts`

## /api/calendar
- `src/app/api/campus-extra/calendar/route.ts`

## /api/campus
- `src/app/api/analytics/campus/route.ts`

## /api/candidate-attendance
- `src/app/api/exam/candidate-attendance/route.ts`

## /api/capabilities
- `src/app/api/chat/capabilities/route.ts`
- `src/app/api/student/capabilities/route.ts`

## /api/caretaker
- `src/app/api/ops/caretaker/night-roll/route.ts`
- `src/app/api/ops/caretaker/ticket/route.ts`

## /api/cases
- `src/app/api/admin/cases/route.ts`
- `src/app/api/anti-ragging/cases/[id]/route.ts`
- `src/app/api/anti-ragging/cases/route.ts`

## /api/catalog
- `src/app/api/config/catalog/route.ts`

## /api/catalogs
- `src/app/api/academic/catalogs/route.ts`

## /api/catch-up
- `src/app/api/principal/catch-up/route.ts`

## /api/categories
- `src/app/api/admin/categories/route.ts`
- `src/app/api/complaints/categories/route.ts`
- `src/app/api/ref/categories/route.ts`

## /api/center
- `src/app/api/sysadmin/center/route.ts`

## /api/change-password
- `src/app/api/auth/change-password/route.ts`

## /api/chat
- `src/app/api/bot/chat/route.ts`

## /api/child-activity
- `src/app/api/parent/child-activity/route.ts`

## /api/circular-workflow
- `src/app/api/agent/circular-workflow/route.ts`

## /api/circulars
- `src/app/api/admin/circulars/route.ts`

## /api/claim-codes
- `src/app/api/supervisor/claim-codes/route.ts`

## /api/claim-gate
- `src/app/api/operator/claim-gate/route.ts`

## /api/class
- `src/app/api/faculty/class/[id]/route.ts`
- `src/app/api/hod/class/[id]/set-cr/route.ts`

## /api/class-attendance
- `src/app/api/principal/class-attendance/route.ts`

## /api/class-confirmation-prompts
- `src/app/api/cron/class-confirmation-prompts/route.ts`

## /api/class-issue-aggregation
- `src/app/api/cron/class-issue-aggregation/route.ts`

## /api/class-message-release
- `src/app/api/cron/class-message-release/route.ts`

## /api/class-reminders
- `src/app/api/cron/class-reminders/route.ts`

## /api/class-review-prompt
- `src/app/api/cron/class-review-prompt/route.ts`

## /api/classes
- `src/app/api/admin/classes/route.ts`
- `src/app/api/hod/classes/[id]/attendance/route.ts`

## /api/college-info
- `src/app/api/config/college-info/route.ts`

## /api/communities
- `src/app/api/campus/communities/[id]/join/route.ts`
- `src/app/api/campus/communities/[id]/leave/route.ts`
- `src/app/api/campus/communities/[id]/moderate/route.ts`
- `src/app/api/campus/communities/[id]/posts/route.ts`
- `src/app/api/campus/communities/[id]/report/route.ts`
- `src/app/api/campus/communities/[id]/route.ts`
- `src/app/api/campus/communities/route.ts`

## /api/complaint-categories
- `src/app/api/admin/complaint-categories/[code]/route.ts`
- `src/app/api/admin/complaint-categories/route.ts`

## /api/complaint-sla-sweep
- `src/app/api/cron/complaint-sla-sweep/route.ts`

## /api/complaint-triage
- `src/app/api/cron/complaint-triage/route.ts`

## /api/complaints
- `src/app/api/admin/complaints/categories/route.ts`
- `src/app/api/admin/complaints/chains/route.ts`

## /api/complete
- `src/app/api/onboarding/complete/route.ts`

## /api/compliance
- `src/app/api/admin/compliance/anonymize/route.ts`
- `src/app/api/admin/compliance/export/route.ts`
- `src/app/api/admin/compliance/report/route.ts`

## /api/condonation
- `src/app/api/attendance/condonation/[id]/route.ts`

## /api/conduct
- `src/app/api/sysadmin/conduct/route.ts`

## /api/config
- `src/app/api/admin/config/roll-formats/route.ts`
- `src/app/api/admin/config/roll-formats/test/route.ts`
- `src/app/api/complaints/config/features/route.ts`
- `src/app/api/complaints/config/health/route.ts`
- `src/app/api/complaints/config/notifications/route.ts`
- `src/app/api/complaints/config/permissions/route.ts`
- `src/app/api/complaints/config/priorities/route.ts`
- `src/app/api/complaints/config/routing/route.ts`
- `src/app/api/complaints/config/sla/route.ts`
- `src/app/api/complaints/config/version/route.ts`
- `src/app/api/hostel/config/draft-and-lint/route.ts`
- `src/app/api/system/config/route.ts`

## /api/config-center
- `src/app/api/admin/config-center/overview/route.ts`

## /api/confirm-bulk
- `src/app/api/class-sessions/confirm-bulk/route.ts`

## /api/confirmations
- `src/app/api/class-sessions/confirmations/today/route.ts`

## /api/consent
- `src/app/api/admin/consent/stats/route.ts`
- `src/app/api/family/consent/route.ts`
- `src/app/api/me/consent/route.ts`

## /api/consumption
- `src/app/api/mess/consumption/route.ts`

## /api/contact
- `src/app/api/dev/contact/route.ts`

## /api/contents
- `src/app/api/hod/contents/route.ts`
- `src/app/api/principal/contents/route.ts`

## /api/context
- `src/app/api/traits/context/route.ts`

## /api/coverage-summary
- `src/app/api/supervisor/coverage-summary/route.ts`

## /api/csv
- `src/app/api/movements/csv/route.ts`

## /api/csvvalidationpreview
- `src/app/api/principal/csvvalidationpreview/route.ts`

## /api/curfew-acknowledge
- `src/app/api/student/curfew-acknowledge/route.ts`

## /api/current
- `src/app/api/occupancy/current/route.ts`

## /api/curricula
- `src/app/api/admin/curricula/parse-pdf/route.ts`
- `src/app/api/admin/curricula/route.ts`

## /api/custom-reasons
- `src/app/api/config/custom-reasons/[id]/route.ts`
- `src/app/api/config/custom-reasons/route.ts`

## /api/daily
- `src/app/api/analytics/daily/route.ts`

## /api/daily-stats
- `src/app/api/analytics/daily-stats/route.ts`

## /api/dashboard
- `src/app/api/admin/dashboard/route.ts`
- `src/app/api/hod/dashboard/route.ts`
- `src/app/api/principal/dashboard/route.ts`
- `src/app/api/student/dashboard/route.ts`
- `src/app/api/supervisor/dashboard/route.ts`
- `src/app/api/vp/dashboard/route.ts`

## /api/data
- `src/app/api/admin/data/overview/route.ts`

## /api/database-health
- `src/app/api/sysadmin/database-health/route.ts`

## /api/days
- `src/app/api/mess/days/[id]/route.ts`
- `src/app/api/mess/days/route.ts`

## /api/deadlines
- `src/app/api/academic/deadlines/route.ts`

## /api/decision-history
- `src/app/api/approver/decision-history/route.ts`

## /api/decisions
- `src/app/api/principal/decisions/route.ts`

## /api/default
- `src/app/api/mess/default/route.ts`

## /api/delegation
- `src/app/api/deputy-warden/delegation/route.ts`

## /api/delegation-rules
- `src/app/api/admin/delegation-rules/[id]/route.ts`
- `src/app/api/admin/delegation-rules/route.ts`

## /api/delegations
- `src/app/api/principal/delegations/route.ts`

## /api/departments
- `src/app/api/admin/departments/[id]/route.ts`
- `src/app/api/admin/departments/bulk/commit/route.ts`
- `src/app/api/admin/departments/bulk/validate/route.ts`
- `src/app/api/admin/departments/route.ts`

## /api/deployments
- `src/app/api/admin/deployments/overview/route.ts`
- `src/app/api/admin/deployments/route.ts`
- `src/app/api/sysadmin/deployments/route.ts`

## /api/device-push
- `src/app/api/gate/device-push/route.ts`

## /api/device-settings
- `src/app/api/admin/device-settings/[id]/route.ts`
- `src/app/api/admin/device-settings/route.ts`

## /api/devices
- `src/app/api/gate/devices/route.ts`

## /api/digest
- `src/app/api/principal/digest/route.ts`

## /api/digital-twin
- `src/app/api/admin/digital-twin/route.ts`

## /api/direct-generate
- `src/app/api/permissions/direct-generate/route.ts`

## /api/disk-status
- `src/app/api/admin/disk-status/route.ts`

## /api/dispatch-notifications
- `src/app/api/cron/dispatch-notifications/route.ts`

## /api/documents
- `src/app/api/ai/documents/route.ts`

## /api/domains
- `src/app/api/sysadmin/domains/monthly-review/route.ts`

## /api/doubts
- `src/app/api/chat/doubts/[doubtId]/reply/route.ts`
- `src/app/api/chat/doubts/[doubtId]/route/route.ts`

## /api/drafts
- `src/app/api/campus-feed/drafts/[id]/publish/route.ts`

## /api/drills
- `src/app/api/sysadmin/drills/rearm/[id]/approve/route.ts`
- `src/app/api/sysadmin/drills/rearm/route.ts`
- `src/app/api/sysadmin/drills/route.ts`

## /api/eligibility-rules
- `src/app/api/exam/eligibility-rules/route.ts`

## /api/emergency
- `src/app/api/principal/emergency/route.ts`

## /api/emergency-alert
- `src/app/api/student/emergency-alert/route.ts`

## /api/emergency-contacts
- `src/app/api/config/emergency-contacts/route.ts`

## /api/enhanced
- `src/app/api/analytics/enhanced/route.ts`

## /api/entry-type
- `src/app/api/operator/entry-type/route.ts`

## /api/equivalency-maps
- `src/app/api/admin/equivalency-maps/route.ts`

## /api/escalations
- `src/app/api/principal/escalations/[id]/resolve/route.ts`
- `src/app/api/principal/escalations/route.ts`
- `src/app/api/supervisor/escalations/route.ts`

## /api/evaluations
- `src/app/api/faculty/evaluations/save/route.ts`

## /api/events
- `src/app/api/admin/events/route.ts`
- `src/app/api/campus/events/[id]/attend/route.ts`
- `src/app/api/campus/events/[id]/feedback/route.ts`
- `src/app/api/campus/events/[id]/register/route.ts`
- `src/app/api/campus/events/[id]/route.ts`
- `src/app/api/campus/events/me/registrations/route.ts`
- `src/app/api/campus/events/route.ts`
- `src/app/api/conduct/events/route.ts`
- `src/app/api/gate/events/route.ts`
- `src/app/api/mess/events/[id]/token/[tokenId]/regenerate-code/route.ts`
- `src/app/api/mess/events/[id]/token/[tokenId]/unlock/route.ts`
- `src/app/api/mess/events/[id]/tokens/route.ts`

## /api/exam-eligibility-manifest
- `src/app/api/cron/exam-eligibility-manifest/route.ts`

## /api/exam-review
- `src/app/api/hod/exam-review/route.ts`

## /api/exceptions
- `src/app/api/admin/exceptions/route.ts`
- `src/app/api/schedules/exceptions/route.ts`

## /api/exit-reasons
- `src/app/api/config/exit-reasons/route.ts`

## /api/expire-passes
- `src/app/api/cron/expire-passes/route.ts`

## /api/export
- `src/app/api/admin/export/route.ts`
- `src/app/api/analytics/export/route.ts`
- `src/app/api/complaints/export/advanced/route.ts`
- `src/app/api/family/export/csv/route.ts`
- `src/app/api/permissions/export/route.ts`

## /api/extract
- `src/app/api/scans/extract/route.ts`

## /api/face-time-reconcile
- `src/app/api/cron/face-time-reconcile/route.ts`

## /api/facility-feedback
- `src/app/api/student/facility-feedback/route.ts`

## /api/faculty
- `src/app/api/hod/faculty/[id]/classes/route.ts`
- `src/app/api/hod/faculty/route.ts`

## /api/faculty-review
- `src/app/api/cron/faculty-review/route.ts`

## /api/faculty-tracking
- `src/app/api/admin/faculty-tracking/monthly/route.ts`

## /api/feed
- `src/app/api/campus/feed/route.ts`
- `src/app/api/movements/feed/route.ts`

## /api/feedback
- `src/app/api/bot/feedback/route.ts`
- `src/app/api/campus-extra/feedback/route.ts`
- `src/app/api/supervisor/feedback/route.ts`

## /api/fees
- `src/app/api/student/fees/route.ts`

## /api/flags
- `src/app/api/conduct/flags/[userId]/clear/route.ts`
- `src/app/api/conduct/flags/[userId]/route.ts`
- `src/app/api/conduct/flags/[userId]/set/route.ts`

## /api/flexible-class
- `src/app/api/hod/flexible-class/[id]/route.ts`

## /api/forecasts
- `src/app/api/sysadmin/forecasts/route.ts`

## /api/form-schemas
- `src/app/api/sysadmin/form-schemas/route.ts`

## /api/forms
- `src/app/api/faculty/forms/submit/route.ts`

## /api/freeze
- `src/app/api/visitors/freeze/route.ts`

## /api/gate
- `src/app/api/operator/gate/device-health/route.ts`

## /api/gate-device-configuration
- `src/app/api/admin/gate-device-configuration/route.ts`

## /api/gate-live
- `src/app/api/supervisor/gate-live/route.ts`

## /api/gate-reconcile
- `src/app/api/cron/gate-reconcile/route.ts`

## /api/gates
- `src/app/api/admin/gates/[id]/metrics/route.ts`
- `src/app/api/admin/gates/[id]/route.ts`
- `src/app/api/admin/gates/devices/overview/route.ts`
- `src/app/api/admin/gates/route.ts`
- `src/app/api/admin/gates/schedule/route.ts`
- `src/app/api/security/gates/[gateId]/logs.csv/route.ts`
- `src/app/api/security/gates/[gateId]/logs/route.ts`
- `src/app/api/supervisor/gates/devices/replace/route.ts`
- `src/app/api/supervisor/gates/hardware-health/route.ts`
- `src/app/api/supervisor/gates/headcount/route.ts`

## /api/generate
- `src/app/api/home/generate/route.ts`

## /api/generic
- `src/app/api/admin/generic/route.ts`

## /api/goals
- `src/app/api/campus/goals/[id]/complete/route.ts`
- `src/app/api/campus/goals/route.ts`

## /api/governance
- `src/app/api/admin/governance/audit/overview/route.ts`
- `src/app/api/admin/governance/compliance/overview/route.ts`

## /api/grafana
- `src/app/api/sysadmin/grafana/embed/route.ts`
- `src/app/api/sysadmin/grafana/health/route.ts`

## /api/graph
- `src/app/api/delegations/graph/route.ts`

## /api/groups
- `src/app/api/chat/groups/[groupId]/doubts/route.ts`
- `src/app/api/chat/groups/[groupId]/messages/route.ts`
- `src/app/api/chat/groups/[groupId]/settings/route.ts`
- `src/app/api/chat/groups/[groupId]/stream/route.ts`
- `src/app/api/chat/groups/route.ts`

## /api/guard-posts
- `src/app/api/supervisor/guard-posts/audit/route.ts`
- `src/app/api/supervisor/guard-posts/route.ts`

## /api/guardian
- `src/app/api/student/guardian/route.ts`

## /api/guardian-link
- `src/app/api/student/guardian-link/route.ts`

## /api/guards
- `src/app/api/supervisor/guards/live/route.ts`

## /api/hall-ticket-eligibility
- `src/app/api/exam/hall-ticket-eligibility/route.ts`

## /api/hall-tickets
- `src/app/api/exam/hall-tickets/generate/route.ts`

## /api/handover
- `src/app/api/campus-extra/handover/route.ts`

## /api/hardware
- `src/app/api/hostel/hardware/reconcile/route.ts`

## /api/harness
- `src/app/api/family/harness/route.ts`
- `src/app/api/hostel/harness/route.ts`
- `src/app/api/oie/harness/route.ts`
- `src/app/api/ops/harness/route.ts`
- `src/app/api/principal/harness/route.ts`
- `src/app/api/sysadmin/harness/route.ts`

## /api/health
- `src/app/api/admin/health/full/route.ts`
- `src/app/api/admin/health/overview/route.ts`
- `src/app/api/admin/health/route.ts`
- `src/app/api/me/health/route.ts`

## /api/healthdashboard
- `src/app/api/principal/healthdashboard/route.ts`

## /api/heartbeat
- `src/app/api/auth/heartbeat/route.ts`

## /api/heartbeats
- `src/app/api/monitoring/heartbeats/route.ts`

## /api/hierarchy
- `src/app/api/attendance/hierarchy/route.ts`

## /api/history
- `src/app/api/mess/history/route.ts`
- `src/app/api/mobile/history/route.ts`
- `src/app/api/occupancy/history/route.ts`
- `src/app/api/staff/history/route.ts`
- `src/app/api/vp/history/route.ts`

## /api/holidays
- `src/app/api/admin/holidays/bulk/commit/route.ts`
- `src/app/api/admin/holidays/bulk/validate/route.ts`
- `src/app/api/admin/holidays/route.ts`

## /api/hostel
- `src/app/api/dashboard/hostel/route.ts`

## /api/hostel-summary
- `src/app/api/vp/hostel-summary/route.ts`

## /api/hostel-tickets
- `src/app/api/admin/hostel-tickets/route.ts`

## /api/housekeeping
- `src/app/api/hostel/housekeeping/route.ts`

## /api/housekeeping-tasks
- `src/app/api/hostel-manager/housekeeping-tasks/route.ts`

## /api/idcard
- `src/app/api/mobile/idcard/route.ts`

## /api/identity
- `src/app/api/admin/identity/people/overview/route.ts`

## /api/imports
- `src/app/api/admin/imports/students/commit/route.ts`
- `src/app/api/admin/imports/students/validate/route.ts`

## /api/inbound
- `src/app/api/principal/inbound/[flagId]/respond/route.ts`
- `src/app/api/principal/inbound/route.ts`

## /api/inbox
- `src/app/api/principal/inbox/review/route.ts`

## /api/incidents
- `src/app/api/hostel-manager/incidents/[id]/escalate/route.ts`
- `src/app/api/hostel-manager/incidents/route.ts`

## /api/infrastructure
- `src/app/api/sysadmin/infrastructure/route.ts`

## /api/ingest-pdf
- `src/app/api/campus-feed/ingest-pdf/route.ts`

## /api/insights
- `src/app/api/student/insights/route.ts`

## /api/institutional-configuration
- `src/app/api/admin/institutional-configuration/route.ts`

## /api/interest-polls
- `src/app/api/mess/interest-polls/[id]/close/route.ts`
- `src/app/api/mess/interest-polls/[id]/result/route.ts`
- `src/app/api/mess/interest-polls/[id]/vote/route.ts`
- `src/app/api/mess/interest-polls/route.ts`

## /api/internal-exam
- `src/app/api/faculty/internal-exam/propose/route.ts`

## /api/interpret
- `src/app/api/voice/interpret/route.ts`

## /api/inventory
- `src/app/api/mess/inventory/route.ts`

## /api/issues
- `src/app/api/mess/issues/route.ts`

## /api/jobs
- `src/app/api/admin/jobs/[id]/route.ts`
- `src/app/api/admin/jobs/[id]/run/route.ts`
- `src/app/api/admin/jobs/overview/route.ts`
- `src/app/api/admin/jobs/route.ts`

## /api/kb
- `src/app/api/admin/kb/documents/route.ts`
- `src/app/api/admin/kb/route.ts`

## /api/kiosk
- `src/app/api/admin/kiosk/route.ts`

## /api/kiosk-session
- `src/app/api/operator/kiosk-session/route.ts`

## /api/knowledge
- `src/app/api/campus-extra/knowledge/route.ts`
- `src/app/api/chat/knowledge/route.ts`

## /api/last-scan
- `src/app/api/operator/last-scan/route.ts`

## /api/ldap
- `src/app/api/admin/ldap/sync/route.ts`

## /api/leave
- `src/app/api/parent/leave/acknowledge/route.ts`

## /api/leave-chain
- `src/app/api/cron/leave-chain/route.ts`

## /api/library
- `src/app/api/student/library/route.ts`

## /api/link
- `src/app/api/parents/link/route.ts`

## /api/links
- `src/app/api/guardian/links/reverify/route.ts`

## /api/list
- `src/app/api/presence/list/route.ts`

## /api/live
- `src/app/api/class-sessions/live/route.ts`
- `src/app/api/home/live/route.ts`
- `src/app/api/mess/live/route.ts`
- `src/app/api/security/live/route.ts`

## /api/llm-circuit
- `src/app/api/agent/llm-circuit/route.ts`

## /api/lms
- `src/app/api/integrations/lms/attendance/route.ts`
- `src/app/api/integrations/lms/configure/route.ts`
- `src/app/api/integrations/lms/status/route.ts`
- `src/app/api/integrations/lms/sync/route.ts`

## /api/location
- `src/app/api/operator/location/route.ts`

## /api/locations
- `src/app/api/security/locations/route.ts`

## /api/lock
- `src/app/api/auth/lock/route.ts`

## /api/lockdown
- `src/app/api/admin/lockdown/attempts/route.ts`
- `src/app/api/admin/lockdown/drill/route.ts`
- `src/app/api/admin/lockdown/route.ts`
- `src/app/api/admin/lockdown/stream/route.ts`

## /api/login
- `src/app/api/auth/login/route.ts`
- `src/app/api/mobile/login/route.ts`

## /api/logo
- `src/app/api/brand/logo/route.ts`

## /api/logout
- `src/app/api/auth/logout/route.ts`

## /api/logout-all
- `src/app/api/auth/logout-all/route.ts`

## /api/logs
- `src/app/api/deployment/logs/route.ts`
- `src/app/api/gate/logs/route.ts`
- `src/app/api/integrations/logs/route.ts`
- `src/app/api/sysadmin/logs/route.ts`

## /api/loki-logs
- `src/app/api/sysadmin/loki-logs/route.ts`

## /api/lookup
- `src/app/api/operator/lookup/route.ts`
- `src/app/api/users/lookup/route.ts`

## /api/maintenance
- `src/app/api/admin/maintenance/overview/route.ts`
- `src/app/api/admin/maintenance/route.ts`
- `src/app/api/caretaker/maintenance/route.ts`

## /api/manual-binding
- `src/app/api/admin/manual-binding/activate/route.ts`

## /api/manual-entry
- `src/app/api/operator/manual-entry/route.ts`

## /api/marks
- `src/app/api/faculty/marks/correct/route.ts`
- `src/app/api/faculty/marks/route.ts`
- `src/app/api/faculty/marks/submit/route.ts`
- `src/app/api/student/marks/route.ts`

## /api/materials
- `src/app/api/faculty/materials/route.ts`

## /api/matrix
- `src/app/api/presence/matrix/route.ts`

## /api/me
- `src/app/api/achievements/me/route.ts`
- `src/app/api/activity/me/[id]/read/route.ts`
- `src/app/api/activity/me/archive/route.ts`
- `src/app/api/activity/me/route.ts`
- `src/app/api/activity/me/summary/route.ts`
- `src/app/api/calendar/me/route.ts`
- `src/app/api/campus-feed/me/route.ts`
- `src/app/api/campus-feed/me/summary/route.ts`
- `src/app/api/campus/me/route.ts`
- `src/app/api/confirmations/me/route.ts`
- `src/app/api/parents/me/children/[childId]/movements/route.ts`
- `src/app/api/parents/me/children/[childId]/passes/route.ts`
- `src/app/api/parents/me/children/route.ts`
- `src/app/api/parents/me/consent/route.ts`
- `src/app/api/parents/me/route.ts`
- `src/app/api/qr/me/identity/route.ts`
- `src/app/api/qr/me/rotating/route.ts`
- `src/app/api/records/me/route.ts`
- `src/app/api/sos/me/route.ts`
- `src/app/api/student/me/class/route.ts`
- `src/app/api/students/me/class/route.ts`
- `src/app/api/students/me/guardian/route.ts`
- `src/app/api/users/me/export/route.ts`
- `src/app/api/users/me/gate/route.ts`
- `src/app/api/visitors/me/check-in/route.ts`
- `src/app/api/visitors/me/check-out/route.ts`

## /api/meal-counts
- `src/app/api/mess/meal-counts/route.ts`

## /api/meal-opt-out
- `src/app/api/student/meal-opt-out/[id]/route.ts`
- `src/app/api/student/meal-opt-out/route.ts`

## /api/meal-tokens
- `src/app/api/mess/meal-tokens/[mealDayId]/route.ts`

## /api/mentees
- `src/app/api/faculty/mentees/act/route.ts`
- `src/app/api/faculty/mentees/route.ts`

## /api/mentor
- `src/app/api/student/mentor/route.ts`

## /api/menu
- `src/app/api/mess/menu/[id]/publish/route.ts`
- `src/app/api/mess/menu/catalog/route.ts`
- `src/app/api/mess/menu/route.ts`

## /api/menu-items
- `src/app/api/mess/menu-items/[id]/interest-poll/results/route.ts`
- `src/app/api/mess/menu-items/[id]/interest-poll/route.ts`
- `src/app/api/mess/menu-items/[id]/interest/route.ts`
- `src/app/api/mess/menu-items/[id]/route.ts`
- `src/app/api/mess/menu-items/route.ts`

## /api/menus
- `src/app/api/mess/menus/[id]/items/route.ts`
- `src/app/api/mess/menus/route.ts`

## /api/mess
- `src/app/api/admin/mess/analytics/route.ts`
- `src/app/api/admin/mess/days/route.ts`
- `src/app/api/admin/mess/items/route.ts`
- `src/app/api/admin/mess/today/route.ts`
- `src/app/api/caretaker/mess/check-on/route.ts`
- `src/app/api/caretaker/mess/presence/route.ts`
- `src/app/api/caretaker/mess/report/route.ts`
- `src/app/api/caretaker/mess/route.ts`
- `src/app/api/hostel/mess/rebate-or-bill/route.ts`
- `src/app/api/ops/mess/lock-daily-rate/route.ts`
- `src/app/api/sysadmin/mess/overview/route.ts`

## /api/mess-bill
- `src/app/api/student/mess-bill/route.ts`

## /api/mess-event-tokens
- `src/app/api/cron/mess-event-tokens/route.ts`

## /api/mess-finalize
- `src/app/api/admin/mess-finalize/route.ts`
- `src/app/api/cron/mess-finalize/route.ts`

## /api/mess-no-show-check
- `src/app/api/cron/mess-no-show-check/route.ts`

## /api/mess-reconcile
- `src/app/api/cron/mess-reconcile/route.ts`

## /api/mess-reminder
- `src/app/api/cron/mess-reminder/route.ts`

## /api/mess-review-digest
- `src/app/api/cron/mess-review-digest/route.ts`

## /api/mess-review-retention
- `src/app/api/cron/mess-review-retention/route.ts`

## /api/mess-token-cleanup
- `src/app/api/cron/mess-token-cleanup/route.ts`

## /api/messages
- `src/app/api/chat/messages/[messageId]/noted/route.ts`
- `src/app/api/chat/messages/[messageId]/reactions/route.ts`
- `src/app/api/chat/messages/[messageId]/recall/route.ts`
- `src/app/api/chat/messages/[messageId]/redact/route.ts`

## /api/metrics
- `src/app/api/complaints/metrics/daily/route.ts`
- `src/app/api/complaints/metrics/roles/route.ts`

## /api/mine
- `src/app/api/visitors/mine/route.ts`

## /api/minicountpills
- `src/app/api/principal/minicountpills/route.ts`

## /api/minidotcluster
- `src/app/api/principal/minidotcluster/route.ts`

## /api/minidriftpill
- `src/app/api/principal/minidriftpill/route.ts`

## /api/minigauge
- `src/app/api/principal/minigauge/route.ts`

## /api/miniheatstrip
- `src/app/api/principal/miniheatstrip/route.ts`

## /api/miniseveritychips
- `src/app/api/principal/miniseveritychips/route.ts`

## /api/minisparkline
- `src/app/api/principal/minisparkline/route.ts`

## /api/ministackedbar
- `src/app/api/principal/ministackedbar/route.ts`

## /api/mode
- `src/app/api/operator/mode/route.ts`

## /api/modules
- `src/app/api/sysadmin/modules/route.ts`

## /api/monitoring
- `src/app/api/admin/monitoring/health/overview/route.ts`
- `src/app/api/admin/monitoring/route.ts`

## /api/monthly-review
- `src/app/api/complaints/monthly-review/route.ts`

## /api/my-class
- `src/app/api/faculty/my-class/[id]/route.ts`

## /api/my-classes
- `src/app/api/faculty/my-classes/route.ts`

## /api/my-counts
- `src/app/api/permissions/my-counts/route.ts`

## /api/my-day
- `src/app/api/staff/my-day/route.ts`

## /api/my-inbox
- `src/app/api/circulars/my-inbox/route.ts`

## /api/my-qr
- `src/app/api/mess/my-qr/route.ts`

## /api/my-schedule
- `src/app/api/operator/my-schedule/route.ts`

## /api/my-shift
- `src/app/api/workers/my-shift/route.ts`

## /api/my-token
- `src/app/api/mess/my-token/route.ts`

## /api/my-work
- `src/app/api/workers/my-work/route.ts`

## /api/my-work-orders
- `src/app/api/workers/my-work-orders/route.ts`

## /api/navigation
- `src/app/api/admin/navigation/route.ts`
- `src/app/api/config/navigation/route.ts`

## /api/network
- `src/app/api/sysadmin/network/route.ts`

## /api/next
- `src/app/api/onboarding/next/route.ts`

## /api/next-exam
- `src/app/api/student/next-exam/route.ts`

## /api/notices
- `src/app/api/complaints/notices/route.ts`

## /api/notification-settings
- `src/app/api/admin/notification-settings/route.ts`

## /api/notifications
- `src/app/api/admin/notifications/route.ts`

## /api/notify
- `src/app/api/security/notify/route.ts`

## /api/now
- `src/app/api/parent/now/route.ts`

## /api/occupancy
- `src/app/api/admin/occupancy/route.ts`
- `src/app/api/analytics/occupancy/retrain/route.ts`
- `src/app/api/analytics/occupancy/route.ts`

## /api/occupancy-heatmap
- `src/app/api/hostel/occupancy-heatmap/route.ts`

## /api/ocr-classify
- `src/app/api/circulars/ocr-classify/route.ts`

## /api/operational-requests
- `src/app/api/mess/operational-requests/route.ts`

## /api/operations
- `src/app/api/principal/operations/route.ts`
- `src/app/api/sysadmin/operations/agent-status/route.ts`
- `src/app/api/sysadmin/operations/route.ts`

## /api/ops
- `src/app/api/admin/ops/route.ts`

## /api/os
- `src/app/api/hod/os/approvals/1click/route.ts`
- `src/app/api/hod/os/bridge/escalate-oie/route.ts`
- `src/app/api/hod/os/bridge/reply/route.ts`
- `src/app/api/hod/os/circular/recall/route.ts`
- `src/app/api/hod/os/courses/action/route.ts`
- `src/app/api/hod/os/forms/submit/route.ts`
- `src/app/api/hod/os/state/route.ts`

## /api/outbox
- `src/app/api/sysadmin/outbox/replay/route.ts`

## /api/overview
- `src/app/api/admin/overview/route.ts`

## /api/parent-visits
- `src/app/api/student/parent-visits/route.ts`

## /api/parents
- `src/app/api/admin/parents/route.ts`

## /api/pass-notifications
- `src/app/api/my/pass-notifications/route.ts`

## /api/pass-types
- `src/app/api/config/pass-types/route.ts`

## /api/passes
- `src/app/api/admin/passes/route.ts`
- `src/app/api/hostel/passes/action/route.ts`
- `src/app/api/operator/passes/batch-verify/route.ts`

## /api/passkeys
- `src/app/api/auth/passkeys/authenticate/options/route.ts`
- `src/app/api/auth/passkeys/authenticate/verify/route.ts`
- `src/app/api/auth/passkeys/register/options/route.ts`
- `src/app/api/auth/passkeys/register/verify/route.ts`

## /api/pay-dues
- `src/app/api/family/pay-dues/route.ts`

## /api/pending
- `src/app/api/academic-status/pending/route.ts`

## /api/people
- `src/app/api/admin/people/[id]/route.ts`
- `src/app/api/admin/people/overview/route.ts`

## /api/permission-policies
- `src/app/api/admin/permission-policies/route.ts`

## /api/person
- `src/app/api/presence/person/[id]/timeline/route.ts`

## /api/personal-history
- `src/app/api/workers/personal-history/route.ts`

## /api/photo-capture
- `src/app/api/audit/photo-capture/route.ts`

## /api/ping
- `src/app/api/security/ping/route.ts`

## /api/platform
- `src/app/api/admin/platform/feature-flags/[key]/route.ts`
- `src/app/api/admin/platform/feature-flags/overview/route.ts`
- `src/app/api/admin/platform/feature-flags/route.ts`
- `src/app/api/admin/platform/integrations/overview/route.ts`
- `src/app/api/admin/platform/notifications/overview/route.ts`
- `src/app/api/admin/platform/reasons/overview/route.ts`
- `src/app/api/admin/platform/system/overview/route.ts`
- `src/app/api/admin/platform/webhooks/overview/route.ts`

## /api/policy
- `src/app/api/principal/policy/lint-and-dryrun/route.ts`
- `src/app/api/principal/policy/publish-or-rollback/route.ts`

## /api/policy-console
- `src/app/api/sysadmin/policy-console/dry-run-verify/route.ts`
- `src/app/api/sysadmin/policy-console/route.ts`

## /api/portfolio
- `src/app/api/campus-extra/portfolio/route.ts`

## /api/posts
- `src/app/api/security/posts/route.ts`

## /api/predictions
- `src/app/api/analytics/predictions/history/route.ts`
- `src/app/api/analytics/predictions/retrain/route.ts`
- `src/app/api/analytics/predictions/route.ts`

## /api/preference
- `src/app/api/mess/preference/route.ts`

## /api/preferences
- `src/app/api/notifications/preferences/route.ts`

## /api/presence
- `src/app/api/admin/presence/route.ts`
- `src/app/api/me/presence/route.ts`

## /api/presence-matrix
- `src/app/api/occupancy/presence-matrix/route.ts`

## /api/preview
- `src/app/api/permissions/preview/route.ts`

## /api/profile
- `src/app/api/admin/profile/appearance/route.ts`
- `src/app/api/admin/profile/personal/route.ts`
- `src/app/api/admin/profile/route.ts`
- `src/app/api/admin/profile/security/route.ts`
- `src/app/api/faculty/profile/route.ts`
- `src/app/api/mobile/profile/route.ts`

## /api/promote
- `src/app/api/academic/promote/route.ts`

## /api/promotions
- `src/app/api/admin/promotions/overview/route.ts`
- `src/app/api/admin/promotions/route.ts`

## /api/protocols
- `src/app/api/security/protocols/route.ts`

## /api/public
- `src/app/api/health/public/route.ts`

## /api/publish
- `src/app/api/regulations/publish/dry-run/route.ts`
- `src/app/api/regulations/publish/route.ts`

## /api/pulse
- `src/app/api/hod/pulse/route.ts`

## /api/qr-token
- `src/app/api/students/qr-token/route.ts`

## /api/queue
- `src/app/api/attention/queue/route.ts`
- `src/app/api/oie/queue/route.ts`

## /api/quorum
- `src/app/api/principal/quorum/sign/route.ts`
- `src/app/api/sysadmin/quorum/cosign/route.ts`

## /api/rcrv
- `src/app/api/oie/rcrv/process/route.ts`

## /api/read-all
- `src/app/api/notifications/read-all/route.ts`

## /api/recap
- `src/app/api/campus/recap/route.ts`

## /api/recent-scans
- `src/app/api/operator/recent-scans/summary/route.ts`

## /api/reconcile
- `src/app/api/mess/reconcile/route.ts`

## /api/recovery
- `src/app/api/sysadmin/recovery/route.ts`

## /api/redis
- `src/app/api/sysadmin/redis/route.ts`

## /api/redis-worker
- `src/app/api/sysadmin/redis-worker/route.ts`

## /api/reference
- `src/app/api/admin/reference/departments/overview/route.ts`
- `src/app/api/admin/reference/hostel-tickets/overview/route.ts`

## /api/refresh
- `src/app/api/auth/refresh/route.ts`

## /api/register
- `src/app/api/mess/register/route.ts`
- `src/app/api/staff/register/route.ts`
- `src/app/api/students/register/route.ts`

## /api/register-open
- `src/app/api/cron/register-open/route.ts`

## /api/register-thumbprint
- `src/app/api/operator/register-thumbprint/route.ts`

## /api/registration
- `src/app/api/student/registration/route.ts`
- `src/app/api/student/registration/upload/route.ts`

## /api/registrations
- `src/app/api/admin/registrations/verify/route.ts`
- `src/app/api/faculty/registrations/advise/route.ts`
- `src/app/api/hod/registrations/approve/route.ts`

## /api/regulation
- `src/app/api/sysadmin/regulation/clone/route.ts`

## /api/regulations
- `src/app/api/admin/regulations/clone/route.ts`
- `src/app/api/oie/regulations/draft-and-lint/route.ts`
- `src/app/api/sysadmin/regulations/clone/route.ts`

## /api/relationships
- `src/app/api/hierarchy/relationships/[id]/route.ts`
- `src/app/api/hierarchy/relationships/route.ts`

## /api/report
- `src/app/api/anti-ragging/report/route.ts`

## /api/reports
- `src/app/api/admin/reports/route.ts`
- `src/app/api/analytics/reports/[id]/route.ts`
- `src/app/api/analytics/reports/[id]/run/route.ts`
- `src/app/api/analytics/reports/route.ts`
- `src/app/api/cron/reports/route.ts`

## /api/requests-status
- `src/app/api/staff/requests-status/route.ts`

## /api/reset-password
- `src/app/api/auth/reset-password/route.ts`

## /api/results
- `src/app/api/exam/results/process/route.ts`
- `src/app/api/exam/results/publish/route.ts`
- `src/app/api/oie/results/publish-or-hold/route.ts`

## /api/retention
- `src/app/api/admin/retention/run/route.ts`
- `src/app/api/hod/retention/route.ts`
- `src/app/api/principal/retention/route.ts`
- `src/app/api/supervisor/retention/route.ts`
- `src/app/api/vp/retention/route.ts`

## /api/retention-policies
- `src/app/api/admin/retention-policies/route.ts`

## /api/returns-timeline
- `src/app/api/hostel/returns-timeline/route.ts`

## /api/reviews
- `src/app/api/class-sessions/reviews/[reviewId]/reply/route.ts`
- `src/app/api/class-sessions/reviews/[reviewId]/route.ts`
- `src/app/api/class-sessions/reviews/summary/route.ts`
- `src/app/api/mess/reviews/[id]/reply/route.ts`
- `src/app/api/mess/reviews/[id]/route.ts`
- `src/app/api/mess/reviews/aggregate/route.ts`
- `src/app/api/mess/reviews/export/route.ts`
- `src/app/api/mess/reviews/route.ts`
- `src/app/api/mess/reviews/summary/route.ts`
- `src/app/api/mess/reviews/today/route.ts`
- `src/app/api/mess/reviews/trends/route.ts`

## /api/revoke
- `src/app/api/mess/revoke/route.ts`

## /api/rls
- `src/app/api/sysadmin/rls/drift/route.ts`

## /api/role-activity
- `src/app/api/principal/role-activity/route.ts`

## /api/role-context
- `src/app/api/principal/role-context/route.ts`

## /api/role-requests
- `src/app/api/admin/role-requests/[id]/route.ts`
- `src/app/api/admin/role-requests/route.ts`

## /api/roles
- `src/app/api/admin/roles/delegate/route.ts`
- `src/app/api/admin/roles/route.ts`
- `src/app/api/config/roles/route.ts`

## /api/rollover
- `src/app/api/principal/rollover/execute/route.ts`

## /api/room-allotments
- `src/app/api/hostel/room-allotments/route.ts`

## /api/rooms
- `src/app/api/hostel-manager/rooms/allot/route.ts`

## /api/roster
- `src/app/api/admin/roster/override/route.ts`
- `src/app/api/admin/roster/rebalance/route.ts`
- `src/app/api/staff/roster/route.ts`

## /api/rosters
- `src/app/api/admin/rosters/assign/route.ts`
- `src/app/api/admin/rosters/route.ts`

## /api/route.ts
- `src/app/api/academic-automation/route.ts`
- `src/app/api/academic-status/route.ts`
- `src/app/api/access-requests/route.ts`
- `src/app/api/actions/route.ts`
- `src/app/api/alerts/route.ts`
- `src/app/api/anomalies/route.ts`
- `src/app/api/assignments/route.ts`
- `src/app/api/attendance_records/route.ts`
- `src/app/api/campus-boundary/route.ts`
- `src/app/api/cases/route.ts`
- `src/app/api/circulars/route.ts`
- `src/app/api/class-coordinators/route.ts`
- `src/app/api/class-level-issues/route.ts`
- `src/app/api/class-messages/route.ts`
- `src/app/api/class-requests/route.ts`
- `src/app/api/classes/route.ts`
- `src/app/api/complaints/route.ts`
- `src/app/api/departments/route.ts`
- `src/app/api/directory/route.ts`
- `src/app/api/disputes/route.ts`
- `src/app/api/docs/route.ts`
- `src/app/api/duty-schedule/route.ts`
- `src/app/api/faculty-assignments/route.ts`
- `src/app/api/faculty/route.ts`
- `src/app/api/features/route.ts`
- `src/app/api/feedback/route.ts`
- `src/app/api/gates/route.ts`
- `src/app/api/harness/route.ts`
- `src/app/api/health/route.ts`
- `src/app/api/hierarchy/route.ts`
- `src/app/api/hostel-roster/route.ts`
- `src/app/api/hostel-structure/route.ts`
- `src/app/api/integrations/route.ts`
- `src/app/api/metrics/route.ts`
- `src/app/api/notifications/route.ts`
- `src/app/api/org-map/route.ts`
- `src/app/api/parents/route.ts`
- `src/app/api/passes/route.ts`
- `src/app/api/permissions/route.ts`
- `src/app/api/persons/route.ts`
- `src/app/api/positions/route.ts`
- `src/app/api/preferences/route.ts`
- `src/app/api/profile/route.ts`
- `src/app/api/roles-graph/route.ts`
- `src/app/api/rules/route.ts`
- `src/app/api/sos/route.ts`
- `src/app/api/spatial-roster/route.ts`
- `src/app/api/status/route.ts`
- `src/app/api/students/route.ts`
- `src/app/api/teaching-bindings/route.ts`
- `src/app/api/users/route.ts`
- `src/app/api/visitors/route.ts`
- `src/app/api/ws/route.ts`

## /api/runtime
- `src/app/api/sysadmin/runtime/update/route.ts`

## /api/safety
- `src/app/api/admin/safety/overview/route.ts`

## /api/saved-views
- `src/app/api/campus-extra/saved-views/route.ts`

## /api/sbicollect
- `src/app/api/webhooks/sbicollect/route.ts`

## /api/scan
- `src/app/api/gate/scan/[id]/route.ts`
- `src/app/api/gate/scan/mess/route.ts`
- `src/app/api/gate/scan/route.ts`

## /api/scans
- `src/app/api/operator/scans/[id]/category/route.ts`
- `src/app/api/operator/scans/[id]/edits/route.ts`

## /api/schedule
- `src/app/api/gates/schedule/[id]/route.ts`
- `src/app/api/gates/schedule/current/route.ts`
- `src/app/api/gates/schedule/route.ts`
- `src/app/api/hod/schedule/route.ts`

## /api/scheduled-jobs
- `src/app/api/admin/scheduled-jobs/route.ts`

## /api/scheduling
- `src/app/api/admin/scheduling/apply/route.ts`
- `src/app/api/admin/scheduling/route.ts`
- `src/app/api/admin/scheduling/suggestions/route.ts`

## /api/scholarships
- `src/app/api/student/scholarships/route.ts`

## /api/scope
- `src/app/api/me/scope/route.ts`

## /api/search
- `src/app/api/complaints/search/route.ts`

## /api/security
- `src/app/api/admin/security/ip-allowlist/route.ts`
- `src/app/api/admin/security/lockout/route.ts`
- `src/app/api/admin/security/password-policy/route.ts`
- `src/app/api/admin/security/stats/route.ts`

## /api/security-posture
- `src/app/api/sysadmin/security-posture/route.ts`

## /api/security-presence
- `src/app/api/operator/security-presence/route.ts`
- `src/app/api/student/security-presence/route.ts`
- `src/app/api/supervisor/security-presence/history/route.ts`

## /api/serve
- `src/app/api/mess/serve/route.ts`

## /api/services
- `src/app/api/sysadmin/services/route.ts`

## /api/session
- `src/app/api/auth/session/route.ts`
- `src/app/api/bot/session/current/route.ts`

## /api/session-distribution
- `src/app/api/student/session-distribution/route.ts`

## /api/session-overview
- `src/app/api/student/session-overview/route.ts`

## /api/sessions
- `src/app/api/admin/sessions/[id]/route.ts`
- `src/app/api/admin/sessions/geo/route.ts`
- `src/app/api/admin/sessions/locations/route.ts`
- `src/app/api/admin/sessions/revoke-all/route.ts`
- `src/app/api/admin/sessions/route.ts`
- `src/app/api/me/sessions/[id]/revoke/route.ts`
- `src/app/api/me/sessions/revoke-others/route.ts`
- `src/app/api/me/sessions/route.ts`

## /api/settings
- `src/app/api/admin/settings/route.ts`

## /api/share
- `src/app/api/achievements/share/[token]/route.ts`
- `src/app/api/circulars/share/[token]/route.ts`

## /api/shift
- `src/app/api/supervisor/shift/history/route.ts`
- `src/app/api/supervisor/shift/live/route.ts`
- `src/app/api/supervisor/shift/route.ts`

## /api/shifts
- `src/app/api/admin/shifts/route.ts`
- `src/app/api/security/shifts/[id]/assignments/[aid]/route.ts`
- `src/app/api/security/shifts/[id]/assignments/route.ts`
- `src/app/api/security/shifts/[id]/close/route.ts`
- `src/app/api/security/shifts/extra/route.ts`
- `src/app/api/security/shifts/handover/[id]/accept/route.ts`
- `src/app/api/security/shifts/handover/route.ts`
- `src/app/api/security/shifts/pending-slots/route.ts`
- `src/app/api/security/shifts/publish/route.ts`
- `src/app/api/security/shifts/route.ts`
- `src/app/api/security/shifts/templates/route.ts`
- `src/app/api/workers/shifts/route.ts`

## /api/silence-ticker
- `src/app/api/cron/silence-ticker/route.ts`

## /api/sla-breach
- `src/app/api/cron/sla-breach/route.ts`

## /api/sla-heatmap
- `src/app/api/principal/sla-heatmap/route.ts`

## /api/sms
- `src/app/api/admin/sms/compose/route.ts`
- `src/app/api/admin/sms/queue/[id]/retry/route.ts`
- `src/app/api/admin/sms/queue/[id]/route.ts`
- `src/app/api/admin/sms/queue/route.ts`
- `src/app/api/admin/sms/stats/route.ts`
- `src/app/api/admin/sms/templates/[code]/route.ts`
- `src/app/api/admin/sms/templates/route.ts`
- `src/app/api/webhooks/sms/route.ts`

## /api/sos
- `src/app/api/emergency/sos/route.ts`

## /api/special-events
- `src/app/api/mess/special-events/[id]/interests/counts/route.ts`
- `src/app/api/mess/special-events/[id]/interests/route.ts`
- `src/app/api/mess/special-events/[id]/route.ts`
- `src/app/api/mess/special-events/[id]/token/audit/route.ts`
- `src/app/api/mess/special-events/[id]/token/revoke/route.ts`
- `src/app/api/mess/special-events/[id]/token/route.ts`
- `src/app/api/mess/special-events/[id]/token/verify/route.ts`
- `src/app/api/mess/special-events/route.ts`

## /api/special-items
- `src/app/api/mess/special-items/[id]/close/route.ts`
- `src/app/api/mess/special-items/route.ts`

## /api/staff
- `src/app/api/admin/staff/harness/route.ts`
- `src/app/api/admin/staff/route.ts`
- `src/app/api/admin/staff/state/route.ts`
- `src/app/api/admin/staff/verify/route.ts`

## /api/staff-tracking
- `src/app/api/admin/staff-tracking/monthly/route.ts`

## /api/start
- `src/app/api/muster/start/route.ts`

## /api/state
- `src/app/api/faculty/state/gatekeeper/route.ts`
- `src/app/api/faculty/state/route.ts`
- `src/app/api/family/state/route.ts`
- `src/app/api/hostel/state/route.ts`
- `src/app/api/oie/state/route.ts`
- `src/app/api/ops/state/route.ts`
- `src/app/api/principal/state/route.ts`
- `src/app/api/student/state/route.ts`
- `src/app/api/sysadmin/state/route.ts`

## /api/stats
- `src/app/api/operator/stats/exit-reasons/route.ts`
- `src/app/api/operator/stats/route.ts`
- `src/app/api/operator/stats/weekly/route.ts`
- `src/app/api/security/stats/route.ts`
- `src/app/api/staff/stats/route.ts`
- `src/app/api/students/stats/route.ts`

## /api/status
- `src/app/api/onboarding/status/route.ts`

## /api/step-up
- `src/app/api/auth/step-up/route.ts`

## /api/steward
- `src/app/api/admin/steward/circulars/issue-or-recall/route.ts`
- `src/app/api/admin/steward/delegates/activate/route.ts`
- `src/app/api/admin/steward/drafts/lint-and-submit/route.ts`
- `src/app/api/admin/steward/harness/route.ts`
- `src/app/api/admin/steward/state/route.ts`

## /api/storage-devices
- `src/app/api/sysadmin/storage-devices/route.ts`

## /api/storage-status
- `src/app/api/attachments/storage-status/route.ts`

## /api/stream
- `src/app/api/gate/stream/route.ts`
- `src/app/api/notifications/stream/route.ts`
- `src/app/api/occupancy/stream/route.ts`

## /api/student
- `src/app/api/hub/student/route.ts`

## /api/student-overview
- `src/app/api/principal/student-overview/matrix/route.ts`
- `src/app/api/principal/student-overview/route.ts`

## /api/student-representatives
- `src/app/api/admin/student-representatives/[id]/route.ts`
- `src/app/api/admin/student-representatives/route.ts`

## /api/student-rules
- `src/app/api/config/student-rules/route.ts`

## /api/students
- `src/app/api/academic/students/[id]/history/route.ts`
- `src/app/api/admin/students/import/route.ts`
- `src/app/api/admin/students/route.ts`
- `src/app/api/caretaker/students/route.ts`
- `src/app/api/hod/students/attendance/route.ts`

## /api/study-materials
- `src/app/api/faculty/study-materials/route.ts`

## /api/subject-detail
- `src/app/api/student/subject-detail/route.ts`

## /api/subjects
- `src/app/api/admin/subjects/route.ts`
- `src/app/api/config/subjects/route.ts`

## /api/submit
- `src/app/api/forms/submit/route.ts`
- `src/app/api/registrations/submit/route.ts`

## /api/summary
- `src/app/api/caretaker/summary/route.ts`
- `src/app/api/hostel-manager/summary/route.ts`

## /api/superintendent
- `src/app/api/exam/superintendent/route.ts`

## /api/supervisor
- `src/app/api/ops/supervisor/dispatch/route.ts`
- `src/app/api/ops/supervisor/verify/route.ts`

## /api/support
- `src/app/api/admin/support/metrics/route.ts`
- `src/app/api/admin/support/route.ts`
- `src/app/api/admin/support/tickets/[id]/comments/route.ts`
- `src/app/api/admin/support/tickets/[id]/route.ts`
- `src/app/api/admin/support/tickets/route.ts`

## /api/sustainability
- `src/app/api/admin/sustainability/history/route.ts`
- `src/app/api/admin/sustainability/route.ts`
- `src/app/api/analytics/sustainability/retrain/route.ts`
- `src/app/api/analytics/sustainability/route.ts`

## /api/tables
- `src/app/api/admin/tables/route.ts`

## /api/tags
- `src/app/api/complaints/tags/route.ts`

## /api/task-drafts
- `src/app/api/campus-extra/task-drafts/route.ts`

## /api/taxonomy-tree
- `src/app/api/presence/taxonomy-tree/route.ts`

## /api/team
- `src/app/api/supervisor/team/posts/route.ts`
- `src/app/api/supervisor/team/shifts/route.ts`
- `src/app/api/supervisor/team/workers/route.ts`

## /api/team-roster
- `src/app/api/supervisor/team-roster/route.ts`

## /api/telegram-sync
- `src/app/api/bot/telegram-sync/route.ts`

## /api/telegram-verify
- `src/app/api/bot/telegram-verify/route.ts`

## /api/templates
- `src/app/api/achievements/templates/route.ts`

## /api/test
- `src/app/api/admin/test/route.ts`
- `src/app/api/integrations/test/route.ts`

## /api/theme
- `src/app/api/preferences/theme/route.ts`

## /api/tickets
- `src/app/api/hostel/tickets/sla/route.ts`
- `src/app/api/support/tickets/[id]/comments/route.ts`
- `src/app/api/support/tickets/[id]/route.ts`
- `src/app/api/support/tickets/route.ts`

## /api/timeline
- `src/app/api/attention/timeline/route.ts`

## /api/timetable
- `src/app/api/student/timetable/route.ts`

## /api/today
- `src/app/api/calendar/today/route.ts`

## /api/token
- `src/app/api/mess/token/[code]/regenerate/route.ts`
- `src/app/api/mess/token/[code]/revoke/route.ts`
- `src/app/api/mess/token/[code]/route.ts`
- `src/app/api/mess/token/[code]/send-sms/route.ts`
- `src/app/api/mess/token/bulk-revoke/route.ts`
- `src/app/api/mess/token/verify/route.ts`

## /api/tokens
- `src/app/api/mess/tokens/[block]/route.ts`
- `src/app/api/mess/tokens/anomaly/route.ts`
- `src/app/api/mess/tokens/id/route.ts`
- `src/app/api/mess/tokens/redeem/route.ts`

## /api/topology
- `src/app/api/sysadmin/topology/execute/route.ts`
- `src/app/api/sysadmin/topology/manage/route.ts`
- `src/app/api/sysadmin/topology/route.ts`

## /api/traffic
- `src/app/api/analytics/traffic/retrain/route.ts`
- `src/app/api/analytics/traffic/route.ts`

## /api/transactions
- `src/app/api/operator/transactions/route.ts`

## /api/types
- `src/app/api/workers/types/route.ts`

## /api/ueba
- `src/app/api/admin/ueba/route.ts`

## /api/uncategorized
- `src/app/api/presence/uncategorized/[personId]/categorize/route.ts`
- `src/app/api/presence/uncategorized/route.ts`

## /api/usb-discovery
- `src/app/api/sysadmin/usb-discovery/route.ts`

## /api/users
- `src/app/api/admin/users/[id]/enrollment-code/route.ts`
- `src/app/api/admin/users/[id]/mobile-enrollment/route.ts`
- `src/app/api/admin/users/[id]/reset-password/route.ts`
- `src/app/api/admin/users/[id]/roles/route.ts`
- `src/app/api/admin/users/[id]/route.ts`
- `src/app/api/admin/users/bulk/commit/route.ts`
- `src/app/api/admin/users/bulk/validate/route.ts`
- `src/app/api/admin/users/enrollment-codes/[id]/route.ts`
- `src/app/api/admin/users/enrollment-codes/route.ts`
- `src/app/api/admin/users/route.ts`

## /api/verify
- `src/app/api/guardian/verify/route.ts`
- `src/app/api/qr/verify/route.ts`

## /api/verify-face
- `src/app/api/gate/verify-face/route.ts`

## /api/verify-leave-chain
- `src/app/api/gate/verify-leave-chain/route.ts`

## /api/verify-pass
- `src/app/api/gate/verify-pass/route.ts`

## /api/verify-thumbprint
- `src/app/api/gate/verify-thumbprint/route.ts`

## /api/violations
- `src/app/api/mess/violations/route.ts`

## /api/vision
- `src/app/api/agent/vision/route.ts`

## /api/visitor
- `src/app/api/family/visitor/request/route.ts`

## /api/visitors
- `src/app/api/admin/visitors/route.ts`
- `src/app/api/analytics/visitors/route.ts`
- `src/app/api/supervisor/visitors/overstay/route.ts`
- `src/app/api/supervisor/visitors/pre-register/route.ts`
- `src/app/api/supervisor/visitors/watchlist/route.ts`

## /api/watchlist
- `src/app/api/complaints/watchlist/route.ts`

## /api/webhook
- `src/app/api/telegram/webhook/route.ts`

## /api/webhooks
- `src/app/api/admin/webhooks/route.ts`
- `src/app/api/analytics/webhooks/retrain/route.ts`
- `src/app/api/analytics/webhooks/route.ts`

## /api/week-digest
- `src/app/api/principal/week-digest/route.ts`

## /api/weekly-digest
- `src/app/api/parent/weekly-digest/route.ts`

## /api/worker
- `src/app/api/ops/worker/task-action/route.ts`

## /api/worker-jobs
- `src/app/api/sysadmin/worker-jobs/route.ts`

## /api/worker-shifts
- `src/app/api/admin/worker-shifts/monthly/route.ts`

## /api/workers
- `src/app/api/admin/workers/route.ts`

## /api/workflow-configuration
- `src/app/api/admin/workflow-configuration/route.ts`

## /api/workforce
- `src/app/api/admin/workforce/attendance/route.ts`
- `src/app/api/hod/workforce/route.ts`

## /api/workspace
- `src/app/api/me/workspace/route.ts`

## /api/workspace-presets
- `src/app/api/sysadmin/workspace-presets/route.ts`

