# CEJOS Endpoint Inventory

Generated: 2026-12-27T15:23:29.426Z
Total endpoints: 1410

| # | Path | Methods | File |
|---|------|---------|------|
| 1 | `/academic/backups` | GET | `src/app/api/academic/backups/route.ts` |
| 2 | `/academic/branches/[code]/dry-run` | POST | `src/app/api/academic/branches/[code]/dry-run/route.ts` |
| 3 | `/academic/branches/[code]` | PATCH, DELETE | `src/app/api/academic/branches/[code]/route.ts` |
| 4 | `/academic/branches` | GET, POST | `src/app/api/academic/branches/route.ts` |
| 5 | `/academic/catalogs` | GET, POST, PATCH | `src/app/api/academic/catalogs/route.ts` |
| 6 | `/academic/courses/[code]/dry-run` | POST | `src/app/api/academic/courses/[code]/dry-run/route.ts` |
| 7 | `/academic/courses/[code]` | DELETE | `src/app/api/academic/courses/[code]/route.ts` |
| 8 | `/academic/courses` | GET, POST | `src/app/api/academic/courses/route.ts` |
| 9 | `/academic/deadlines` | GET, POST, PATCH | `src/app/api/academic/deadlines/route.ts` |
| 10 | `/academic/entry-modes/[code]/dry-run` | POST | `src/app/api/academic/entry-modes/[code]/dry-run/route.ts` |
| 11 | `/academic/entry-modes/[code]` | DELETE | `src/app/api/academic/entry-modes/[code]/route.ts` |
| 12 | `/academic/entry-modes` | GET, POST | `src/app/api/academic/entry-modes/route.ts` |
| 13 | `/academic/programs/[code]/dry-run` | POST | `src/app/api/academic/programs/[code]/dry-run/route.ts` |
| 14 | `/academic/programs/[code]` | PATCH, DELETE | `src/app/api/academic/programs/[code]/route.ts` |
| 15 | `/academic/programs` | GET, POST | `src/app/api/academic/programs/route.ts` |
| 16 | `/academic/promote` | POST | `src/app/api/academic/promote/route.ts` |
| 17 | `/academic/regulations/[code]/dry-run` | POST | `src/app/api/academic/regulations/[code]/dry-run/route.ts` |
| 18 | `/academic/regulations/[code]` | DELETE | `src/app/api/academic/regulations/[code]/route.ts` |
| 19 | `/academic/regulations` | GET, POST | `src/app/api/academic/regulations/route.ts` |
| 20 | `/academic/students/[id]/history` | GET, POST | `src/app/api/academic/students/[id]/history/route.ts` |
| 21 | `/academic/years/[code]/dry-run` | POST | `src/app/api/academic/years/[code]/dry-run/route.ts` |
| 22 | `/academic/years/[code]` | PATCH, DELETE | `src/app/api/academic/years/[code]/route.ts` |
| 23 | `/academic/years` | GET, POST | `src/app/api/academic/years/route.ts` |
| 24 | `/academic-automation` | GET, POST | `src/app/api/academic-automation/route.ts` |
| 25 | `/academic-status/pending` | GET, POST | `src/app/api/academic-status/pending/route.ts` |
| 26 | `/academic-status` | GET, POST | `src/app/api/academic-status/route.ts` |
| 27 | `/access-requests/[id]/decide` | POST | `src/app/api/access-requests/[id]/decide/route.ts` |
| 28 | `/access-requests` | GET, POST | `src/app/api/access-requests/route.ts` |
| 29 | `/achievements/[id]/share` | POST | `src/app/api/achievements/[id]/share/route.ts` |
| 30 | `/achievements/award` | POST | `src/app/api/achievements/award/route.ts` |
| 31 | `/achievements/me` | GET | `src/app/api/achievements/me/route.ts` |
| 32 | `/achievements/share/[token]` | GET | `src/app/api/achievements/share/[token]/route.ts` |
| 33 | `/achievements/templates` | GET | `src/app/api/achievements/templates/route.ts` |
| 34 | `/actions` | POST | `src/app/api/actions/route.ts` |
| 35 | `/activity/authority-add` | POST | `src/app/api/activity/authority-add/route.ts` |
| 36 | `/activity/me/[id]/read` | POST | `src/app/api/activity/me/[id]/read/route.ts` |
| 37 | `/activity/me/archive` | POST | `src/app/api/activity/me/archive/route.ts` |
| 38 | `/activity/me` | GET | `src/app/api/activity/me/route.ts` |
| 39 | `/activity/me/summary` | GET | `src/app/api/activity/me/summary/route.ts` |
| 40 | `/admin/academic` | GET | `src/app/api/admin/academic/route.ts` |
| 41 | `/admin/academic-automation` | GET, POST | `src/app/api/admin/academic-automation/route.ts` |
| 42 | `/admin/academic-config/bulk/commit` | POST | `src/app/api/admin/academic-config/bulk/commit/route.ts` |
| 43 | `/admin/academic-config/bulk/validate` | POST | `src/app/api/admin/academic-config/bulk/validate/route.ts` |
| 44 | `/admin/academic-config/template` | GET | `src/app/api/admin/academic-config/template/route.ts` |
| 45 | `/admin/access/overview` | GET | `src/app/api/admin/access/overview/route.ts` |
| 46 | `/admin/achievements/verify` | POST | `src/app/api/admin/achievements/verify/route.ts` |
| 47 | `/admin/actions` | POST | `src/app/api/admin/actions/route.ts` |
| 48 | `/admin/alerts/[id]/actions` | POST | `src/app/api/admin/alerts/[id]/actions/route.ts` |
| 49 | `/admin/alerts/[id]` | GET | `src/app/api/admin/alerts/[id]/route.ts` |
| 50 | `/admin/alerts/overview` | GET | `src/app/api/admin/alerts/overview/route.ts` |
| 51 | `/admin/alerts` | GET, POST | `src/app/api/admin/alerts/route.ts` |
| 52 | `/admin/alerts/rules` | GET, POST, PATCH | `src/app/api/admin/alerts/rules/route.ts` |
| 53 | `/admin/alerts/runbooks/overview` | GET | `src/app/api/admin/alerts/runbooks/overview/route.ts` |
| 54 | `/admin/alerts/safety/overview` | GET | `src/app/api/admin/alerts/safety/overview/route.ts` |
| 55 | `/admin/alerts/stream` | GET | `src/app/api/admin/alerts/stream/route.ts` |
| 56 | `/admin/allocation-windows/[id]/toggle` | PATCH | `src/app/api/admin/allocation-windows/[id]/toggle/route.ts` |
| 57 | `/admin/allocation-windows` | GET | `src/app/api/admin/allocation-windows/route.ts` |
| 58 | `/admin/alumni/overview` | GET | `src/app/api/admin/alumni/overview/route.ts` |
| 59 | `/admin/alumni` | GET, POST | `src/app/api/admin/alumni/route.ts` |
| 60 | `/admin/analytics/alyze` | GET | `src/app/api/admin/analytics/alyze/route.ts` |
| 61 | `/admin/analytics/live` | GET | `src/app/api/admin/analytics/live/route.ts` |
| 62 | `/admin/analytics/report` | GET, POST | `src/app/api/admin/analytics/report/route.ts` |
| 63 | `/admin/analytics` | GET, POST | `src/app/api/admin/analytics/route.ts` |
| 64 | `/admin/analytics/users/engagement` | GET | `src/app/api/admin/analytics/users/engagement/route.ts` |
| 65 | `/admin/analytics/users/inactive` | GET | `src/app/api/admin/analytics/users/inactive/route.ts` |
| 66 | `/admin/analytics/users/trends` | GET | `src/app/api/admin/analytics/users/trends/route.ts` |
| 67 | `/admin/announcements/[id]` | GET, PATCH, DELETE | `src/app/api/admin/announcements/[id]/route.ts` |
| 68 | `/admin/announcements` | GET, POST | `src/app/api/admin/announcements/route.ts` |
| 69 | `/admin/anti-ragging-alert-config` | GET, PATCH | `src/app/api/admin/anti-ragging-alert-config/route.ts` |
| 70 | `/admin/anti-ragging-config` | GET, POST | `src/app/api/admin/anti-ragging-config/route.ts` |
| 71 | `/admin/approval-password-status/[userId]` | GET | `src/app/api/admin/approval-password-status/[userId]/route.ts` |
| 72 | `/admin/assignment-tree` | GET, POST | `src/app/api/admin/assignment-tree/route.ts` |
| 73 | `/admin/attendance/activity` | GET | `src/app/api/admin/attendance/activity/route.ts` |
| 74 | `/admin/attendance/bulk-import` | GET, POST | `src/app/api/admin/attendance/bulk-import/route.ts` |
| 75 | `/admin/attendance/calendar` | GET | `src/app/api/admin/attendance/calendar/route.ts` |
| 76 | `/admin/attendance/roster` | GET | `src/app/api/admin/attendance/roster/route.ts` |
| 77 | `/admin/attendance` | GET, POST | `src/app/api/admin/attendance/route.ts` |
| 78 | `/admin/attendance/summary` | GET | `src/app/api/admin/attendance/summary/route.ts` |
| 79 | `/admin/audit/export` | GET | `src/app/api/admin/audit/export/route.ts` |
| 80 | `/admin/audit` | GET | `src/app/api/admin/audit/route.ts` |
| 81 | `/admin/audit/stats` | GET | `src/app/api/admin/audit/stats/route.ts` |
| 82 | `/admin/audit-logs` | GET | `src/app/api/admin/audit-logs/route.ts` |
| 83 | `/admin/auto-assign/apply` | POST | `src/app/api/admin/auto-assign/apply/route.ts` |
| 84 | `/admin/automation/deployments/overview` | GET | `src/app/api/admin/automation/deployments/overview/route.ts` |
| 85 | `/admin/automation/jobs/overview` | GET | `src/app/api/admin/automation/jobs/overview/route.ts` |
| 86 | `/admin/automation/maintenance/overview` | GET | `src/app/api/admin/automation/maintenance/overview/route.ts` |
| 87 | `/admin/backup` | GET, POST | `src/app/api/admin/backup/route.ts` |
| 88 | `/admin/backup/stats` | GET | `src/app/api/admin/backup/stats/route.ts` |
| 89 | `/admin/backup/verify` | GET, POST | `src/app/api/admin/backup/verify/route.ts` |
| 90 | `/admin/branch-regulation-bindings/[branchCode]/[regulationCode]/window` | PATCH | `src/app/api/admin/branch-regulation-bindings/[branchCode]/[regulationCode]/window/route.ts` |
| 91 | `/admin/branches/[code]/assignment-mode` | PATCH | `src/app/api/admin/branches/[code]/assignment-mode/route.ts` |
| 92 | `/admin/branches` | GET, POST | `src/app/api/admin/branches/route.ts` |
| 93 | `/admin/cases` | GET, POST | `src/app/api/admin/cases/route.ts` |
| 94 | `/admin/categories` | GET | `src/app/api/admin/categories/route.ts` |
| 95 | `/admin/cejos/health/overview` | GET | `src/app/api/admin/cejos/health/overview/route.ts` |
| 96 | `/admin/cejos` | GET | `src/app/api/admin/cejos/route.ts` |
| 97 | `/admin/circulars` | GET, POST | `src/app/api/admin/circulars/route.ts` |
| 98 | `/admin/class-assignments` | GET | `src/app/api/admin/class-assignments/route.ts` |
| 99 | `/admin/class-sections` | POST | `src/app/api/admin/class-sections/route.ts` |
| 100 | `/admin/classes/lifecycle/metrics` | GET | `src/app/api/admin/classes/lifecycle/metrics/route.ts` |
| 101 | `/admin/classes` | GET, POST | `src/app/api/admin/classes/route.ts` |
| 102 | `/admin/complaint-categories/[code]` | PATCH | `src/app/api/admin/complaint-categories/[code]/route.ts` |
| 103 | `/admin/complaint-categories` | GET | `src/app/api/admin/complaint-categories/route.ts` |
| 104 | `/admin/complaints/categories` | GET, POST | `src/app/api/admin/complaints/categories/route.ts` |
| 105 | `/admin/complaints/chains` | GET, POST | `src/app/api/admin/complaints/chains/route.ts` |
| 106 | `/admin/compliance/anonymize` | POST | `src/app/api/admin/compliance/anonymize/route.ts` |
| 107 | `/admin/compliance/export` | POST | `src/app/api/admin/compliance/export/route.ts` |
| 108 | `/admin/compliance/report` | GET | `src/app/api/admin/compliance/report/route.ts` |
| 109 | `/admin/config/roll-formats` | GET, POST, PATCH | `src/app/api/admin/config/roll-formats/route.ts` |
| 110 | `/admin/config/roll-formats/test` | POST | `src/app/api/admin/config/roll-formats/test/route.ts` |
| 111 | `/admin/config-center/overview` | GET | `src/app/api/admin/config-center/overview/route.ts` |
| 112 | `/admin/consent/overrides` | GET, POST | `src/app/api/admin/consent/overrides/route.ts` |
| 113 | `/admin/consent/stats` | GET | `src/app/api/admin/consent/stats/route.ts` |
| 114 | `/admin/curricula/parse-pdf` | POST | `src/app/api/admin/curricula/parse-pdf/route.ts` |
| 115 | `/admin/curricula` | POST | `src/app/api/admin/curricula/route.ts` |
| 116 | `/admin/curriculum/import` | POST | `src/app/api/admin/curriculum/import/route.ts` |
| 117 | `/admin/curriculum` | POST | `src/app/api/admin/curriculum/route.ts` |
| 118 | `/admin/dashboard` | GET | `src/app/api/admin/dashboard/route.ts` |
| 119 | `/admin/data/overview` | GET | `src/app/api/admin/data/overview/route.ts` |
| 120 | `/admin/delegation-rules/[id]` | PATCH, DELETE | `src/app/api/admin/delegation-rules/[id]/route.ts` |
| 121 | `/admin/delegation-rules` | GET, POST | `src/app/api/admin/delegation-rules/route.ts` |
| 122 | `/admin/departments/[id]/hod` | GET, POST | `src/app/api/admin/departments/[id]/hod/route.ts` |
| 123 | `/admin/departments/[id]` | GET | `src/app/api/admin/departments/[id]/route.ts` |
| 124 | `/admin/departments/bulk/commit` | POST | `src/app/api/admin/departments/bulk/commit/route.ts` |
| 125 | `/admin/departments/bulk/validate` | POST | `src/app/api/admin/departments/bulk/validate/route.ts` |
| 126 | `/admin/departments` | GET, POST, PATCH, DELETE | `src/app/api/admin/departments/route.ts` |
| 127 | `/admin/deployments/overview` | GET | `src/app/api/admin/deployments/overview/route.ts` |
| 128 | `/admin/deployments` | POST | `src/app/api/admin/deployments/route.ts` |
| 129 | `/admin/device-settings/[id]` | PATCH | `src/app/api/admin/device-settings/[id]/route.ts` |
| 130 | `/admin/device-settings` | GET | `src/app/api/admin/device-settings/route.ts` |
| 131 | `/admin/digital-twin` | GET | `src/app/api/admin/digital-twin/route.ts` |
| 132 | `/admin/disk-status` | GET | `src/app/api/admin/disk-status/route.ts` |
| 133 | `/admin/equivalency-maps` | GET, POST | `src/app/api/admin/equivalency-maps/route.ts` |
| 134 | `/admin/events/[id]` | GET, PATCH, DELETE | `src/app/api/admin/events/[id]/route.ts` |
| 135 | `/admin/events/ics` | GET | `src/app/api/admin/events/ics/route.ts` |
| 136 | `/admin/events/import` | POST | `src/app/api/admin/events/import/route.ts` |
| 137 | `/admin/events` | GET, POST | `src/app/api/admin/events/route.ts` |
| 138 | `/admin/exam-schedule` | GET, POST, PATCH | `src/app/api/admin/exam-schedule/route.ts` |
| 139 | `/admin/exams/timetable` | GET | `src/app/api/admin/exams/timetable/route.ts` |
| 140 | `/admin/exceptions/[id]/resolve` | POST | `src/app/api/admin/exceptions/[id]/resolve/route.ts` |
| 141 | `/admin/exceptions/[id]` | GET, POST | `src/app/api/admin/exceptions/[id]/route.ts` |
| 142 | `/admin/exceptions` | GET | `src/app/api/admin/exceptions/route.ts` |
| 143 | `/admin/export` | GET, POST | `src/app/api/admin/export/route.ts` |
| 144 | `/admin/external-mcp/clients` | GET, POST, PATCH | `src/app/api/admin/external-mcp/clients/route.ts` |
| 145 | `/admin/external-mcp/kill-switch` | GET, POST | `src/app/api/admin/external-mcp/kill-switch/route.ts` |
| 146 | `/admin/external-mcp/tools` | GET | `src/app/api/admin/external-mcp/tools/route.ts` |
| 147 | `/admin/faculty-tracking/monthly` | GET | `src/app/api/admin/faculty-tracking/monthly/route.ts` |
| 148 | `/admin/faculty-wirings` | GET, POST, PATCH | `src/app/api/admin/faculty-wirings/route.ts` |
| 149 | `/admin/gate-device-configuration` | GET | `src/app/api/admin/gate-device-configuration/route.ts` |
| 150 | `/admin/gates/[id]/metrics` | GET | `src/app/api/admin/gates/[id]/metrics/route.ts` |
| 151 | `/admin/gates/[id]` | GET, PATCH | `src/app/api/admin/gates/[id]/route.ts` |
| 152 | `/admin/gates/devices/overview` | GET | `src/app/api/admin/gates/devices/overview/route.ts` |
| 153 | `/admin/gates` | GET, POST | `src/app/api/admin/gates/route.ts` |
| 154 | `/admin/gates/schedule` | GET, POST, PATCH | `src/app/api/admin/gates/schedule/route.ts` |
| 155 | `/admin/generic` | GET, POST | `src/app/api/admin/generic/route.ts` |
| 156 | `/admin/governance/audit/overview` | GET | `src/app/api/admin/governance/audit/overview/route.ts` |
| 157 | `/admin/governance/compliance/overview` | GET | `src/app/api/admin/governance/compliance/overview/route.ts` |
| 158 | `/admin/health/full` | GET | `src/app/api/admin/health/full/route.ts` |
| 159 | `/admin/health/overview` | GET | `src/app/api/admin/health/overview/route.ts` |
| 160 | `/admin/health` | GET, POST | `src/app/api/admin/health/route.ts` |
| 161 | `/admin/hod-alerts` | GET, POST | `src/app/api/admin/hod-alerts/route.ts` |
| 162 | `/admin/holidays/bulk/commit` | POST | `src/app/api/admin/holidays/bulk/commit/route.ts` |
| 163 | `/admin/holidays/bulk/validate` | POST | `src/app/api/admin/holidays/bulk/validate/route.ts` |
| 164 | `/admin/holidays` | GET, POST, DELETE | `src/app/api/admin/holidays/route.ts` |
| 165 | `/admin/hostel-tickets` | GET | `src/app/api/admin/hostel-tickets/route.ts` |
| 166 | `/admin/identity/people/overview` | GET | `src/app/api/admin/identity/people/overview/route.ts` |
| 167 | `/admin/imports/history` | GET | `src/app/api/admin/imports/history/route.ts` |
| 168 | `/admin/imports/staff/commit` | POST | `src/app/api/admin/imports/staff/commit/route.ts` |
| 169 | `/admin/imports/staff/validate` | POST | `src/app/api/admin/imports/staff/validate/route.ts` |
| 170 | `/admin/imports/students/commit` | POST | `src/app/api/admin/imports/students/commit/route.ts` |
| 171 | `/admin/imports/students/validate` | POST | `src/app/api/admin/imports/students/validate/route.ts` |
| 172 | `/admin/institutional-configuration` | GET | `src/app/api/admin/institutional-configuration/route.ts` |
| 173 | `/admin/jobs/[id]` | PATCH | `src/app/api/admin/jobs/[id]/route.ts` |
| 174 | `/admin/jobs/[id]/run` | POST | `src/app/api/admin/jobs/[id]/run/route.ts` |
| 175 | `/admin/jobs/overview` | GET | `src/app/api/admin/jobs/overview/route.ts` |
| 176 | `/admin/jobs` | GET | `src/app/api/admin/jobs/route.ts` |
| 177 | `/admin/kb/documents` | POST | `src/app/api/admin/kb/documents/route.ts` |
| 178 | `/admin/kb` | GET, POST | `src/app/api/admin/kb/route.ts` |
| 179 | `/admin/kiosk` | GET, PATCH | `src/app/api/admin/kiosk/route.ts` |
| 180 | `/admin/ldap/sync` | POST | `src/app/api/admin/ldap/sync/route.ts` |
| 181 | `/admin/lockdown/attempts` | GET | `src/app/api/admin/lockdown/attempts/route.ts` |
| 182 | `/admin/lockdown/drill` | POST | `src/app/api/admin/lockdown/drill/route.ts` |
| 183 | `/admin/lockdown` | GET, POST, PATCH, DELETE | `src/app/api/admin/lockdown/route.ts` |
| 184 | `/admin/lockdown/stream` | GET | `src/app/api/admin/lockdown/stream/route.ts` |
| 185 | `/admin/maintenance/overview` | GET | `src/app/api/admin/maintenance/overview/route.ts` |
| 186 | `/admin/maintenance` | GET, POST, PATCH, DELETE | `src/app/api/admin/maintenance/route.ts` |
| 187 | `/admin/manual-binding/activate` | POST | `src/app/api/admin/manual-binding/activate/route.ts` |
| 188 | `/admin/mentor-groups/auto-assign` | POST | `src/app/api/admin/mentor-groups/auto-assign/route.ts` |
| 189 | `/admin/mentor-groups` | GET, POST, PATCH | `src/app/api/admin/mentor-groups/route.ts` |
| 190 | `/admin/mess/analytics` | GET, POST | `src/app/api/admin/mess/analytics/route.ts` |
| 191 | `/admin/mess/days` | GET, POST | `src/app/api/admin/mess/days/route.ts` |
| 192 | `/admin/mess/items` | GET, POST | `src/app/api/admin/mess/items/route.ts` |
| 193 | `/admin/mess/today` | GET, POST | `src/app/api/admin/mess/today/route.ts` |
| 194 | `/admin/mess-finalize` | POST | `src/app/api/admin/mess-finalize/route.ts` |
| 195 | `/admin/navigation` | GET | `src/app/api/admin/navigation/route.ts` |
| 196 | `/admin/notification-settings` | GET | `src/app/api/admin/notification-settings/route.ts` |
| 197 | `/admin/notifications` | GET, POST, PATCH, DELETE | `src/app/api/admin/notifications/route.ts` |
| 198 | `/admin/occupancy` | GET, POST | `src/app/api/admin/occupancy/route.ts` |
| 199 | `/admin/ops` | GET, POST | `src/app/api/admin/ops/route.ts` |
| 200 | `/admin/overview` | GET | `src/app/api/admin/overview/route.ts` |
| 201 | `/admin/parents` | GET, POST | `src/app/api/admin/parents/route.ts` |
| 202 | `/admin/passes` | GET, POST | `src/app/api/admin/passes/route.ts` |
| 203 | `/admin/people/[id]` | GET | `src/app/api/admin/people/[id]/route.ts` |
| 204 | `/admin/people/overview` | GET | `src/app/api/admin/people/overview/route.ts` |
| 205 | `/admin/permission-policies` | GET | `src/app/api/admin/permission-policies/route.ts` |
| 206 | `/admin/platform/feature-flags/[key]` | PATCH | `src/app/api/admin/platform/feature-flags/[key]/route.ts` |
| 207 | `/admin/platform/feature-flags/overview` | GET | `src/app/api/admin/platform/feature-flags/overview/route.ts` |
| 208 | `/admin/platform/feature-flags` | POST | `src/app/api/admin/platform/feature-flags/route.ts` |
| 209 | `/admin/platform/integrations/overview` | GET | `src/app/api/admin/platform/integrations/overview/route.ts` |
| 210 | `/admin/platform/notifications/overview` | GET | `src/app/api/admin/platform/notifications/overview/route.ts` |
| 211 | `/admin/platform/reasons/overview` | GET | `src/app/api/admin/platform/reasons/overview/route.ts` |
| 212 | `/admin/platform/system/overview` | GET | `src/app/api/admin/platform/system/overview/route.ts` |
| 213 | `/admin/platform/webhooks/overview` | GET | `src/app/api/admin/platform/webhooks/overview/route.ts` |
| 214 | `/admin/presence` | GET | `src/app/api/admin/presence/route.ts` |
| 215 | `/admin/profile/appearance` | GET, POST | `src/app/api/admin/profile/appearance/route.ts` |
| 216 | `/admin/profile/personal` | GET, POST | `src/app/api/admin/profile/personal/route.ts` |
| 217 | `/admin/profile` | GET, POST | `src/app/api/admin/profile/route.ts` |
| 218 | `/admin/profile/security` | GET, POST | `src/app/api/admin/profile/security/route.ts` |
| 219 | `/admin/promotions/overview` | GET | `src/app/api/admin/promotions/overview/route.ts` |
| 220 | `/admin/promotions` | POST | `src/app/api/admin/promotions/route.ts` |
| 221 | `/admin/reference/departments/overview` | GET | `src/app/api/admin/reference/departments/overview/route.ts` |
| 222 | `/admin/reference/hostel-tickets/overview` | GET | `src/app/api/admin/reference/hostel-tickets/overview/route.ts` |
| 223 | `/admin/registrations/verify` | POST | `src/app/api/admin/registrations/verify/route.ts` |
| 224 | `/admin/regulations/clone` | POST | `src/app/api/admin/regulations/clone/route.ts` |
| 225 | `/admin/regulations` | GET | `src/app/api/admin/regulations/route.ts` |
| 226 | `/admin/reports` | GET, POST | `src/app/api/admin/reports/route.ts` |
| 227 | `/admin/retention/run` | POST | `src/app/api/admin/retention/run/route.ts` |
| 228 | `/admin/retention-policies` | GET, PATCH | `src/app/api/admin/retention-policies/route.ts` |
| 229 | `/admin/role-requests/[id]` | PATCH | `src/app/api/admin/role-requests/[id]/route.ts` |
| 230 | `/admin/role-requests` | GET, POST | `src/app/api/admin/role-requests/route.ts` |
| 231 | `/admin/roles/delegate/[id]/revoke` | POST | `src/app/api/admin/roles/delegate/[id]/revoke/route.ts` |
| 232 | `/admin/roles/delegate` | GET, POST | `src/app/api/admin/roles/delegate/route.ts` |
| 233 | `/admin/roles` | GET, POST | `src/app/api/admin/roles/route.ts` |
| 234 | `/admin/roster/override` | POST | `src/app/api/admin/roster/override/route.ts` |
| 235 | `/admin/roster/rebalance` | POST | `src/app/api/admin/roster/rebalance/route.ts` |
| 236 | `/admin/rosters/assign` | POST | `src/app/api/admin/rosters/assign/route.ts` |
| 237 | `/admin/rosters` | GET | `src/app/api/admin/rosters/route.ts` |
| 238 | `/admin/safety/overview` | GET | `src/app/api/admin/safety/overview/route.ts` |
| 239 | `/admin/scheduled-jobs` | GET | `src/app/api/admin/scheduled-jobs/route.ts` |
| 240 | `/admin/scheduling/apply` | POST | `src/app/api/admin/scheduling/apply/route.ts` |
| 241 | `/admin/scheduling` | GET, POST | `src/app/api/admin/scheduling/route.ts` |
| 242 | `/admin/scheduling/suggestions` | GET | `src/app/api/admin/scheduling/suggestions/route.ts` |
| 243 | `/admin/security/ip-allowlist` | POST | `src/app/api/admin/security/ip-allowlist/route.ts` |
| 244 | `/admin/security/lockout` | GET, POST | `src/app/api/admin/security/lockout/route.ts` |
| 245 | `/admin/security/password-policy` | GET, PATCH | `src/app/api/admin/security/password-policy/route.ts` |
| 246 | `/admin/security/stats` | GET | `src/app/api/admin/security/stats/route.ts` |
| 247 | `/admin/sessions/[id]` | DELETE | `src/app/api/admin/sessions/[id]/route.ts` |
| 248 | `/admin/sessions/geo` | GET | `src/app/api/admin/sessions/geo/route.ts` |
| 249 | `/admin/sessions/locations` | GET | `src/app/api/admin/sessions/locations/route.ts` |
| 250 | `/admin/sessions/revoke-all` | POST | `src/app/api/admin/sessions/revoke-all/route.ts` |
| 251 | `/admin/sessions` | GET | `src/app/api/admin/sessions/route.ts` |
| 252 | `/admin/settings` | GET, POST, PATCH, DELETE | `src/app/api/admin/settings/route.ts` |
| 253 | `/admin/shifts` | GET, POST, PATCH, DELETE | `src/app/api/admin/shifts/route.ts` |
| 254 | `/admin/sms/compose` | POST | `src/app/api/admin/sms/compose/route.ts` |
| 255 | `/admin/sms/queue/[id]/retry` | POST | `src/app/api/admin/sms/queue/[id]/retry/route.ts` |
| 256 | `/admin/sms/queue/[id]` | GET, DELETE | `src/app/api/admin/sms/queue/[id]/route.ts` |
| 257 | `/admin/sms/queue` | GET | `src/app/api/admin/sms/queue/route.ts` |
| 258 | `/admin/sms/stats` | GET | `src/app/api/admin/sms/stats/route.ts` |
| 259 | `/admin/sms/templates/[code]` | GET, PATCH | `src/app/api/admin/sms/templates/[code]/route.ts` |
| 260 | `/admin/sms/templates` | GET | `src/app/api/admin/sms/templates/route.ts` |
| 261 | `/admin/sso` | GET, PATCH | `src/app/api/admin/sso/route.ts` |
| 262 | `/admin/staff/[id]/escalation` | POST | `src/app/api/admin/staff/[id]/escalation/route.ts` |
| 263 | `/admin/staff/harness` | POST | `src/app/api/admin/staff/harness/route.ts` |
| 264 | `/admin/staff` | GET, POST | `src/app/api/admin/staff/route.ts` |
| 265 | `/admin/staff/state` | GET | `src/app/api/admin/staff/state/route.ts` |
| 266 | `/admin/staff/verify` | POST | `src/app/api/admin/staff/verify/route.ts` |
| 267 | `/admin/staff-tracking/monthly` | GET | `src/app/api/admin/staff-tracking/monthly/route.ts` |
| 268 | `/admin/steward/circulars/issue-or-recall` | POST | `src/app/api/admin/steward/circulars/issue-or-recall/route.ts` |
| 269 | `/admin/steward/delegates/activate` | POST | `src/app/api/admin/steward/delegates/activate/route.ts` |
| 270 | `/admin/steward/drafts/lint-and-submit` | POST | `src/app/api/admin/steward/drafts/lint-and-submit/route.ts` |
| 271 | `/admin/steward/harness` | POST | `src/app/api/admin/steward/harness/route.ts` |
| 272 | `/admin/steward/state` | GET | `src/app/api/admin/steward/state/route.ts` |
| 273 | `/admin/student-representatives/[id]` | DELETE | `src/app/api/admin/student-representatives/[id]/route.ts` |
| 274 | `/admin/student-representatives` | GET, POST | `src/app/api/admin/student-representatives/route.ts` |
| 275 | `/admin/students/import` | GET, POST | `src/app/api/admin/students/import/route.ts` |
| 276 | `/admin/students/ranking` | GET | `src/app/api/admin/students/ranking/route.ts` |
| 277 | `/admin/students` | GET, POST | `src/app/api/admin/students/route.ts` |
| 278 | `/admin/subjects` | GET, POST, PATCH, DELETE | `src/app/api/admin/subjects/route.ts` |
| 279 | `/admin/support/metrics` | GET | `src/app/api/admin/support/metrics/route.ts` |
| 280 | `/admin/support` | GET, POST | `src/app/api/admin/support/route.ts` |
| 281 | `/admin/support/tickets/[id]/comments` | GET, POST | `src/app/api/admin/support/tickets/[id]/comments/route.ts` |
| 282 | `/admin/support/tickets/[id]` | PATCH | `src/app/api/admin/support/tickets/[id]/route.ts` |
| 283 | `/admin/support/tickets` | GET | `src/app/api/admin/support/tickets/route.ts` |
| 284 | `/admin/sustainability/history` | GET | `src/app/api/admin/sustainability/history/route.ts` |
| 285 | `/admin/sustainability` | GET | `src/app/api/admin/sustainability/route.ts` |
| 286 | `/admin/tables` | GET | `src/app/api/admin/tables/route.ts` |
| 287 | `/admin/test` | GET, POST | `src/app/api/admin/test/route.ts` |
| 288 | `/admin/timetable/allocate/[id]` | PATCH | `src/app/api/admin/timetable/allocate/[id]/route.ts` |
| 289 | `/admin/timetable/allocate` | GET, POST | `src/app/api/admin/timetable/allocate/route.ts` |
| 290 | `/admin/timetable/entries/[id]` | PATCH, DELETE | `src/app/api/admin/timetable/entries/[id]/route.ts` |
| 291 | `/admin/timetable/entries` | GET, POST | `src/app/api/admin/timetable/entries/route.ts` |
| 292 | `/admin/timetable/lint` | GET | `src/app/api/admin/timetable/lint/route.ts` |
| 293 | `/admin/timetable/publish` | POST | `src/app/api/admin/timetable/publish/route.ts` |
| 294 | `/admin/timetable/request-change` | POST | `src/app/api/admin/timetable/request-change/route.ts` |
| 295 | `/admin/timetable/template` | GET, POST | `src/app/api/admin/timetable/template/route.ts` |
| 296 | `/admin/timetable-slots` | GET, POST, PATCH | `src/app/api/admin/timetable-slots/route.ts` |
| 297 | `/admin/ueba` | GET, POST | `src/app/api/admin/ueba/route.ts` |
| 298 | `/admin/users/[id]/enrollment-code` | POST | `src/app/api/admin/users/[id]/enrollment-code/route.ts` |
| 299 | `/admin/users/[id]/mobile-enrollment` | POST | `src/app/api/admin/users/[id]/mobile-enrollment/route.ts` |
| 300 | `/admin/users/[id]/reset-password` | POST | `src/app/api/admin/users/[id]/reset-password/route.ts` |
| 301 | `/admin/users/[id]/roles` | GET, POST | `src/app/api/admin/users/[id]/roles/route.ts` |
| 302 | `/admin/users/[id]` | GET, PATCH | `src/app/api/admin/users/[id]/route.ts` |
| 303 | `/admin/users/bulk/commit` | POST | `src/app/api/admin/users/bulk/commit/route.ts` |
| 304 | `/admin/users/bulk/validate` | POST | `src/app/api/admin/users/bulk/validate/route.ts` |
| 305 | `/admin/users/enrollment-codes/[id]` | DELETE | `src/app/api/admin/users/enrollment-codes/[id]/route.ts` |
| 306 | `/admin/users/enrollment-codes` | GET | `src/app/api/admin/users/enrollment-codes/route.ts` |
| 307 | `/admin/users` | GET, POST | `src/app/api/admin/users/route.ts` |
| 308 | `/admin/visitors/[id]` | GET, POST | `src/app/api/admin/visitors/[id]/route.ts` |
| 309 | `/admin/visitors` | GET, POST | `src/app/api/admin/visitors/route.ts` |
| 310 | `/admin/webhooks` | GET, POST, PATCH, DELETE | `src/app/api/admin/webhooks/route.ts` |
| 311 | `/admin/windows/[id]` | PATCH | `src/app/api/admin/windows/[id]/route.ts` |
| 312 | `/admin/worker-shifts/monthly` | GET | `src/app/api/admin/worker-shifts/monthly/route.ts` |
| 313 | `/admin/workers` | GET, POST | `src/app/api/admin/workers/route.ts` |
| 314 | `/admin/workflow-configuration` | GET | `src/app/api/admin/workflow-configuration/route.ts` |
| 315 | `/admin/workforce/attendance` | GET, POST | `src/app/api/admin/workforce/attendance/route.ts` |
| 316 | `/agent/circular-workflow` | POST | `src/app/api/agent/circular-workflow/route.ts` |
| 317 | `/agent/llm-circuit` | GET | `src/app/api/agent/llm-circuit/route.ts` |
| 318 | `/agent/manifests` | GET | `src/app/api/agent/manifests/route.ts` |
| 319 | `/agent/vision` | POST | `src/app/api/agent/vision/route.ts` |
| 320 | `/ai/documents` | POST | `src/app/api/ai/documents/route.ts` |
| 321 | `/alerts/[id]` | GET, PATCH | `src/app/api/alerts/[id]/route.ts` |
| 322 | `/alerts/assign` | POST | `src/app/api/alerts/assign/route.ts` |
| 323 | `/alerts` | GET, POST | `src/app/api/alerts/route.ts` |
| 324 | `/analytics/advanced` | GET | `src/app/api/analytics/advanced/route.ts` |
| 325 | `/analytics/campus` | GET | `src/app/api/analytics/campus/route.ts` |
| 326 | `/analytics/daily` | GET | `src/app/api/analytics/daily/route.ts` |
| 327 | `/analytics/daily-stats` | GET | `src/app/api/analytics/daily-stats/route.ts` |
| 328 | `/analytics/enhanced` | GET | `src/app/api/analytics/enhanced/route.ts` |
| 329 | `/analytics/export` | GET | `src/app/api/analytics/export/route.ts` |
| 330 | `/analytics/occupancy/retrain` | POST | `src/app/api/analytics/occupancy/retrain/route.ts` |
| 331 | `/analytics/occupancy` | GET | `src/app/api/analytics/occupancy/route.ts` |
| 332 | `/analytics/predictions/history` | GET | `src/app/api/analytics/predictions/history/route.ts` |
| 333 | `/analytics/predictions/retrain` | POST | `src/app/api/analytics/predictions/retrain/route.ts` |
| 334 | `/analytics/predictions` | GET | `src/app/api/analytics/predictions/route.ts` |
| 335 | `/analytics/reports/[id]` | DELETE | `src/app/api/analytics/reports/[id]/route.ts` |
| 336 | `/analytics/reports/[id]/run` | POST | `src/app/api/analytics/reports/[id]/run/route.ts` |
| 337 | `/analytics/reports` | GET, POST | `src/app/api/analytics/reports/route.ts` |
| 338 | `/analytics/sustainability/retrain` | POST | `src/app/api/analytics/sustainability/retrain/route.ts` |
| 339 | `/analytics/sustainability` | GET | `src/app/api/analytics/sustainability/route.ts` |
| 340 | `/analytics/traffic/retrain` | POST | `src/app/api/analytics/traffic/retrain/route.ts` |
| 341 | `/analytics/traffic` | GET | `src/app/api/analytics/traffic/route.ts` |
| 342 | `/analytics/visitors` | GET | `src/app/api/analytics/visitors/route.ts` |
| 343 | `/analytics/webhooks/retrain` | POST | `src/app/api/analytics/webhooks/retrain/route.ts` |
| 344 | `/analytics/webhooks` | GET | `src/app/api/analytics/webhooks/route.ts` |
| 345 | `/announcements/[id]/dismiss` | POST | `src/app/api/announcements/[id]/dismiss/route.ts` |
| 346 | `/announcements/[id]/follow` | GET, POST | `src/app/api/announcements/[id]/follow/route.ts` |
| 347 | `/announcements/[id]` | DELETE | `src/app/api/announcements/[id]/route.ts` |
| 348 | `/announcements/active` | GET | `src/app/api/announcements/active/route.ts` |
| 349 | `/anomalies/[id]/action` | POST | `src/app/api/anomalies/[id]/action/route.ts` |
| 350 | `/anomalies/[id]` | GET | `src/app/api/anomalies/[id]/route.ts` |
| 351 | `/anomalies` | GET | `src/app/api/anomalies/route.ts` |
| 352 | `/anti-ragging/cases/[id]` | PATCH | `src/app/api/anti-ragging/cases/[id]/route.ts` |
| 353 | `/anti-ragging/cases` | GET | `src/app/api/anti-ragging/cases/route.ts` |
| 354 | `/anti-ragging/report` | POST | `src/app/api/anti-ragging/report/route.ts` |
| 355 | `/approver/academics-department` | GET, PATCH | `src/app/api/approver/academics-department/route.ts` |
| 356 | `/approver/decision-history` | GET | `src/app/api/approver/decision-history/route.ts` |
| 357 | `/assignments/[assignmentId]/bulk-grade` | POST | `src/app/api/assignments/[assignmentId]/bulk-grade/route.ts` |
| 358 | `/assignments/[assignmentId]/confirm-complete` | POST | `src/app/api/assignments/[assignmentId]/confirm-complete/route.ts` |
| 359 | `/assignments/[assignmentId]/grade/[studentId]` | PATCH | `src/app/api/assignments/[assignmentId]/grade/[studentId]/route.ts` |
| 360 | `/assignments/[assignmentId]/submit` | POST | `src/app/api/assignments/[assignmentId]/submit/route.ts` |
| 361 | `/assignments` | GET, POST | `src/app/api/assignments/route.ts` |
| 362 | `/attachments/storage-status` | GET | `src/app/api/attachments/storage-status/route.ts` |
| 363 | `/attendance/condonation/[id]` | POST | `src/app/api/attendance/condonation/[id]/route.ts` |
| 364 | `/attendance/hierarchy` | GET | `src/app/api/attendance/hierarchy/route.ts` |
| 365 | `/attendance_records` | GET, POST | `src/app/api/attendance_records/route.ts` |
| 366 | `/attention/queue` | GET | `src/app/api/attention/queue/route.ts` |
| 367 | `/attention/timeline` | GET | `src/app/api/attention/timeline/route.ts` |
| 368 | `/audit/photo-capture` | POST | `src/app/api/audit/photo-capture/route.ts` |
| 369 | `/auth/_drill/token-short` | POST | `src/app/api/auth/_drill/token-short/route.ts` |
| 370 | `/auth/approval-password/rotate` | POST | `src/app/api/auth/approval-password/rotate/route.ts` |
| 371 | `/auth/approval-password/set` | POST | `src/app/api/auth/approval-password/set/route.ts` |
| 372 | `/auth/bootstrap` | GET, POST | `src/app/api/auth/bootstrap/route.ts` |
| 373 | `/auth/change-password` | POST | `src/app/api/auth/change-password/route.ts` |
| 374 | `/auth/heartbeat` | POST | `src/app/api/auth/heartbeat/route.ts` |
| 375 | `/auth/lock` | POST | `src/app/api/auth/lock/route.ts` |
| 376 | `/auth/login` | POST | `src/app/api/auth/login/route.ts` |
| 377 | `/auth/logout` | POST | `src/app/api/auth/logout/route.ts` |
| 378 | `/auth/logout-all` | POST | `src/app/api/auth/logout-all/route.ts` |
| 379 | `/auth/passkeys/authenticate/options` | POST | `src/app/api/auth/passkeys/authenticate/options/route.ts` |
| 380 | `/auth/passkeys/authenticate/verify` | POST | `src/app/api/auth/passkeys/authenticate/verify/route.ts` |
| 381 | `/auth/passkeys/register/options` | POST | `src/app/api/auth/passkeys/register/options/route.ts` |
| 382 | `/auth/passkeys/register/verify` | POST | `src/app/api/auth/passkeys/register/verify/route.ts` |
| 383 | `/auth/refresh` | POST | `src/app/api/auth/refresh/route.ts` |
| 384 | `/auth/reset-password` | POST | `src/app/api/auth/reset-password/route.ts` |
| 385 | `/auth/session` | GET | `src/app/api/auth/session/route.ts` |
| 386 | `/auth/sso` | GET | `src/app/api/auth/sso/route.ts` |
| 387 | `/auth/step-up` | POST | `src/app/api/auth/step-up/route.ts` |
| 388 | `/autopilot/waves` | GET | `src/app/api/autopilot/waves/route.ts` |
| 389 | `/bot/chat` | POST | `src/app/api/bot/chat/route.ts` |
| 390 | `/bot/feedback` | POST | `src/app/api/bot/feedback/route.ts` |
| 391 | `/bot/session/current` | GET | `src/app/api/bot/session/current/route.ts` |
| 392 | `/bot/stream` | GET | `src/app/api/bot/stream/route.ts` |
| 393 | `/bot/telegram-onboard-sweep` | POST | `src/app/api/bot/telegram-onboard-sweep/route.ts` |
| 394 | `/bot/telegram-sync` | GET, POST | `src/app/api/bot/telegram-sync/route.ts` |
| 395 | `/bot/telegram-verify` | POST | `src/app/api/bot/telegram-verify/route.ts` |
| 396 | `/brand/logo` | GET | `src/app/api/brand/logo/route.ts` |
| 397 | `/calendar/me` | GET | `src/app/api/calendar/me/route.ts` |
| 398 | `/calendar/today` | GET | `src/app/api/calendar/today/route.ts` |
| 399 | `/campus/achievements` | GET | `src/app/api/campus/achievements/route.ts` |
| 400 | `/campus/assistant` | POST | `src/app/api/campus/assistant/route.ts` |
| 401 | `/campus/communities/[id]/join` | POST | `src/app/api/campus/communities/[id]/join/route.ts` |
| 402 | `/campus/communities/[id]/leave` | POST | `src/app/api/campus/communities/[id]/leave/route.ts` |
| 403 | `/campus/communities/[id]/moderate` | POST | `src/app/api/campus/communities/[id]/moderate/route.ts` |
| 404 | `/campus/communities/[id]/posts` | GET, POST | `src/app/api/campus/communities/[id]/posts/route.ts` |
| 405 | `/campus/communities/[id]/report` | POST | `src/app/api/campus/communities/[id]/report/route.ts` |
| 406 | `/campus/communities/[id]` | GET | `src/app/api/campus/communities/[id]/route.ts` |
| 407 | `/campus/communities` | GET, POST | `src/app/api/campus/communities/route.ts` |
| 408 | `/campus/events/[id]/attend` | POST | `src/app/api/campus/events/[id]/attend/route.ts` |
| 409 | `/campus/events/[id]/feedback` | POST | `src/app/api/campus/events/[id]/feedback/route.ts` |
| 410 | `/campus/events/[id]/register` | POST | `src/app/api/campus/events/[id]/register/route.ts` |
| 411 | `/campus/events/[id]` | GET | `src/app/api/campus/events/[id]/route.ts` |
| 412 | `/campus/events/me/registrations` | GET | `src/app/api/campus/events/me/registrations/route.ts` |
| 413 | `/campus/events` | GET | `src/app/api/campus/events/route.ts` |
| 414 | `/campus/feed` | GET | `src/app/api/campus/feed/route.ts` |
| 415 | `/campus/goals/[id]/complete` | POST | `src/app/api/campus/goals/[id]/complete/route.ts` |
| 416 | `/campus/goals` | GET, POST | `src/app/api/campus/goals/route.ts` |
| 417 | `/campus/me` | GET | `src/app/api/campus/me/route.ts` |
| 418 | `/campus/recap` | GET | `src/app/api/campus/recap/route.ts` |
| 419 | `/campus-boundary` | GET | `src/app/api/campus-boundary/route.ts` |
| 420 | `/campus-extra/analytics` | GET | `src/app/api/campus-extra/analytics/route.ts` |
| 421 | `/campus-extra/calendar` | GET, POST | `src/app/api/campus-extra/calendar/route.ts` |
| 422 | `/campus-extra/feedback` | GET, POST | `src/app/api/campus-extra/feedback/route.ts` |
| 423 | `/campus-extra/handover` | GET, POST | `src/app/api/campus-extra/handover/route.ts` |
| 424 | `/campus-extra/knowledge` | GET, POST | `src/app/api/campus-extra/knowledge/route.ts` |
| 425 | `/campus-extra/portfolio` | GET | `src/app/api/campus-extra/portfolio/route.ts` |
| 426 | `/campus-extra/saved-views` | GET, POST, DELETE | `src/app/api/campus-extra/saved-views/route.ts` |
| 427 | `/campus-extra/task-drafts` | GET, POST, DELETE | `src/app/api/campus-extra/task-drafts/route.ts` |
| 428 | `/campus-feed/[id]/dismiss` | POST | `src/app/api/campus-feed/[id]/dismiss/route.ts` |
| 429 | `/campus-feed/[id]/seen` | POST | `src/app/api/campus-feed/[id]/seen/route.ts` |
| 430 | `/campus-feed/drafts/[id]/publish` | POST | `src/app/api/campus-feed/drafts/[id]/publish/route.ts` |
| 431 | `/campus-feed/ingest-pdf` | POST | `src/app/api/campus-feed/ingest-pdf/route.ts` |
| 432 | `/campus-feed/me` | GET | `src/app/api/campus-feed/me/route.ts` |
| 433 | `/campus-feed/me/summary` | GET | `src/app/api/campus-feed/me/summary/route.ts` |
| 434 | `/caretaker/maintenance` | GET | `src/app/api/caretaker/maintenance/route.ts` |
| 435 | `/caretaker/mess/check-on` | POST | `src/app/api/caretaker/mess/check-on/route.ts` |
| 436 | `/caretaker/mess/presence` | GET, POST | `src/app/api/caretaker/mess/presence/route.ts` |
| 437 | `/caretaker/mess/report` | POST | `src/app/api/caretaker/mess/report/route.ts` |
| 438 | `/caretaker/mess` | GET | `src/app/api/caretaker/mess/route.ts` |
| 439 | `/caretaker/students` | GET | `src/app/api/caretaker/students/route.ts` |
| 440 | `/caretaker/summary` | GET | `src/app/api/caretaker/summary/route.ts` |
| 441 | `/cases/[id]/documents` | GET, POST | `src/app/api/cases/[id]/documents/route.ts` |
| 442 | `/cases/[id]` | GET, POST | `src/app/api/cases/[id]/route.ts` |
| 443 | `/cases` | GET, POST | `src/app/api/cases/route.ts` |
| 444 | `/cejos/heartbeats` | GET | `src/app/api/cejos/heartbeats/route.ts` |
| 445 | `/chat/announcements/dispatch` | POST | `src/app/api/chat/announcements/dispatch/route.ts` |
| 446 | `/chat/announcements/prepare` | POST | `src/app/api/chat/announcements/prepare/route.ts` |
| 447 | `/chat/capabilities` | GET | `src/app/api/chat/capabilities/route.ts` |
| 448 | `/chat/doubts/[doubtId]/reply` | POST | `src/app/api/chat/doubts/[doubtId]/reply/route.ts` |
| 449 | `/chat/doubts/[doubtId]` | POST | `src/app/api/chat/doubts/[doubtId]/route/route.ts` |
| 450 | `/chat/groups/[groupId]/doubts` | GET, POST | `src/app/api/chat/groups/[groupId]/doubts/route.ts` |
| 451 | `/chat/groups/[groupId]/members` | GET | `src/app/api/chat/groups/[groupId]/members/route.ts` |
| 452 | `/chat/groups/[groupId]/messages` | GET, POST | `src/app/api/chat/groups/[groupId]/messages/route.ts` |
| 453 | `/chat/groups/[groupId]/notifications` | GET, PATCH | `src/app/api/chat/groups/[groupId]/notifications/route.ts` |
| 454 | `/chat/groups/[groupId]/settings` | PATCH | `src/app/api/chat/groups/[groupId]/settings/route.ts` |
| 455 | `/chat/groups/[groupId]/stream` | GET | `src/app/api/chat/groups/[groupId]/stream/route.ts` |
| 456 | `/chat/groups` | GET, POST | `src/app/api/chat/groups/route.ts` |
| 457 | `/chat/knowledge` | GET, POST | `src/app/api/chat/knowledge/route.ts` |
| 458 | `/chat/messages/[messageId]/noted` | POST | `src/app/api/chat/messages/[messageId]/noted/route.ts` |
| 459 | `/chat/messages/[messageId]/reactions` | POST | `src/app/api/chat/messages/[messageId]/reactions/route.ts` |
| 460 | `/chat/messages/[messageId]/recall` | POST | `src/app/api/chat/messages/[messageId]/recall/route.ts` |
| 461 | `/chat/messages/[messageId]/redact` | POST | `src/app/api/chat/messages/[messageId]/redact/route.ts` |
| 462 | `/circulars/[id]/compliance` | GET | `src/app/api/circulars/[id]/compliance/route.ts` |
| 463 | `/circulars/[id]/decide` | POST | `src/app/api/circulars/[id]/decide/route.ts` |
| 464 | `/circulars/[id]/noted` | POST | `src/app/api/circulars/[id]/noted/route.ts` |
| 465 | `/circulars/[id]/relay` | POST | `src/app/api/circulars/[id]/relay/route.ts` |
| 466 | `/circulars/[id]/remind` | POST | `src/app/api/circulars/[id]/remind/route.ts` |
| 467 | `/circulars/[id]` | GET | `src/app/api/circulars/[id]/route.ts` |
| 468 | `/circulars/my-inbox` | GET | `src/app/api/circulars/my-inbox/route.ts` |
| 469 | `/circulars/ocr-classify` | POST | `src/app/api/circulars/ocr-classify/route.ts` |
| 470 | `/circulars` | GET, POST | `src/app/api/circulars/route.ts` |
| 471 | `/circulars/share/[token]` | GET | `src/app/api/circulars/share/[token]/route.ts` |
| 472 | `/class/[id]/leaderboard` | GET | `src/app/api/class/[id]/leaderboard/route.ts` |
| 473 | `/class/[id]/leaderboard.csv` | GET | `src/app/api/class/[id]/leaderboard.csv/route.ts` |
| 474 | `/class-coordinators/me` | GET | `src/app/api/class-coordinators/me/route.ts` |
| 475 | `/class-coordinators` | GET, POST | `src/app/api/class-coordinators/route.ts` |
| 476 | `/class-level-issues/[id]/resolve` | POST | `src/app/api/class-level-issues/[id]/resolve/route.ts` |
| 477 | `/class-level-issues` | GET, POST | `src/app/api/class-level-issues/route.ts` |
| 478 | `/class-messages/[id]/release` | POST | `src/app/api/class-messages/[id]/release/route.ts` |
| 479 | `/class-messages` | GET, POST | `src/app/api/class-messages/route.ts` |
| 480 | `/class-polls/[pollId]/close` | POST | `src/app/api/class-polls/[pollId]/close/route.ts` |
| 481 | `/class-polls/[pollId]/csv` | GET | `src/app/api/class-polls/[pollId]/csv/route.ts` |
| 482 | `/class-polls/[pollId]/vote` | POST | `src/app/api/class-polls/[pollId]/vote/route.ts` |
| 483 | `/class-polls/batch` | POST | `src/app/api/class-polls/batch/route.ts` |
| 484 | `/class-polls/overview` | GET | `src/app/api/class-polls/overview/route.ts` |
| 485 | `/class-polls` | GET, POST | `src/app/api/class-polls/route.ts` |
| 486 | `/class-requests/[id]/interest` | POST | `src/app/api/class-requests/[id]/interest/route.ts` |
| 487 | `/class-requests/[id]/metrics` | GET | `src/app/api/class-requests/[id]/metrics/route.ts` |
| 488 | `/class-requests/[id]/metrics.csv` | GET | `src/app/api/class-requests/[id]/metrics.csv/route.ts` |
| 489 | `/class-requests/[id]/resolve` | POST | `src/app/api/class-requests/[id]/resolve/route.ts` |
| 490 | `/class-requests/[id]/schedule` | POST | `src/app/api/class-requests/[id]/schedule/route.ts` |
| 491 | `/class-requests` | GET, POST | `src/app/api/class-requests/route.ts` |
| 492 | `/class-sessions/[sessionId]/confirm` | POST | `src/app/api/class-sessions/[sessionId]/confirm/route.ts` |
| 493 | `/class-sessions/[sessionId]/review` | POST | `src/app/api/class-sessions/[sessionId]/review/route.ts` |
| 494 | `/class-sessions/[sessionId]` | GET | `src/app/api/class-sessions/[sessionId]/route.ts` |
| 495 | `/class-sessions/confirm-bulk` | POST | `src/app/api/class-sessions/confirm-bulk/route.ts` |
| 496 | `/class-sessions/confirmations/today` | GET | `src/app/api/class-sessions/confirmations/today/route.ts` |
| 497 | `/class-sessions/live` | GET | `src/app/api/class-sessions/live/route.ts` |
| 498 | `/class-sessions/reviews/[reviewId]/reply` | POST | `src/app/api/class-sessions/reviews/[reviewId]/reply/route.ts` |
| 499 | `/class-sessions/reviews/[reviewId]` | GET | `src/app/api/class-sessions/reviews/[reviewId]/route.ts` |
| 500 | `/class-sessions/reviews/summary` | GET | `src/app/api/class-sessions/reviews/summary/route.ts` |
| 501 | `/classes/[id]/attendance` | GET, POST | `src/app/api/classes/[id]/attendance/route.ts` |
| 502 | `/classes/[id]` | GET, PATCH, DELETE | `src/app/api/classes/[id]/route.ts` |
| 503 | `/classes/[id]/students` | GET | `src/app/api/classes/[id]/students/route.ts` |
| 504 | `/classes/generate` | POST | `src/app/api/classes/generate/route.ts` |
| 505 | `/classes` | GET, POST | `src/app/api/classes/route.ts` |
| 506 | `/complaints/[id]/attachments/[attId]` | GET, DELETE | `src/app/api/complaints/[id]/attachments/[attId]/route.ts` |
| 507 | `/complaints/[id]/attachments` | GET, POST | `src/app/api/complaints/[id]/attachments/route.ts` |
| 508 | `/complaints/[id]/call` | POST | `src/app/api/complaints/[id]/call/route.ts` |
| 509 | `/complaints/[id]/cosign` | POST | `src/app/api/complaints/[id]/cosign/route.ts` |
| 510 | `/complaints/[id]/feedback` | POST | `src/app/api/complaints/[id]/feedback/route.ts` |
| 511 | `/complaints/[id]/reopen` | POST | `src/app/api/complaints/[id]/reopen/route.ts` |
| 512 | `/complaints/[id]` | GET, PATCH, DELETE | `src/app/api/complaints/[id]/route.ts` |
| 513 | `/complaints/[id]/timeline` | GET | `src/app/api/complaints/[id]/timeline/route.ts` |
| 514 | `/complaints/[id]/viewers` | GET | `src/app/api/complaints/[id]/viewers/route.ts` |
| 515 | `/complaints/analytics/domain-breakdown` | GET | `src/app/api/complaints/analytics/domain-breakdown/route.ts` |
| 516 | `/complaints/analytics/satisfaction` | GET | `src/app/api/complaints/analytics/satisfaction/route.ts` |
| 517 | `/complaints/analytics/sla-breaches` | GET | `src/app/api/complaints/analytics/sla-breaches/route.ts` |
| 518 | `/complaints/analytics/summary` | GET | `src/app/api/complaints/analytics/summary/route.ts` |
| 519 | `/complaints/audit/trail` | GET | `src/app/api/complaints/audit/trail/route.ts` |
| 520 | `/complaints/categories` | GET | `src/app/api/complaints/categories/route.ts` |
| 521 | `/complaints/config/features` | GET | `src/app/api/complaints/config/features/route.ts` |
| 522 | `/complaints/config/health` | GET | `src/app/api/complaints/config/health/route.ts` |
| 523 | `/complaints/config/notifications` | GET | `src/app/api/complaints/config/notifications/route.ts` |
| 524 | `/complaints/config/permissions` | GET | `src/app/api/complaints/config/permissions/route.ts` |
| 525 | `/complaints/config/priorities` | GET | `src/app/api/complaints/config/priorities/route.ts` |
| 526 | `/complaints/config/routing` | GET | `src/app/api/complaints/config/routing/route.ts` |
| 527 | `/complaints/config/sla` | GET | `src/app/api/complaints/config/sla/route.ts` |
| 528 | `/complaints/config/version` | GET | `src/app/api/complaints/config/version/route.ts` |
| 529 | `/complaints/export/advanced` | GET | `src/app/api/complaints/export/advanced/route.ts` |
| 530 | `/complaints/metrics/daily` | GET | `src/app/api/complaints/metrics/daily/route.ts` |
| 531 | `/complaints/metrics/roles` | GET | `src/app/api/complaints/metrics/roles/route.ts` |
| 532 | `/complaints/monthly-review` | GET | `src/app/api/complaints/monthly-review/route.ts` |
| 533 | `/complaints/notices` | GET | `src/app/api/complaints/notices/route.ts` |
| 534 | `/complaints` | GET, POST | `src/app/api/complaints/route.ts` |
| 535 | `/complaints/search` | GET | `src/app/api/complaints/search/route.ts` |
| 536 | `/complaints/tags` | GET | `src/app/api/complaints/tags/route.ts` |
| 537 | `/complaints/watchlist` | GET | `src/app/api/complaints/watchlist/route.ts` |
| 538 | `/conduct/events` | GET, POST | `src/app/api/conduct/events/route.ts` |
| 539 | `/conduct/flags/[userId]/clear` | POST | `src/app/api/conduct/flags/[userId]/clear/route.ts` |
| 540 | `/conduct/flags/[userId]` | GET | `src/app/api/conduct/flags/[userId]/route.ts` |
| 541 | `/conduct/flags/[userId]/set` | POST | `src/app/api/conduct/flags/[userId]/set/route.ts` |
| 542 | `/config/catalog` | GET | `src/app/api/config/catalog/route.ts` |
| 543 | `/config/college-info` | GET, PATCH | `src/app/api/config/college-info/route.ts` |
| 544 | `/config/custom-reasons/[id]` | PATCH, DELETE | `src/app/api/config/custom-reasons/[id]/route.ts` |
| 545 | `/config/custom-reasons` | GET, POST | `src/app/api/config/custom-reasons/route.ts` |
| 546 | `/config/emergency-contacts` | POST | `src/app/api/config/emergency-contacts/route.ts` |
| 547 | `/config/exit-reasons` | GET, POST, PATCH, DELETE | `src/app/api/config/exit-reasons/route.ts` |
| 548 | `/config/navigation` | GET, POST, PATCH, DELETE | `src/app/api/config/navigation/route.ts` |
| 549 | `/config/pass-types` | GET, PATCH | `src/app/api/config/pass-types/route.ts` |
| 550 | `/config/roles` | GET, POST, PATCH, DELETE | `src/app/api/config/roles/route.ts` |
| 551 | `/config/student-rules` | GET, POST, PUT | `src/app/api/config/student-rules/route.ts` |
| 552 | `/config/subjects` | GET | `src/app/api/config/subjects/route.ts` |
| 553 | `/confirmations/[id]/decide` | POST | `src/app/api/confirmations/[id]/decide/route.ts` |
| 554 | `/confirmations/me` | GET | `src/app/api/confirmations/me/route.ts` |
| 555 | `/cron/academic-automation` | POST | `src/app/api/cron/academic-automation/route.ts` |
| 556 | `/cron/alerts-eval` | POST | `src/app/api/cron/alerts-eval/route.ts` |
| 557 | `/cron/assignment-due-reminders` | POST | `src/app/api/cron/assignment-due-reminders/route.ts` |
| 558 | `/cron/audit-chain` | POST | `src/app/api/cron/audit-chain/route.ts` |
| 559 | `/cron/audit-rotate` | POST | `src/app/api/cron/audit-rotate/route.ts` |
| 560 | `/cron/birthday-check` | POST | `src/app/api/cron/birthday-check/route.ts` |
| 561 | `/cron/class-confirmation-prompts` | POST | `src/app/api/cron/class-confirmation-prompts/route.ts` |
| 562 | `/cron/class-issue-aggregation` | POST | `src/app/api/cron/class-issue-aggregation/route.ts` |
| 563 | `/cron/class-message-release` | POST | `src/app/api/cron/class-message-release/route.ts` |
| 564 | `/cron/class-reminders` | POST | `src/app/api/cron/class-reminders/route.ts` |
| 565 | `/cron/class-review-prompt` | POST | `src/app/api/cron/class-review-prompt/route.ts` |
| 566 | `/cron/complaint-sla-sweep` | POST | `src/app/api/cron/complaint-sla-sweep/route.ts` |
| 567 | `/cron/complaint-triage` | POST | `src/app/api/cron/complaint-triage/route.ts` |
| 568 | `/cron/dispatch-notifications` | POST | `src/app/api/cron/dispatch-notifications/route.ts` |
| 569 | `/cron/exam-eligibility-manifest` | POST | `src/app/api/cron/exam-eligibility-manifest/route.ts` |
| 570 | `/cron/expire-passes` | POST | `src/app/api/cron/expire-passes/route.ts` |
| 571 | `/cron/face-time-reconcile` | GET | `src/app/api/cron/face-time-reconcile/route.ts` |
| 572 | `/cron/faculty-review` | POST | `src/app/api/cron/faculty-review/route.ts` |
| 573 | `/cron/gate-reconcile` | POST | `src/app/api/cron/gate-reconcile/route.ts` |
| 574 | `/cron/leave-chain` | POST | `src/app/api/cron/leave-chain/route.ts` |
| 575 | `/cron/mess-event-tokens` | POST | `src/app/api/cron/mess-event-tokens/route.ts` |
| 576 | `/cron/mess-finalize` | POST | `src/app/api/cron/mess-finalize/route.ts` |
| 577 | `/cron/mess-no-show-check` | POST | `src/app/api/cron/mess-no-show-check/route.ts` |
| 578 | `/cron/mess-reconcile` | POST | `src/app/api/cron/mess-reconcile/route.ts` |
| 579 | `/cron/mess-reminder` | POST | `src/app/api/cron/mess-reminder/route.ts` |
| 580 | `/cron/mess-review-digest` | POST | `src/app/api/cron/mess-review-digest/route.ts` |
| 581 | `/cron/mess-review-retention` | POST | `src/app/api/cron/mess-review-retention/route.ts` |
| 582 | `/cron/mess-token-cleanup` | POST | `src/app/api/cron/mess-token-cleanup/route.ts` |
| 583 | `/cron/register-open` | POST | `src/app/api/cron/register-open/route.ts` |
| 584 | `/cron/reports` | GET | `src/app/api/cron/reports/route.ts` |
| 585 | `/cron/silence-ticker` | GET | `src/app/api/cron/silence-ticker/route.ts` |
| 586 | `/cron/sla-breach` | POST | `src/app/api/cron/sla-breach/route.ts` |
| 587 | `/dashboard/campus` | GET | `src/app/api/dashboard/campus/route.ts` |
| 588 | `/dashboard/hostel` | GET | `src/app/api/dashboard/hostel/route.ts` |
| 589 | `/delegations/graph` | GET | `src/app/api/delegations/graph/route.ts` |
| 590 | `/departments/[dept]/classes` | GET | `src/app/api/departments/[dept]/classes/route.ts` |
| 591 | `/departments` | GET, POST, PATCH, DELETE | `src/app/api/departments/route.ts` |
| 592 | `/deployment/logs` | GET | `src/app/api/deployment/logs/route.ts` |
| 593 | `/deputy-warden/delegation` | GET | `src/app/api/deputy-warden/delegation/route.ts` |
| 594 | `/dev/contact` | GET, POST | `src/app/api/dev/contact/route.ts` |
| 595 | `/devices` | GET, POST | `src/app/api/devices/route.ts` |
| 596 | `/directory` | GET | `src/app/api/directory/route.ts` |
| 597 | `/disputes` | GET, POST | `src/app/api/disputes/route.ts` |
| 598 | `/docs` | GET | `src/app/api/docs/route.ts` |
| 599 | `/duty-schedule` | GET, POST | `src/app/api/duty-schedule/route.ts` |
| 600 | `/emergency/alerts/[id]/acknowledge` | PATCH | `src/app/api/emergency/alerts/[id]/acknowledge/route.ts` |
| 601 | `/emergency/alerts/[id]/resolve` | PATCH | `src/app/api/emergency/alerts/[id]/resolve/route.ts` |
| 602 | `/emergency/alerts` | GET | `src/app/api/emergency/alerts/route.ts` |
| 603 | `/emergency/sos` | GET, POST | `src/app/api/emergency/sos/route.ts` |
| 604 | `/engagement/achievements/review` | GET | `src/app/api/engagement/achievements/review/route.ts` |
| 605 | `/exam/access` | GET, POST | `src/app/api/exam/access/route.ts` |
| 606 | `/exam/access-exceptions` | GET, POST, PATCH | `src/app/api/exam/access-exceptions/route.ts` |
| 607 | `/exam/candidate-attendance` | GET | `src/app/api/exam/candidate-attendance/route.ts` |
| 608 | `/exam/eligibility-rules` | GET, POST | `src/app/api/exam/eligibility-rules/route.ts` |
| 609 | `/exam/gap-detection` | GET | `src/app/api/exam/gap-detection/route.ts` |
| 610 | `/exam/hall-ticket-eligibility` | GET | `src/app/api/exam/hall-ticket-eligibility/route.ts` |
| 611 | `/exam/hall-tickets/generate` | POST | `src/app/api/exam/hall-tickets/generate/route.ts` |
| 612 | `/exam/results/process` | POST | `src/app/api/exam/results/process/route.ts` |
| 613 | `/exam/results/publish` | POST | `src/app/api/exam/results/publish/route.ts` |
| 614 | `/exam/superintendent` | GET | `src/app/api/exam/superintendent/route.ts` |
| 615 | `/executive/ai/inbox` | GET | `src/app/api/executive/ai/inbox/route.ts` |
| 616 | `/faculty/ai/attendance/execute` | POST | `src/app/api/faculty/ai/attendance/execute/route.ts` |
| 617 | `/faculty/ai/attendance/prepare` | POST | `src/app/api/faculty/ai/attendance/prepare/route.ts` |
| 618 | `/faculty/ai/confirm` | POST | `src/app/api/faculty/ai/confirm/route.ts` |
| 619 | `/faculty/ai/evidence` | POST | `src/app/api/faculty/ai/evidence/route.ts` |
| 620 | `/faculty/ai/intake` | POST | `src/app/api/faculty/ai/intake/route.ts` |
| 621 | `/faculty/ai/marks/execute` | POST | `src/app/api/faculty/ai/marks/execute/route.ts` |
| 622 | `/faculty/ai/marks/prepare` | POST | `src/app/api/faculty/ai/marks/prepare/route.ts` |
| 623 | `/faculty/ai/mission/[missionId]/correction` | POST | `src/app/api/faculty/ai/mission/[missionId]/correction/route.ts` |
| 624 | `/faculty/ai/mission/[missionId]` | GET | `src/app/api/faculty/ai/mission/[missionId]/route.ts` |
| 625 | `/faculty/ai/mission` | GET, POST | `src/app/api/faculty/ai/mission/route.ts` |
| 626 | `/faculty/assignments/[id]/deal-out` | POST | `src/app/api/faculty/assignments/[id]/deal-out/route.ts` |
| 627 | `/faculty/assignments` | GET, POST | `src/app/api/faculty/assignments/route.ts` |
| 628 | `/faculty/attendance/amend` | POST | `src/app/api/faculty/attendance/amend/route.ts` |
| 629 | `/faculty/attendance/confirm` | POST | `src/app/api/faculty/attendance/confirm/route.ts` |
| 630 | `/faculty/attendance/export` | GET | `src/app/api/faculty/attendance/export/route.ts` |
| 631 | `/faculty/attendance/import` | POST | `src/app/api/faculty/attendance/import/route.ts` |
| 632 | `/faculty/attendance/import/template` | GET | `src/app/api/faculty/attendance/import/template/route.ts` |
| 633 | `/faculty/attendance/lock` | POST | `src/app/api/faculty/attendance/lock/route.ts` |
| 634 | `/faculty/attendance/roster/[studentId]` | PATCH | `src/app/api/faculty/attendance/roster/[studentId]/route.ts` |
| 635 | `/faculty/attendance/roster` | GET | `src/app/api/faculty/attendance/roster/route.ts` |
| 636 | `/faculty/attendance` | GET | `src/app/api/faculty/attendance/route.ts` |
| 637 | `/faculty/attendance/session` | GET, POST | `src/app/api/faculty/attendance/session/route.ts` |
| 638 | `/faculty/attendance/student-disputes` | GET | `src/app/api/faculty/attendance/student-disputes/route.ts` |
| 639 | `/faculty/attendance/take` | POST | `src/app/api/faculty/attendance/take/route.ts` |
| 640 | `/faculty/attendance/upcoming` | GET | `src/app/api/faculty/attendance/upcoming/route.ts` |
| 641 | `/faculty/bridge/reply` | POST | `src/app/api/faculty/bridge/reply/route.ts` |
| 642 | `/faculty/class/[id]` | GET, POST | `src/app/api/faculty/class/[id]/route.ts` |
| 643 | `/faculty/evaluations/save` | POST | `src/app/api/faculty/evaluations/save/route.ts` |
| 644 | `/faculty/forms/submit` | POST | `src/app/api/faculty/forms/submit/route.ts` |
| 645 | `/faculty/internal-exam/propose` | GET, POST | `src/app/api/faculty/internal-exam/propose/route.ts` |
| 646 | `/faculty/marks/correct` | POST | `src/app/api/faculty/marks/correct/route.ts` |
| 647 | `/faculty/marks/import` | POST | `src/app/api/faculty/marks/import/route.ts` |
| 648 | `/faculty/marks/publish` | POST | `src/app/api/faculty/marks/publish/route.ts` |
| 649 | `/faculty/marks` | GET, POST | `src/app/api/faculty/marks/route.ts` |
| 650 | `/faculty/marks/submit` | POST | `src/app/api/faculty/marks/submit/route.ts` |
| 651 | `/faculty/materials` | GET, POST | `src/app/api/faculty/materials/route.ts` |
| 652 | `/faculty/mentees/act` | POST | `src/app/api/faculty/mentees/act/route.ts` |
| 653 | `/faculty/mentees` | GET | `src/app/api/faculty/mentees/route.ts` |
| 654 | `/faculty/my-class/[id]` | GET | `src/app/api/faculty/my-class/[id]/route.ts` |
| 655 | `/faculty/my-classes` | GET | `src/app/api/faculty/my-classes/route.ts` |
| 656 | `/faculty/profile` | GET | `src/app/api/faculty/profile/route.ts` |
| 657 | `/faculty/registrations/advise` | POST | `src/app/api/faculty/registrations/advise/route.ts` |
| 658 | `/faculty` | GET | `src/app/api/faculty/route.ts` |
| 659 | `/faculty/state/gatekeeper` | GET | `src/app/api/faculty/state/gatekeeper/route.ts` |
| 660 | `/faculty/state` | GET | `src/app/api/faculty/state/route.ts` |
| 661 | `/faculty/study-materials` | GET, POST | `src/app/api/faculty/study-materials/route.ts` |
| 662 | `/faculty-assignments/[id]` | DELETE | `src/app/api/faculty-assignments/[id]/route.ts` |
| 663 | `/faculty-assignments` | GET, POST | `src/app/api/faculty-assignments/route.ts` |
| 664 | `/faculty-delegations` | GET, POST | `src/app/api/faculty-delegations/route.ts` |
| 665 | `/family/consent` | POST | `src/app/api/family/consent/route.ts` |
| 666 | `/family/export/csv` | GET | `src/app/api/family/export/csv/route.ts` |
| 667 | `/family/harness` | POST | `src/app/api/family/harness/route.ts` |
| 668 | `/family/pay-dues` | POST | `src/app/api/family/pay-dues/route.ts` |
| 669 | `/family/state` | GET | `src/app/api/family/state/route.ts` |
| 670 | `/family/visitor/request` | POST | `src/app/api/family/visitor/request/route.ts` |
| 671 | `/features` | GET | `src/app/api/features/route.ts` |
| 672 | `/feedback` | GET, POST | `src/app/api/feedback/route.ts` |
| 673 | `/forms/submit` | POST | `src/app/api/forms/submit/route.ts` |
| 674 | `/gate/device-push` | POST | `src/app/api/gate/device-push/route.ts` |
| 675 | `/gate/devices` | GET | `src/app/api/gate/devices/route.ts` |
| 676 | `/gate/events` | GET, POST | `src/app/api/gate/events/route.ts` |
| 677 | `/gate/logs` | GET | `src/app/api/gate/logs/route.ts` |
| 678 | `/gate/scan/[id]` | GET, PATCH | `src/app/api/gate/scan/[id]/route.ts` |
| 679 | `/gate/scan/mess` | POST | `src/app/api/gate/scan/mess/route.ts` |
| 680 | `/gate/scan` | POST | `src/app/api/gate/scan/route.ts` |
| 681 | `/gate/stream` | GET | `src/app/api/gate/stream/route.ts` |
| 682 | `/gate/verify-face` | POST | `src/app/api/gate/verify-face/route.ts` |
| 683 | `/gate/verify-leave-chain` | GET | `src/app/api/gate/verify-leave-chain/route.ts` |
| 684 | `/gate/verify-pass` | GET, POST | `src/app/api/gate/verify-pass/route.ts` |
| 685 | `/gate/verify-thumbprint` | POST | `src/app/api/gate/verify-thumbprint/route.ts` |
| 686 | `/gates/[id]` | PATCH, DELETE | `src/app/api/gates/[id]/route.ts` |
| 687 | `/gates` | GET, POST, PATCH, DELETE | `src/app/api/gates/route.ts` |
| 688 | `/gates/schedule/[id]` | PUT, DELETE | `src/app/api/gates/schedule/[id]/route.ts` |
| 689 | `/gates/schedule/current` | GET | `src/app/api/gates/schedule/current/route.ts` |
| 690 | `/gates/schedule` | GET, POST | `src/app/api/gates/schedule/route.ts` |
| 691 | `/governance/actions/[id]/execute` | POST | `src/app/api/governance/actions/[id]/execute/route.ts` |
| 692 | `/governance/actions/[id]/sign` | POST | `src/app/api/governance/actions/[id]/sign/route.ts` |
| 693 | `/governance/actions` | GET, POST | `src/app/api/governance/actions/route.ts` |
| 694 | `/guardian/links/reverify` | POST | `src/app/api/guardian/links/reverify/route.ts` |
| 695 | `/guardian/verify` | POST | `src/app/api/guardian/verify/route.ts` |
| 696 | `/harness` | POST | `src/app/api/harness/route.ts` |
| 697 | `/health/ecosystem` | GET | `src/app/api/health/ecosystem/route.ts` |
| 698 | `/health/public` | GET | `src/app/api/health/public/route.ts` |
| 699 | `/health` | GET | `src/app/api/health/route.ts` |
| 700 | `/hierarchy/relationships/[id]` | PATCH, DELETE | `src/app/api/hierarchy/relationships/[id]/route.ts` |
| 701 | `/hierarchy/relationships` | POST | `src/app/api/hierarchy/relationships/route.ts` |
| 702 | `/hierarchy` | GET | `src/app/api/hierarchy/route.ts` |
| 703 | `/hod/attendance/corrections/[id]/resolve` | POST | `src/app/api/hod/attendance/corrections/[id]/resolve/route.ts` |
| 704 | `/hod/attendance/corrections/[id]` | GET | `src/app/api/hod/attendance/corrections/[id]/route.ts` |
| 705 | `/hod/attendance/corrections` | GET | `src/app/api/hod/attendance/corrections/route.ts` |
| 706 | `/hod/attendance/performance` | GET | `src/app/api/hod/attendance/performance/route.ts` |
| 707 | `/hod/attendance-sessions` | GET | `src/app/api/hod/attendance-sessions/route.ts` |
| 708 | `/hod/class/[id]/set-cr` | POST | `src/app/api/hod/class/[id]/set-cr/route.ts` |
| 709 | `/hod/classes/[id]/attendance` | GET | `src/app/api/hod/classes/[id]/attendance/route.ts` |
| 710 | `/hod/classes` | GET | `src/app/api/hod/classes/route.ts` |
| 711 | `/hod/contents` | GET, POST | `src/app/api/hod/contents/route.ts` |
| 712 | `/hod/dashboard` | GET | `src/app/api/hod/dashboard/route.ts` |
| 713 | `/hod/departments` | GET | `src/app/api/hod/departments/route.ts` |
| 714 | `/hod/exam-review` | GET, POST | `src/app/api/hod/exam-review/route.ts` |
| 715 | `/hod/faculty/[id]/classes` | GET | `src/app/api/hod/faculty/[id]/classes/route.ts` |
| 716 | `/hod/faculty` | GET | `src/app/api/hod/faculty/route.ts` |
| 717 | `/hod/flexible-class/[id]` | PATCH | `src/app/api/hod/flexible-class/[id]/route.ts` |
| 718 | `/hod/leaves` | GET | `src/app/api/hod/leaves/route.ts` |
| 719 | `/hod/os/approvals/1click` | POST | `src/app/api/hod/os/approvals/1click/route.ts` |
| 720 | `/hod/os/bridge/escalate-oie` | POST | `src/app/api/hod/os/bridge/escalate-oie/route.ts` |
| 721 | `/hod/os/bridge/reply` | POST | `src/app/api/hod/os/bridge/reply/route.ts` |
| 722 | `/hod/os/circular/recall` | POST | `src/app/api/hod/os/circular/recall/route.ts` |
| 723 | `/hod/os/courses/action` | POST | `src/app/api/hod/os/courses/action/route.ts` |
| 724 | `/hod/os/forms/submit` | POST | `src/app/api/hod/os/forms/submit/route.ts` |
| 725 | `/hod/os/state` | GET | `src/app/api/hod/os/state/route.ts` |
| 726 | `/hod/preferences/channel` | GET | `src/app/api/hod/preferences/channel/route.ts` |
| 727 | `/hod/preferences` | GET, POST | `src/app/api/hod/preferences/route.ts` |
| 728 | `/hod/pulse` | GET | `src/app/api/hod/pulse/route.ts` |
| 729 | `/hod/registrations/approve` | POST | `src/app/api/hod/registrations/approve/route.ts` |
| 730 | `/hod/retention` | GET | `src/app/api/hod/retention/route.ts` |
| 731 | `/hod/schedule` | GET, POST | `src/app/api/hod/schedule/route.ts` |
| 732 | `/hod/students/attendance` | GET | `src/app/api/hod/students/attendance/route.ts` |
| 733 | `/hod/workforce` | GET | `src/app/api/hod/workforce/route.ts` |
| 734 | `/home/generate` | GET | `src/app/api/home/generate/route.ts` |
| 735 | `/home/live` | GET | `src/app/api/home/live/route.ts` |
| 736 | `/hostel/blocks/[block]/rooms/[room]/assign` | POST | `src/app/api/hostel/blocks/[block]/rooms/[room]/assign/route.ts` |
| 737 | `/hostel/blocks/[block]/rooms` | GET | `src/app/api/hostel/blocks/[block]/rooms/route.ts` |
| 738 | `/hostel/blocks/[block]/students` | GET | `src/app/api/hostel/blocks/[block]/students/route.ts` |
| 739 | `/hostel/blocks` | GET | `src/app/api/hostel/blocks/route.ts` |
| 740 | `/hostel/bridge/reply-or-recall` | POST | `src/app/api/hostel/bridge/reply-or-recall/route.ts` |
| 741 | `/hostel/config/draft-and-lint` | POST | `src/app/api/hostel/config/draft-and-lint/route.ts` |
| 742 | `/hostel/extended-absence-cross-ref` | GET | `src/app/api/hostel/extended-absence-cross-ref/route.ts` |
| 743 | `/hostel/hardware/reconcile` | POST | `src/app/api/hostel/hardware/reconcile/route.ts` |
| 744 | `/hostel/harness` | POST | `src/app/api/hostel/harness/route.ts` |
| 745 | `/hostel/housekeeping` | GET, POST | `src/app/api/hostel/housekeeping/route.ts` |
| 746 | `/hostel/mess/rebate-or-bill` | POST | `src/app/api/hostel/mess/rebate-or-bill/route.ts` |
| 747 | `/hostel/occupancy-heatmap` | GET | `src/app/api/hostel/occupancy-heatmap/route.ts` |
| 748 | `/hostel/passes/action` | POST | `src/app/api/hostel/passes/action/route.ts` |
| 749 | `/hostel/returns-timeline` | GET | `src/app/api/hostel/returns-timeline/route.ts` |
| 750 | `/hostel/room-allotments` | GET, POST | `src/app/api/hostel/room-allotments/route.ts` |
| 751 | `/hostel/state` | GET | `src/app/api/hostel/state/route.ts` |
| 752 | `/hostel/tickets/sla` | GET | `src/app/api/hostel/tickets/sla/route.ts` |
| 753 | `/hostel-manager/housekeeping-tasks` | GET | `src/app/api/hostel-manager/housekeeping-tasks/route.ts` |
| 754 | `/hostel-manager/incidents/[id]/escalate` | POST | `src/app/api/hostel-manager/incidents/[id]/escalate/route.ts` |
| 755 | `/hostel-manager/incidents` | GET, POST | `src/app/api/hostel-manager/incidents/route.ts` |
| 756 | `/hostel-manager/rooms/allot` | POST | `src/app/api/hostel-manager/rooms/allot/route.ts` |
| 757 | `/hostel-manager/summary` | GET | `src/app/api/hostel-manager/summary/route.ts` |
| 758 | `/hostel-roster` | GET | `src/app/api/hostel-roster/route.ts` |
| 759 | `/hostel-structure` | GET, POST | `src/app/api/hostel-structure/route.ts` |
| 760 | `/hub/student` | GET | `src/app/api/hub/student/route.ts` |
| 761 | `/integrations/[id]` | PATCH, DELETE | `src/app/api/integrations/[id]/route.ts` |
| 762 | `/integrations/[id]/sync` | POST | `src/app/api/integrations/[id]/sync/route.ts` |
| 763 | `/integrations/lms/attendance` | POST | `src/app/api/integrations/lms/attendance/route.ts` |
| 764 | `/integrations/lms/configure` | POST | `src/app/api/integrations/lms/configure/route.ts` |
| 765 | `/integrations/lms/status` | GET | `src/app/api/integrations/lms/status/route.ts` |
| 766 | `/integrations/lms/sync` | POST | `src/app/api/integrations/lms/sync/route.ts` |
| 767 | `/integrations/logs` | GET | `src/app/api/integrations/logs/route.ts` |
| 768 | `/integrations` | GET, POST, PUT | `src/app/api/integrations/route.ts` |
| 769 | `/integrations/test` | POST | `src/app/api/integrations/test/route.ts` |
| 770 | `/intelligence/command-center` | GET, POST | `src/app/api/intelligence/command-center/route.ts` |
| 771 | `/live-location/pings` | GET | `src/app/api/live-location/pings/route.ts` |
| 772 | `/live-location/share` | GET | `src/app/api/live-location/share/route.ts` |
| 773 | `/live-location/share-link` | POST | `src/app/api/live-location/share-link/route.ts` |
| 774 | `/live-location/telegram-push` | POST | `src/app/api/live-location/telegram-push/route.ts` |
| 775 | `/lockdown/active` | GET | `src/app/api/lockdown/active/route.ts` |
| 776 | `/mcp` | GET, POST, DELETE | `src/app/api/mcp/route.ts` |
| 777 | `/me/access-log` | GET | `src/app/api/me/access-log/route.ts` |
| 778 | `/me/active-context` | GET, PATCH | `src/app/api/me/active-context/route.ts` |
| 779 | `/me/active-lockdown` | GET | `src/app/api/me/active-lockdown/route.ts` |
| 780 | `/me/consent` | GET, POST | `src/app/api/me/consent/route.ts` |
| 781 | `/me/health` | GET | `src/app/api/me/health/route.ts` |
| 782 | `/me/passes` | GET | `src/app/api/me/passes/route.ts` |
| 783 | `/me/presence` | GET | `src/app/api/me/presence/route.ts` |
| 784 | `/me/scope` | GET | `src/app/api/me/scope/route.ts` |
| 785 | `/me/sessions/[id]/revoke` | POST | `src/app/api/me/sessions/[id]/revoke/route.ts` |
| 786 | `/me/sessions/revoke-others` | POST | `src/app/api/me/sessions/revoke-others/route.ts` |
| 787 | `/me/sessions` | GET | `src/app/api/me/sessions/route.ts` |
| 788 | `/me/workspace` | GET | `src/app/api/me/workspace/route.ts` |
| 789 | `/me/workspaces` | GET | `src/app/api/me/workspaces/route.ts` |
| 790 | `/mess/analytics` | GET | `src/app/api/mess/analytics/route.ts` |
| 791 | `/mess/arrivals` | GET, POST | `src/app/api/mess/arrivals/route.ts` |
| 792 | `/mess/attendance` | GET | `src/app/api/mess/attendance/route.ts` |
| 793 | `/mess/bills` | GET | `src/app/api/mess/bills/route.ts` |
| 794 | `/mess/consumption` | GET | `src/app/api/mess/consumption/route.ts` |
| 795 | `/mess/days/[id]` | PATCH, DELETE | `src/app/api/mess/days/[id]/route.ts` |
| 796 | `/mess/days` | GET, POST | `src/app/api/mess/days/route.ts` |
| 797 | `/mess/default` | GET, PUT | `src/app/api/mess/default/route.ts` |
| 798 | `/mess/events/[id]/token/[tokenId]/regenerate-code` | POST | `src/app/api/mess/events/[id]/token/[tokenId]/regenerate-code/route.ts` |
| 799 | `/mess/events/[id]/token/[tokenId]/unlock` | POST | `src/app/api/mess/events/[id]/token/[tokenId]/unlock/route.ts` |
| 800 | `/mess/events/[id]/tokens` | GET | `src/app/api/mess/events/[id]/tokens/route.ts` |
| 801 | `/mess/history` | GET | `src/app/api/mess/history/route.ts` |
| 802 | `/mess/interest-polls/[id]/close` | POST | `src/app/api/mess/interest-polls/[id]/close/route.ts` |
| 803 | `/mess/interest-polls/[id]/result` | GET | `src/app/api/mess/interest-polls/[id]/result/route.ts` |
| 804 | `/mess/interest-polls/[id]/vote` | POST | `src/app/api/mess/interest-polls/[id]/vote/route.ts` |
| 805 | `/mess/interest-polls` | GET, POST | `src/app/api/mess/interest-polls/route.ts` |
| 806 | `/mess/inventory` | GET | `src/app/api/mess/inventory/route.ts` |
| 807 | `/mess/issues` | GET, POST | `src/app/api/mess/issues/route.ts` |
| 808 | `/mess/live` | GET | `src/app/api/mess/live/route.ts` |
| 809 | `/mess/meal-counts` | GET | `src/app/api/mess/meal-counts/route.ts` |
| 810 | `/mess/meal-tokens/[mealDayId]` | GET | `src/app/api/mess/meal-tokens/[mealDayId]/route.ts` |
| 811 | `/mess/menu/[id]/publish` | POST | `src/app/api/mess/menu/[id]/publish/route.ts` |
| 812 | `/mess/menu/[id]/signoff` | POST | `src/app/api/mess/menu/[id]/signoff/route.ts` |
| 813 | `/mess/menu/catalog` | GET | `src/app/api/mess/menu/catalog/route.ts` |
| 814 | `/mess/menu` | GET | `src/app/api/mess/menu/route.ts` |
| 815 | `/mess/menu-items/[id]/interest` | POST | `src/app/api/mess/menu-items/[id]/interest/route.ts` |
| 816 | `/mess/menu-items/[id]/interest-poll/results` | GET | `src/app/api/mess/menu-items/[id]/interest-poll/results/route.ts` |
| 817 | `/mess/menu-items/[id]/interest-poll` | POST | `src/app/api/mess/menu-items/[id]/interest-poll/route.ts` |
| 818 | `/mess/menu-items/[id]` | PATCH, DELETE | `src/app/api/mess/menu-items/[id]/route.ts` |
| 819 | `/mess/menu-items` | GET, POST | `src/app/api/mess/menu-items/route.ts` |
| 820 | `/mess/menus/[id]/items` | POST | `src/app/api/mess/menus/[id]/items/route.ts` |
| 821 | `/mess/menus` | GET | `src/app/api/mess/menus/route.ts` |
| 822 | `/mess/my-qr` | GET | `src/app/api/mess/my-qr/route.ts` |
| 823 | `/mess/my-token` | GET | `src/app/api/mess/my-token/route.ts` |
| 824 | `/mess/operational-requests` | GET, POST | `src/app/api/mess/operational-requests/route.ts` |
| 825 | `/mess/preference` | GET, POST | `src/app/api/mess/preference/route.ts` |
| 826 | `/mess/reconcile` | GET, POST | `src/app/api/mess/reconcile/route.ts` |
| 827 | `/mess/register` | POST | `src/app/api/mess/register/route.ts` |
| 828 | `/mess/reviews/[id]/reply` | POST | `src/app/api/mess/reviews/[id]/reply/route.ts` |
| 829 | `/mess/reviews/[id]` | PATCH, DELETE | `src/app/api/mess/reviews/[id]/route.ts` |
| 830 | `/mess/reviews/aggregate` | GET | `src/app/api/mess/reviews/aggregate/route.ts` |
| 831 | `/mess/reviews/export` | GET | `src/app/api/mess/reviews/export/route.ts` |
| 832 | `/mess/reviews` | GET, POST | `src/app/api/mess/reviews/route.ts` |
| 833 | `/mess/reviews/summary` | GET | `src/app/api/mess/reviews/summary/route.ts` |
| 834 | `/mess/reviews/today` | GET | `src/app/api/mess/reviews/today/route.ts` |
| 835 | `/mess/reviews/trends` | GET | `src/app/api/mess/reviews/trends/route.ts` |
| 836 | `/mess/revoke` | POST | `src/app/api/mess/revoke/route.ts` |
| 837 | `/mess/serve` | POST | `src/app/api/mess/serve/route.ts` |
| 838 | `/mess/special-events/[id]/interests/counts` | GET | `src/app/api/mess/special-events/[id]/interests/counts/route.ts` |
| 839 | `/mess/special-events/[id]/interests` | POST | `src/app/api/mess/special-events/[id]/interests/route.ts` |
| 840 | `/mess/special-events/[id]` | PATCH | `src/app/api/mess/special-events/[id]/route.ts` |
| 841 | `/mess/special-events/[id]/token/audit` | GET | `src/app/api/mess/special-events/[id]/token/audit/route.ts` |
| 842 | `/mess/special-events/[id]/token/revoke` | POST | `src/app/api/mess/special-events/[id]/token/revoke/route.ts` |
| 843 | `/mess/special-events/[id]/token` | GET | `src/app/api/mess/special-events/[id]/token/route.ts` |
| 844 | `/mess/special-events/[id]/token/verify` | POST | `src/app/api/mess/special-events/[id]/token/verify/route.ts` |
| 845 | `/mess/special-events` | GET, POST | `src/app/api/mess/special-events/route.ts` |
| 846 | `/mess/special-items/[id]/close` | POST | `src/app/api/mess/special-items/[id]/close/route.ts` |
| 847 | `/mess/special-items` | GET, POST | `src/app/api/mess/special-items/route.ts` |
| 848 | `/mess/token/[code]/regenerate` | POST | `src/app/api/mess/token/[code]/regenerate/route.ts` |
| 849 | `/mess/token/[code]/revoke` | POST | `src/app/api/mess/token/[code]/revoke/route.ts` |
| 850 | `/mess/token/[code]` | GET | `src/app/api/mess/token/[code]/route.ts` |
| 851 | `/mess/token/[code]/send-sms` | POST | `src/app/api/mess/token/[code]/send-sms/route.ts` |
| 852 | `/mess/token/bulk-revoke` | POST | `src/app/api/mess/token/bulk-revoke/route.ts` |
| 853 | `/mess/token/verify` | GET | `src/app/api/mess/token/verify/route.ts` |
| 854 | `/mess/tokens/[block]` | GET | `src/app/api/mess/tokens/[block]/route.ts` |
| 855 | `/mess/tokens/anomaly` | GET | `src/app/api/mess/tokens/anomaly/route.ts` |
| 856 | `/mess/tokens/id` | GET | `src/app/api/mess/tokens/id/route.ts` |
| 857 | `/mess/tokens/redeem` | POST | `src/app/api/mess/tokens/redeem/route.ts` |
| 858 | `/mess/violations` | GET, POST | `src/app/api/mess/violations/route.ts` |
| 859 | `/metrics` | GET | `src/app/api/metrics/route.ts` |
| 860 | `/mobile/[...path]` | GET, POST | `src/app/api/mobile/[...path]/route.ts` |
| 861 | `/mobile/history` | GET | `src/app/api/mobile/history/route.ts` |
| 862 | `/mobile/idcard` | GET | `src/app/api/mobile/idcard/route.ts` |
| 863 | `/mobile/login` | POST | `src/app/api/mobile/login/route.ts` |
| 864 | `/mobile/profile` | GET | `src/app/api/mobile/profile/route.ts` |
| 865 | `/movements/csv` | GET | `src/app/api/movements/csv/route.ts` |
| 866 | `/movements/feed` | GET | `src/app/api/movements/feed/route.ts` |
| 867 | `/movements` | GET | `src/app/api/movements/route.ts` |
| 868 | `/muster/[id]/checkin` | POST | `src/app/api/muster/[id]/checkin/route.ts` |
| 869 | `/muster/[id]/close` | POST | `src/app/api/muster/[id]/close/route.ts` |
| 870 | `/muster/active` | GET | `src/app/api/muster/active/route.ts` |
| 871 | `/muster/start` | POST | `src/app/api/muster/start/route.ts` |
| 872 | `/my/pass-notifications` | GET | `src/app/api/my/pass-notifications/route.ts` |
| 873 | `/notifications/[id]` | PATCH, DELETE | `src/app/api/notifications/[id]/route.ts` |
| 874 | `/notifications/preferences` | GET, POST, PUT | `src/app/api/notifications/preferences/route.ts` |
| 875 | `/notifications/read-all` | POST | `src/app/api/notifications/read-all/route.ts` |
| 876 | `/notifications` | GET | `src/app/api/notifications/route.ts` |
| 877 | `/notifications/stream` | GET | `src/app/api/notifications/stream/route.ts` |
| 878 | `/occupancy/current` | GET | `src/app/api/occupancy/current/route.ts` |
| 879 | `/occupancy/history` | GET | `src/app/api/occupancy/history/route.ts` |
| 880 | `/occupancy/presence-matrix` | GET | `src/app/api/occupancy/presence-matrix/route.ts` |
| 881 | `/occupancy/stream` | GET | `src/app/api/occupancy/stream/route.ts` |
| 882 | `/oie/bridge/reply-or-recall` | POST | `src/app/api/oie/bridge/reply-or-recall/route.ts` |
| 883 | `/oie/harness` | POST | `src/app/api/oie/harness/route.ts` |
| 884 | `/oie/queue` | GET | `src/app/api/oie/queue/route.ts` |
| 885 | `/oie/rcrv/process` | POST | `src/app/api/oie/rcrv/process/route.ts` |
| 886 | `/oie/regulations/draft-and-lint` | POST | `src/app/api/oie/regulations/draft-and-lint/route.ts` |
| 887 | `/oie/results/publish-or-hold` | POST | `src/app/api/oie/results/publish-or-hold/route.ts` |
| 888 | `/oie/state` | GET | `src/app/api/oie/state/route.ts` |
| 889 | `/omniroute/usage` | GET | `src/app/api/omniroute/usage/route.ts` |
| 890 | `/onboarding/complete` | POST | `src/app/api/onboarding/complete/route.ts` |
| 891 | `/onboarding/next` | GET | `src/app/api/onboarding/next/route.ts` |
| 892 | `/onboarding/status` | GET | `src/app/api/onboarding/status/route.ts` |
| 893 | `/operator/advanced` | GET, POST | `src/app/api/operator/advanced/route.ts` |
| 894 | `/operator/claim-gate` | POST | `src/app/api/operator/claim-gate/route.ts` |
| 895 | `/operator/emergency-dispatch` | POST | `src/app/api/operator/emergency-dispatch/route.ts` |
| 896 | `/operator/entry-type` | POST | `src/app/api/operator/entry-type/route.ts` |
| 897 | `/operator/gate/device-health` | POST | `src/app/api/operator/gate/device-health/route.ts` |
| 898 | `/operator/kiosk-session` | GET, POST | `src/app/api/operator/kiosk-session/route.ts` |
| 899 | `/operator/last-scan` | GET | `src/app/api/operator/last-scan/route.ts` |
| 900 | `/operator/location` | POST | `src/app/api/operator/location/route.ts` |
| 901 | `/operator/lookup` | GET | `src/app/api/operator/lookup/route.ts` |
| 902 | `/operator/manual-entry` | GET, POST | `src/app/api/operator/manual-entry/route.ts` |
| 903 | `/operator/mode` | GET, POST | `src/app/api/operator/mode/route.ts` |
| 904 | `/operator/my-schedule` | GET | `src/app/api/operator/my-schedule/route.ts` |
| 905 | `/operator/passes/batch-verify` | POST | `src/app/api/operator/passes/batch-verify/route.ts` |
| 906 | `/operator/recent-scans/summary` | GET | `src/app/api/operator/recent-scans/summary/route.ts` |
| 907 | `/operator/register-thumbprint` | POST | `src/app/api/operator/register-thumbprint/route.ts` |
| 908 | `/operator/scans/[id]/category` | PATCH | `src/app/api/operator/scans/[id]/category/route.ts` |
| 909 | `/operator/scans/[id]/edits` | GET | `src/app/api/operator/scans/[id]/edits/route.ts` |
| 910 | `/operator/security-presence` | GET | `src/app/api/operator/security-presence/route.ts` |
| 911 | `/operator/stats/exit-reasons` | GET | `src/app/api/operator/stats/exit-reasons/route.ts` |
| 912 | `/operator/stats` | GET | `src/app/api/operator/stats/route.ts` |
| 913 | `/operator/stats/weekly` | GET | `src/app/api/operator/stats/weekly/route.ts` |
| 914 | `/operator/transactions` | GET | `src/app/api/operator/transactions/route.ts` |
| 915 | `/ops/caretaker/night-roll` | POST | `src/app/api/ops/caretaker/night-roll/route.ts` |
| 916 | `/ops/caretaker/ticket` | POST | `src/app/api/ops/caretaker/ticket/route.ts` |
| 917 | `/ops/harness` | POST | `src/app/api/ops/harness/route.ts` |
| 918 | `/ops/mess/lock-daily-rate` | POST | `src/app/api/ops/mess/lock-daily-rate/route.ts` |
| 919 | `/ops/state` | GET | `src/app/api/ops/state/route.ts` |
| 920 | `/ops/supervisor/dispatch` | POST | `src/app/api/ops/supervisor/dispatch/route.ts` |
| 921 | `/ops/supervisor/verify` | POST | `src/app/api/ops/supervisor/verify/route.ts` |
| 922 | `/ops/worker/task-action` | POST | `src/app/api/ops/worker/task-action/route.ts` |
| 923 | `/org-map` | GET | `src/app/api/org-map/route.ts` |
| 924 | `/parent/child-activity` | GET | `src/app/api/parent/child-activity/route.ts` |
| 925 | `/parent/leave/acknowledge` | POST | `src/app/api/parent/leave/acknowledge/route.ts` |
| 926 | `/parent/now` | GET | `src/app/api/parent/now/route.ts` |
| 927 | `/parent/weekly-digest` | GET | `src/app/api/parent/weekly-digest/route.ts` |
| 928 | `/parents/link` | POST | `src/app/api/parents/link/route.ts` |
| 929 | `/parents/me/children/[childId]/movements` | GET | `src/app/api/parents/me/children/[childId]/movements/route.ts` |
| 930 | `/parents/me/children/[childId]/passes` | GET | `src/app/api/parents/me/children/[childId]/passes/route.ts` |
| 931 | `/parents/me/children` | GET | `src/app/api/parents/me/children/route.ts` |
| 932 | `/parents/me/consent` | POST | `src/app/api/parents/me/consent/route.ts` |
| 933 | `/parents/me` | GET | `src/app/api/parents/me/route.ts` |
| 934 | `/parents` | GET, POST | `src/app/api/parents/route.ts` |
| 935 | `/passes/[passId]/action` | POST | `src/app/api/passes/[passId]/action/route.ts` |
| 936 | `/passes/[passId]/feedback` | POST | `src/app/api/passes/[passId]/feedback/route.ts` |
| 937 | `/passes/[passId]` | GET, PUT | `src/app/api/passes/[passId]/route.ts` |
| 938 | `/passes/[passId]/status` | GET | `src/app/api/passes/[passId]/status/route.ts` |
| 939 | `/passes` | GET, POST | `src/app/api/passes/route.ts` |
| 940 | `/permissions/[ticket]/amend` | POST | `src/app/api/permissions/[ticket]/amend/route.ts` |
| 941 | `/permissions/[ticket]/biometric` | POST | `src/app/api/permissions/[ticket]/biometric/route.ts` |
| 942 | `/permissions/[ticket]/can-act` | GET | `src/app/api/permissions/[ticket]/can-act/route.ts` |
| 943 | `/permissions/[ticket]/comments` | GET, POST | `src/app/api/permissions/[ticket]/comments/route.ts` |
| 944 | `/permissions/[ticket]/document` | GET | `src/app/api/permissions/[ticket]/document/route.ts` |
| 945 | `/permissions/[ticket]/document/verify` | GET | `src/app/api/permissions/[ticket]/document/verify/route.ts` |
| 946 | `/permissions/[ticket]/escalate` | POST | `src/app/api/permissions/[ticket]/escalate/route.ts` |
| 947 | `/permissions/[ticket]/forward` | POST | `src/app/api/permissions/[ticket]/forward/route.ts` |
| 948 | `/permissions/[ticket]/forward-bundle` | POST | `src/app/api/permissions/[ticket]/forward-bundle/route.ts` |
| 949 | `/permissions/[ticket]/qr` | GET | `src/app/api/permissions/[ticket]/qr/route.ts` |
| 950 | `/permissions/[ticket]/revoke` | POST | `src/app/api/permissions/[ticket]/revoke/route.ts` |
| 951 | `/permissions/[ticket]` | GET, PATCH | `src/app/api/permissions/[ticket]/route.ts` |
| 952 | `/permissions/[ticket]/sign` | POST | `src/app/api/permissions/[ticket]/sign/route.ts` |
| 953 | `/permissions/[ticket]/track` | GET | `src/app/api/permissions/[ticket]/track/route.ts` |
| 954 | `/permissions/[ticket]/upload` | POST | `src/app/api/permissions/[ticket]/upload/route.ts` |
| 955 | `/permissions/[ticket]/verify` | GET | `src/app/api/permissions/[ticket]/verify/route.ts` |
| 956 | `/permissions/active` | GET | `src/app/api/permissions/active/route.ts` |
| 957 | `/permissions/approved` | GET | `src/app/api/permissions/approved/route.ts` |
| 958 | `/permissions/bulk` | POST | `src/app/api/permissions/bulk/route.ts` |
| 959 | `/permissions/direct-generate` | POST | `src/app/api/permissions/direct-generate/route.ts` |
| 960 | `/permissions/export` | GET | `src/app/api/permissions/export/route.ts` |
| 961 | `/permissions/my-counts` | GET | `src/app/api/permissions/my-counts/route.ts` |
| 962 | `/permissions/preview` | POST | `src/app/api/permissions/preview/route.ts` |
| 963 | `/permissions` | GET, POST | `src/app/api/permissions/route.ts` |
| 964 | `/persons/[uniqueId]/history/csv` | GET | `src/app/api/persons/[uniqueId]/history/csv/route.ts` |
| 965 | `/persons/[uniqueId]/history` | GET | `src/app/api/persons/[uniqueId]/history/route.ts` |
| 966 | `/persons/[uniqueId]` | GET | `src/app/api/persons/[uniqueId]/route.ts` |
| 967 | `/persons` | GET, POST, PATCH, DELETE | `src/app/api/persons/route.ts` |
| 968 | `/policy/verification-runs` | GET | `src/app/api/policy/verification-runs/route.ts` |
| 969 | `/positions/[id]/occupants` | POST | `src/app/api/positions/[id]/occupants/route.ts` |
| 970 | `/positions/[id]` | GET | `src/app/api/positions/[id]/route.ts` |
| 971 | `/positions` | GET | `src/app/api/positions/route.ts` |
| 972 | `/preferences` | GET, PATCH | `src/app/api/preferences/route.ts` |
| 973 | `/preferences/theme` | GET, PATCH | `src/app/api/preferences/theme/route.ts` |
| 974 | `/presence/list` | GET | `src/app/api/presence/list/route.ts` |
| 975 | `/presence/matrix` | GET | `src/app/api/presence/matrix/route.ts` |
| 976 | `/presence/person/[id]/timeline` | GET | `src/app/api/presence/person/[id]/timeline/route.ts` |
| 977 | `/presence/taxonomy-tree` | GET | `src/app/api/presence/taxonomy-tree/route.ts` |
| 978 | `/presence/uncategorized/[personId]/categorize` | POST | `src/app/api/presence/uncategorized/[personId]/categorize/route.ts` |
| 979 | `/presence/uncategorized` | GET | `src/app/api/presence/uncategorized/route.ts` |
| 980 | `/principal/attention` | GET, POST | `src/app/api/principal/attention/route.ts` |
| 981 | `/principal/audit/[id]` | GET | `src/app/api/principal/audit/[id]/route.ts` |
| 982 | `/principal/audit` | GET | `src/app/api/principal/audit/route.ts` |
| 983 | `/principal/catch-up` | GET | `src/app/api/principal/catch-up/route.ts` |
| 984 | `/principal/class-attendance` | GET | `src/app/api/principal/class-attendance/route.ts` |
| 985 | `/principal/contents` | GET, POST | `src/app/api/principal/contents/route.ts` |
| 986 | `/principal/contents/upload` | POST | `src/app/api/principal/contents/upload/route.ts` |
| 987 | `/principal/dashboard` | GET | `src/app/api/principal/dashboard/route.ts` |
| 988 | `/principal/decisions/[id]` | GET | `src/app/api/principal/decisions/[id]/route.ts` |
| 989 | `/principal/decisions` | GET | `src/app/api/principal/decisions/route.ts` |
| 990 | `/principal/delegations/[id]` | GET | `src/app/api/principal/delegations/[id]/route.ts` |
| 991 | `/principal/delegations` | GET, POST | `src/app/api/principal/delegations/route.ts` |
| 992 | `/principal/digest` | GET | `src/app/api/principal/digest/route.ts` |
| 993 | `/principal/emergency/[id]` | GET | `src/app/api/principal/emergency/[id]/route.ts` |
| 994 | `/principal/emergency` | GET | `src/app/api/principal/emergency/route.ts` |
| 995 | `/principal/escalations/[id]/resolve` | POST | `src/app/api/principal/escalations/[id]/resolve/route.ts` |
| 996 | `/principal/escalations/[id]` | GET | `src/app/api/principal/escalations/[id]/route.ts` |
| 997 | `/principal/escalations` | GET | `src/app/api/principal/escalations/route.ts` |
| 998 | `/principal/governance/analytics` | GET | `src/app/api/principal/governance/analytics/route.ts` |
| 999 | `/principal/governance/case-documents` | GET | `src/app/api/principal/governance/case-documents/route.ts` |
| 1000 | `/principal/harness` | POST | `src/app/api/principal/harness/route.ts` |
| 1001 | `/principal/inbound/[flagId]/respond` | POST | `src/app/api/principal/inbound/[flagId]/respond/route.ts` |
| 1002 | `/principal/inbound` | GET | `src/app/api/principal/inbound/route.ts` |
| 1003 | `/principal/inbox/review` | GET | `src/app/api/principal/inbox/review/route.ts` |
| 1004 | `/principal/operations` | GET | `src/app/api/principal/operations/route.ts` |
| 1005 | `/principal/policy/lint-and-dryrun` | POST | `src/app/api/principal/policy/lint-and-dryrun/route.ts` |
| 1006 | `/principal/policy/publish-or-rollback` | POST | `src/app/api/principal/policy/publish-or-rollback/route.ts` |
| 1007 | `/principal/quorum/sign` | POST | `src/app/api/principal/quorum/sign/route.ts` |
| 1008 | `/principal/retention` | GET | `src/app/api/principal/retention/route.ts` |
| 1009 | `/principal/role-activity` | GET | `src/app/api/principal/role-activity/route.ts` |
| 1010 | `/principal/role-context` | GET | `src/app/api/principal/role-context/route.ts` |
| 1011 | `/principal/rollover/execute` | POST | `src/app/api/principal/rollover/execute/route.ts` |
| 1012 | `/principal/sla-heatmap` | GET | `src/app/api/principal/sla-heatmap/route.ts` |
| 1013 | `/principal/staff/[id]` | GET | `src/app/api/principal/staff/[id]/route.ts` |
| 1014 | `/principal/state` | GET | `src/app/api/principal/state/route.ts` |
| 1015 | `/principal/student-overview/matrix` | GET | `src/app/api/principal/student-overview/matrix/route.ts` |
| 1016 | `/principal/student-overview` | GET | `src/app/api/principal/student-overview/route.ts` |
| 1017 | `/principal/students/[id]/requests` | GET | `src/app/api/principal/students/[id]/requests/route.ts` |
| 1018 | `/principal/students/[id]` | GET | `src/app/api/principal/students/[id]/route.ts` |
| 1019 | `/principal/week-digest` | GET | `src/app/api/principal/week-digest/route.ts` |
| 1020 | `/profile` | GET, PATCH | `src/app/api/profile/route.ts` |
| 1021 | `/profiles/[userId]` | GET | `src/app/api/profiles/[userId]/route.ts` |
| 1022 | `/qr/me/identity` | GET | `src/app/api/qr/me/identity/route.ts` |
| 1023 | `/qr/me/rotating` | GET | `src/app/api/qr/me/rotating/route.ts` |
| 1024 | `/qr/verify` | POST | `src/app/api/qr/verify/route.ts` |
| 1025 | `/question-pool` | GET, POST | `src/app/api/question-pool/route.ts` |
| 1026 | `/reconciliation/anomalies/[id]/action` | POST | `src/app/api/reconciliation/anomalies/[id]/action/route.ts` |
| 1027 | `/reconciliation/anomalies` | GET | `src/app/api/reconciliation/anomalies/route.ts` |
| 1028 | `/records/me` | GET | `src/app/api/records/me/route.ts` |
| 1029 | `/ref/categories` | GET | `src/app/api/ref/categories/route.ts` |
| 1030 | `/registrations/[id]/decision` | POST | `src/app/api/registrations/[id]/decision/route.ts` |
| 1031 | `/registrations/options` | GET | `src/app/api/registrations/options/route.ts` |
| 1032 | `/registrations/submit` | POST | `src/app/api/registrations/submit/route.ts` |
| 1033 | `/regulations/publish/dry-run` | GET, POST | `src/app/api/regulations/publish/dry-run/route.ts` |
| 1034 | `/regulations/publish` | POST | `src/app/api/regulations/publish/route.ts` |
| 1035 | `/resources/categories` | GET, POST, DELETE | `src/app/api/resources/categories/route.ts` |
| 1036 | `/resources/curriculum` | GET, POST, PATCH, DELETE | `src/app/api/resources/curriculum/route.ts` |
| 1037 | `/resources/download` | GET | `src/app/api/resources/download/route.ts` |
| 1038 | `/resources/items` | GET, POST, PATCH, DELETE | `src/app/api/resources/items/route.ts` |
| 1039 | `/resources/items/search` | GET | `src/app/api/resources/items/search/route.ts` |
| 1040 | `/resources/permissions` | GET, POST | `src/app/api/resources/permissions/route.ts` |
| 1041 | `/resources/preview` | GET | `src/app/api/resources/preview/route.ts` |
| 1042 | `/resources/spaces` | GET, POST | `src/app/api/resources/spaces/route.ts` |
| 1043 | `/role-assessments/complete` | POST | `src/app/api/role-assessments/complete/route.ts` |
| 1044 | `/role-assessments/status` | GET | `src/app/api/role-assessments/status/route.ts` |
| 1045 | `/roles-graph` | GET | `src/app/api/roles-graph/route.ts` |
| 1046 | `/rules` | GET, POST | `src/app/api/rules/route.ts` |
| 1047 | `/scans/apply` | POST | `src/app/api/scans/apply/route.ts` |
| 1048 | `/scans/extract` | POST | `src/app/api/scans/extract/route.ts` |
| 1049 | `/schedules/exceptions` | GET, POST | `src/app/api/schedules/exceptions/route.ts` |
| 1050 | `/security/gates/[gateId]/logs` | GET | `src/app/api/security/gates/[gateId]/logs/route.ts` |
| 1051 | `/security/gates/[gateId]/logs.csv` | GET | `src/app/api/security/gates/[gateId]/logs.csv/route.ts` |
| 1052 | `/security/live` | GET | `src/app/api/security/live/route.ts` |
| 1053 | `/security/locations` | GET, POST, PATCH, DELETE | `src/app/api/security/locations/route.ts` |
| 1054 | `/security/notify` | POST | `src/app/api/security/notify/route.ts` |
| 1055 | `/security/ping` | POST | `src/app/api/security/ping/route.ts` |
| 1056 | `/security/posts` | GET, POST, PATCH, DELETE | `src/app/api/security/posts/route.ts` |
| 1057 | `/security/presence-ping` | POST | `src/app/api/security/presence-ping/route.ts` |
| 1058 | `/security/protocols` | GET, POST | `src/app/api/security/protocols/route.ts` |
| 1059 | `/security/shifts/[id]/assignments/[aid]` | PATCH, DELETE | `src/app/api/security/shifts/[id]/assignments/[aid]/route.ts` |
| 1060 | `/security/shifts/[id]/assignments` | GET, POST | `src/app/api/security/shifts/[id]/assignments/route.ts` |
| 1061 | `/security/shifts/[id]/close` | POST | `src/app/api/security/shifts/[id]/close/route.ts` |
| 1062 | `/security/shifts/extra` | POST | `src/app/api/security/shifts/extra/route.ts` |
| 1063 | `/security/shifts/handover/[id]/accept` | POST | `src/app/api/security/shifts/handover/[id]/accept/route.ts` |
| 1064 | `/security/shifts/handover` | GET, POST | `src/app/api/security/shifts/handover/route.ts` |
| 1065 | `/security/shifts/pending-slots` | GET | `src/app/api/security/shifts/pending-slots/route.ts` |
| 1066 | `/security/shifts/publish` | POST | `src/app/api/security/shifts/publish/route.ts` |
| 1067 | `/security/shifts` | GET | `src/app/api/security/shifts/route.ts` |
| 1068 | `/security/shifts/templates` | GET, POST, PATCH | `src/app/api/security/shifts/templates/route.ts` |
| 1069 | `/security/stats` | GET | `src/app/api/security/stats/route.ts` |
| 1070 | `/sessions/[id]/messages` | GET, DELETE | `src/app/api/sessions/[id]/messages/route.ts` |
| 1071 | `/sessions` | GET, POST | `src/app/api/sessions/route.ts` |
| 1072 | `/sos/[id]/cancel` | POST | `src/app/api/sos/[id]/cancel/route.ts` |
| 1073 | `/sos/[id]/dispatch/[did]/accept` | POST | `src/app/api/sos/[id]/dispatch/[did]/accept/route.ts` |
| 1074 | `/sos/[id]/dispatch/[did]/cleared` | POST | `src/app/api/sos/[id]/dispatch/[did]/cleared/route.ts` |
| 1075 | `/sos/[id]/dispatch/[did]/decline` | POST | `src/app/api/sos/[id]/dispatch/[did]/decline/route.ts` |
| 1076 | `/sos/[id]/dispatch/[did]/en_route` | POST | `src/app/api/sos/[id]/dispatch/[did]/en_route/route.ts` |
| 1077 | `/sos/[id]/dispatch/[did]/on_scene` | POST | `src/app/api/sos/[id]/dispatch/[did]/on_scene/route.ts` |
| 1078 | `/sos/[id]/note` | POST | `src/app/api/sos/[id]/note/route.ts` |
| 1079 | `/sos/[id]` | GET | `src/app/api/sos/[id]/route.ts` |
| 1080 | `/sos/me` | GET | `src/app/api/sos/me/route.ts` |
| 1081 | `/sos` | POST | `src/app/api/sos/route.ts` |
| 1082 | `/staff/ai/attendance/execute` | POST | `src/app/api/staff/ai/attendance/execute/route.ts` |
| 1083 | `/staff/ai/attendance/prepare` | POST | `src/app/api/staff/ai/attendance/prepare/route.ts` |
| 1084 | `/staff/ai/confirm` | POST | `src/app/api/staff/ai/confirm/route.ts` |
| 1085 | `/staff/ai/duties/execute` | POST | `src/app/api/staff/ai/duties/execute/route.ts` |
| 1086 | `/staff/ai/duties/prepare` | POST | `src/app/api/staff/ai/duties/prepare/route.ts` |
| 1087 | `/staff/ai/evidence` | POST | `src/app/api/staff/ai/evidence/route.ts` |
| 1088 | `/staff/ai/mission/[missionId]` | GET | `src/app/api/staff/ai/mission/[missionId]/route.ts` |
| 1089 | `/staff/ai/requests/execute` | POST | `src/app/api/staff/ai/requests/execute/route.ts` |
| 1090 | `/staff/ai/requests/prepare` | POST | `src/app/api/staff/ai/requests/prepare/route.ts` |
| 1091 | `/staff/attendance/check-in` | POST | `src/app/api/staff/attendance/check-in/route.ts` |
| 1092 | `/staff/attendance/check-out` | POST | `src/app/api/staff/attendance/check-out/route.ts` |
| 1093 | `/staff/attendance/missed-scan` | POST | `src/app/api/staff/attendance/missed-scan/route.ts` |
| 1094 | `/staff/attendance/movement` | GET | `src/app/api/staff/attendance/movement/route.ts` |
| 1095 | `/staff/attendance` | GET | `src/app/api/staff/attendance/route.ts` |
| 1096 | `/staff/attendance-exceptions` | GET | `src/app/api/staff/attendance-exceptions/route.ts` |
| 1097 | `/staff/attendance-intervals` | GET | `src/app/api/staff/attendance-intervals/route.ts` |
| 1098 | `/staff/circulars/[announcementId]/acknowledge` | POST | `src/app/api/staff/circulars/[announcementId]/acknowledge/route.ts` |
| 1099 | `/staff/circulars` | GET | `src/app/api/staff/circulars/route.ts` |
| 1100 | `/staff/history` | GET | `src/app/api/staff/history/route.ts` |
| 1101 | `/staff/import` | POST | `src/app/api/staff/import/route.ts` |
| 1102 | `/staff/my-day` | GET | `src/app/api/staff/my-day/route.ts` |
| 1103 | `/staff/notifications` | GET, POST | `src/app/api/staff/notifications/route.ts` |
| 1104 | `/staff/profile` | GET, PUT | `src/app/api/staff/profile/route.ts` |
| 1105 | `/staff/register` | GET | `src/app/api/staff/register/route.ts` |
| 1106 | `/staff/requests/[requestId]/action` | POST | `src/app/api/staff/requests/[requestId]/action/route.ts` |
| 1107 | `/staff/requests` | GET, POST | `src/app/api/staff/requests/route.ts` |
| 1108 | `/staff/requests-status` | GET | `src/app/api/staff/requests-status/route.ts` |
| 1109 | `/staff/roster` | GET | `src/app/api/staff/roster/route.ts` |
| 1110 | `/staff/stats` | GET | `src/app/api/staff/stats/route.ts` |
| 1111 | `/staff/tasks/[taskId]/action` | POST | `src/app/api/staff/tasks/[taskId]/action/route.ts` |
| 1112 | `/staff/tasks/[taskId]` | GET | `src/app/api/staff/tasks/[taskId]/route.ts` |
| 1113 | `/staff/tasks/list` | GET | `src/app/api/staff/tasks/list/route.ts` |
| 1114 | `/staff/workplace` | GET, POST | `src/app/api/staff/workplace/route.ts` |
| 1115 | `/status` | GET | `src/app/api/status/route.ts` |
| 1116 | `/student/academic-plan` | GET, POST | `src/app/api/student/academic-plan/route.ts` |
| 1117 | `/student/assignments/[id]/dispute` | POST | `src/app/api/student/assignments/[id]/dispute/route.ts` |
| 1118 | `/student/assignments` | GET | `src/app/api/student/assignments/route.ts` |
| 1119 | `/student/attendance/condonation` | GET, POST | `src/app/api/student/attendance/condonation/route.ts` |
| 1120 | `/student/attendance/dispute` | POST | `src/app/api/student/attendance/dispute/route.ts` |
| 1121 | `/student/attendance/heatmap` | GET | `src/app/api/student/attendance/heatmap/route.ts` |
| 1122 | `/student/attendance/live` | GET, POST | `src/app/api/student/attendance/live/route.ts` |
| 1123 | `/student/attendance/logs` | GET | `src/app/api/student/attendance/logs/route.ts` |
| 1124 | `/student/attendance/overview` | GET | `src/app/api/student/attendance/overview/route.ts` |
| 1125 | `/student/attendance` | GET | `src/app/api/student/attendance/route.ts` |
| 1126 | `/student/attendance/threshold` | GET | `src/app/api/student/attendance/threshold/route.ts` |
| 1127 | `/student/attendance-calendar` | GET | `src/app/api/student/attendance-calendar/route.ts` |
| 1128 | `/student/capabilities` | GET | `src/app/api/student/capabilities/route.ts` |
| 1129 | `/student/class-confirmations/today` | GET | `src/app/api/student/class-confirmations/today/route.ts` |
| 1130 | `/student/curfew-acknowledge` | POST | `src/app/api/student/curfew-acknowledge/route.ts` |
| 1131 | `/student/dashboard` | GET | `src/app/api/student/dashboard/route.ts` |
| 1132 | `/student/emergency-alert` | POST | `src/app/api/student/emergency-alert/route.ts` |
| 1133 | `/student/facility-feedback` | GET, POST | `src/app/api/student/facility-feedback/route.ts` |
| 1134 | `/student/fees` | GET, POST | `src/app/api/student/fees/route.ts` |
| 1135 | `/student/guardian` | GET | `src/app/api/student/guardian/route.ts` |
| 1136 | `/student/guardian-link` | GET, POST | `src/app/api/student/guardian-link/route.ts` |
| 1137 | `/student/identity` | PATCH | `src/app/api/student/identity/route.ts` |
| 1138 | `/student/insights` | GET | `src/app/api/student/insights/route.ts` |
| 1139 | `/student/leave` | GET, POST | `src/app/api/student/leave/route.ts` |
| 1140 | `/student/library` | GET | `src/app/api/student/library/route.ts` |
| 1141 | `/student/marks/dispute` | POST | `src/app/api/student/marks/dispute/route.ts` |
| 1142 | `/student/marks` | GET | `src/app/api/student/marks/route.ts` |
| 1143 | `/student/me/class` | GET | `src/app/api/student/me/class/route.ts` |
| 1144 | `/student/meal-opt-out/[id]` | DELETE | `src/app/api/student/meal-opt-out/[id]/route.ts` |
| 1145 | `/student/meal-opt-out` | GET, POST | `src/app/api/student/meal-opt-out/route.ts` |
| 1146 | `/student/mentor` | GET | `src/app/api/student/mentor/route.ts` |
| 1147 | `/student/mess-bill` | GET | `src/app/api/student/mess-bill/route.ts` |
| 1148 | `/student/next-exam` | GET | `src/app/api/student/next-exam/route.ts` |
| 1149 | `/student/parent-visits` | GET, POST | `src/app/api/student/parent-visits/route.ts` |
| 1150 | `/student/pass-profile` | GET | `src/app/api/student/pass-profile/route.ts` |
| 1151 | `/student/period-feedback` | GET, POST | `src/app/api/student/period-feedback/route.ts` |
| 1152 | `/student/registration` | GET, POST | `src/app/api/student/registration/route.ts` |
| 1153 | `/student/registration/upload` | POST | `src/app/api/student/registration/upload/route.ts` |
| 1154 | `/student/scholarships` | GET | `src/app/api/student/scholarships/route.ts` |
| 1155 | `/student/security-presence` | POST | `src/app/api/student/security-presence/route.ts` |
| 1156 | `/student/session-distribution` | GET | `src/app/api/student/session-distribution/route.ts` |
| 1157 | `/student/session-overview` | GET | `src/app/api/student/session-overview/route.ts` |
| 1158 | `/student/state` | GET | `src/app/api/student/state/route.ts` |
| 1159 | `/student/subject-detail` | GET | `src/app/api/student/subject-detail/route.ts` |
| 1160 | `/student/timetable` | GET | `src/app/api/student/timetable/route.ts` |
| 1161 | `/students/[id]/academic-history` | GET | `src/app/api/students/[id]/academic-history/route.ts` |
| 1162 | `/students/[id]/attendance` | GET | `src/app/api/students/[id]/attendance/route.ts` |
| 1163 | `/students/[id]/history` | GET | `src/app/api/students/[id]/history/route.ts` |
| 1164 | `/students/[id]/movement-stop` | POST | `src/app/api/students/[id]/movement-stop/route.ts` |
| 1165 | `/students/[id]/movements` | GET | `src/app/api/students/[id]/movements/route.ts` |
| 1166 | `/students/[id]/overview` | GET | `src/app/api/students/[id]/overview/route.ts` |
| 1167 | `/students/[id]` | GET, PATCH, DELETE | `src/app/api/students/[id]/route.ts` |
| 1168 | `/students/extended-absence` | GET | `src/app/api/students/extended-absence/route.ts` |
| 1169 | `/students/me/class` | GET | `src/app/api/students/me/class/route.ts` |
| 1170 | `/students/me/guardian` | GET | `src/app/api/students/me/guardian/route.ts` |
| 1171 | `/students/qr-token` | GET | `src/app/api/students/qr-token/route.ts` |
| 1172 | `/students/register` | GET | `src/app/api/students/register/route.ts` |
| 1173 | `/students` | GET | `src/app/api/students/route.ts` |
| 1174 | `/students/stats` | GET | `src/app/api/students/stats/route.ts` |
| 1175 | `/students/weekly-attendance` | GET | `src/app/api/students/weekly-attendance/route.ts` |
| 1176 | `/supervisor/assignees` | GET | `src/app/api/supervisor/assignees/route.ts` |
| 1177 | `/supervisor/assistance` | GET, POST | `src/app/api/supervisor/assistance/route.ts` |
| 1178 | `/supervisor/claim-codes` | GET, POST, DELETE | `src/app/api/supervisor/claim-codes/route.ts` |
| 1179 | `/supervisor/coverage-summary` | GET | `src/app/api/supervisor/coverage-summary/route.ts` |
| 1180 | `/supervisor/curfew` | GET | `src/app/api/supervisor/curfew/route.ts` |
| 1181 | `/supervisor/dashboard` | GET | `src/app/api/supervisor/dashboard/route.ts` |
| 1182 | `/supervisor/escalations` | GET | `src/app/api/supervisor/escalations/route.ts` |
| 1183 | `/supervisor/exceptions` | GET | `src/app/api/supervisor/exceptions/route.ts` |
| 1184 | `/supervisor/feedback` | GET, POST | `src/app/api/supervisor/feedback/route.ts` |
| 1185 | `/supervisor/gate-live` | GET | `src/app/api/supervisor/gate-live/route.ts` |
| 1186 | `/supervisor/gates/devices/replace` | POST | `src/app/api/supervisor/gates/devices/replace/route.ts` |
| 1187 | `/supervisor/gates/events` | GET | `src/app/api/supervisor/gates/events/route.ts` |
| 1188 | `/supervisor/gates/hardware-health` | GET | `src/app/api/supervisor/gates/hardware-health/route.ts` |
| 1189 | `/supervisor/gates/headcount` | GET | `src/app/api/supervisor/gates/headcount/route.ts` |
| 1190 | `/supervisor/guard-posts/audit` | GET | `src/app/api/supervisor/guard-posts/audit/route.ts` |
| 1191 | `/supervisor/guard-posts` | GET, POST, PATCH, DELETE | `src/app/api/supervisor/guard-posts/route.ts` |
| 1192 | `/supervisor/guards/live` | GET | `src/app/api/supervisor/guards/live/route.ts` |
| 1193 | `/supervisor/location-map` | GET | `src/app/api/supervisor/location-map/route.ts` |
| 1194 | `/supervisor/reports/csv` | GET | `src/app/api/supervisor/reports/csv/route.ts` |
| 1195 | `/supervisor/retention` | GET | `src/app/api/supervisor/retention/route.ts` |
| 1196 | `/supervisor/security-presence/history` | GET | `src/app/api/supervisor/security-presence/history/route.ts` |
| 1197 | `/supervisor/shift/handover` | GET, POST | `src/app/api/supervisor/shift/handover/route.ts` |
| 1198 | `/supervisor/shift/history` | GET | `src/app/api/supervisor/shift/history/route.ts` |
| 1199 | `/supervisor/shift/live` | GET | `src/app/api/supervisor/shift/live/route.ts` |
| 1200 | `/supervisor/shift` | GET, POST | `src/app/api/supervisor/shift/route.ts` |
| 1201 | `/supervisor/team/assignments` | GET, POST | `src/app/api/supervisor/team/assignments/route.ts` |
| 1202 | `/supervisor/team/posts` | GET | `src/app/api/supervisor/team/posts/route.ts` |
| 1203 | `/supervisor/team/shifts` | GET | `src/app/api/supervisor/team/shifts/route.ts` |
| 1204 | `/supervisor/team/workers` | GET | `src/app/api/supervisor/team/workers/route.ts` |
| 1205 | `/supervisor/team-roster` | GET | `src/app/api/supervisor/team-roster/route.ts` |
| 1206 | `/supervisor/visitors/overstay` | GET | `src/app/api/supervisor/visitors/overstay/route.ts` |
| 1207 | `/supervisor/visitors/pre-register` | GET, POST | `src/app/api/supervisor/visitors/pre-register/route.ts` |
| 1208 | `/supervisor/visitors/watchlist` | GET, POST | `src/app/api/supervisor/visitors/watchlist/route.ts` |
| 1209 | `/supervisor/workers/[id]` | GET | `src/app/api/supervisor/workers/[id]/route.ts` |
| 1210 | `/supervisor/workers` | GET | `src/app/api/supervisor/workers/route.ts` |
| 1211 | `/support/tickets/[id]/comments` | GET, POST | `src/app/api/support/tickets/[id]/comments/route.ts` |
| 1212 | `/support/tickets/[id]` | PATCH | `src/app/api/support/tickets/[id]/route.ts` |
| 1213 | `/support/tickets` | GET, POST | `src/app/api/support/tickets/route.ts` |
| 1214 | `/sysadmin/actions/[id]/approve` | POST | `src/app/api/sysadmin/actions/[id]/approve/route.ts` |
| 1215 | `/sysadmin/actions/[id]` | PATCH | `src/app/api/sysadmin/actions/[id]/route.ts` |
| 1216 | `/sysadmin/actions` | GET | `src/app/api/sysadmin/actions/route.ts` |
| 1217 | `/sysadmin/adapters/upsert-or-test` | POST | `src/app/api/sysadmin/adapters/upsert-or-test/route.ts` |
| 1218 | `/sysadmin/agent-executions/[id]/cancel` | POST | `src/app/api/sysadmin/agent-executions/[id]/cancel/route.ts` |
| 1219 | `/sysadmin/agent-executions/kill-switch` | GET, POST | `src/app/api/sysadmin/agent-executions/kill-switch/route.ts` |
| 1220 | `/sysadmin/agent-executions/launch` | POST | `src/app/api/sysadmin/agent-executions/launch/route.ts` |
| 1221 | `/sysadmin/agent-executions` | GET | `src/app/api/sysadmin/agent-executions/route.ts` |
| 1222 | `/sysadmin/agent-traces` | GET | `src/app/api/sysadmin/agent-traces/route.ts` |
| 1223 | `/sysadmin/application-health` | GET | `src/app/api/sysadmin/application-health/route.ts` |
| 1224 | `/sysadmin/approvals/two-person` | GET, POST | `src/app/api/sysadmin/approvals/two-person/route.ts` |
| 1225 | `/sysadmin/assignments/[id]/history` | GET | `src/app/api/sysadmin/assignments/[id]/history/route.ts` |
| 1226 | `/sysadmin/assignments/[id]` | PATCH, DELETE | `src/app/api/sysadmin/assignments/[id]/route.ts` |
| 1227 | `/sysadmin/assignments` | GET, POST | `src/app/api/sysadmin/assignments/route.ts` |
| 1228 | `/sysadmin/automation-controls/[id]` | PATCH | `src/app/api/sysadmin/automation-controls/[id]/route.ts` |
| 1229 | `/sysadmin/automation-controls` | GET | `src/app/api/sysadmin/automation-controls/route.ts` |
| 1230 | `/sysadmin/autonomous-cejos` | GET, POST | `src/app/api/sysadmin/autonomous-cejos/route.ts` |
| 1231 | `/sysadmin/autopilot` | GET, POST | `src/app/api/sysadmin/autopilot/route.ts` |
| 1232 | `/sysadmin/autopilot/universityos` | GET | `src/app/api/sysadmin/autopilot/universityos/route.ts` |
| 1233 | `/sysadmin/backup-maintenance-center` | GET, POST | `src/app/api/sysadmin/backup-maintenance-center/route.ts` |
| 1234 | `/sysadmin/backup-repo` | GET, POST | `src/app/api/sysadmin/backup-repo/route.ts` |
| 1235 | `/sysadmin/backup-status` | GET | `src/app/api/sysadmin/backup-status/route.ts` |
| 1236 | `/sysadmin/bot/anomaly` | GET, POST | `src/app/api/sysadmin/bot/anomaly/route.ts` |
| 1237 | `/sysadmin/center` | GET, POST | `src/app/api/sysadmin/center/route.ts` |
| 1238 | `/sysadmin/conduct` | GET | `src/app/api/sysadmin/conduct/route.ts` |
| 1239 | `/sysadmin/database-health` | GET | `src/app/api/sysadmin/database-health/route.ts` |
| 1240 | `/sysadmin/deployments` | GET | `src/app/api/sysadmin/deployments/route.ts` |
| 1241 | `/sysadmin/domains/monthly-review` | GET | `src/app/api/sysadmin/domains/monthly-review/route.ts` |
| 1242 | `/sysadmin/drills/rearm/[id]/approve` | POST | `src/app/api/sysadmin/drills/rearm/[id]/approve/route.ts` |
| 1243 | `/sysadmin/drills/rearm` | GET, POST | `src/app/api/sysadmin/drills/rearm/route.ts` |
| 1244 | `/sysadmin/drills` | GET | `src/app/api/sysadmin/drills/route.ts` |
| 1245 | `/sysadmin/feature-flags` | GET | `src/app/api/sysadmin/feature-flags/route.ts` |
| 1246 | `/sysadmin/forecasts` | GET | `src/app/api/sysadmin/forecasts/route.ts` |
| 1247 | `/sysadmin/form-schemas` | POST | `src/app/api/sysadmin/form-schemas/route.ts` |
| 1248 | `/sysadmin/grafana/embed` | GET | `src/app/api/sysadmin/grafana/embed/route.ts` |
| 1249 | `/sysadmin/grafana/health` | GET | `src/app/api/sysadmin/grafana/health/route.ts` |
| 1250 | `/sysadmin/harness` | POST | `src/app/api/sysadmin/harness/route.ts` |
| 1251 | `/sysadmin/infrastructure` | GET | `src/app/api/sysadmin/infrastructure/route.ts` |
| 1252 | `/sysadmin/intelligence/actions` | POST | `src/app/api/sysadmin/intelligence/actions/route.ts` |
| 1253 | `/sysadmin/intelligence` | GET | `src/app/api/sysadmin/intelligence/route.ts` |
| 1254 | `/sysadmin/logs` | GET | `src/app/api/sysadmin/logs/route.ts` |
| 1255 | `/sysadmin/loki-logs` | GET | `src/app/api/sysadmin/loki-logs/route.ts` |
| 1256 | `/sysadmin/memory-graph` | GET | `src/app/api/sysadmin/memory-graph/route.ts` |
| 1257 | `/sysadmin/mess/overview` | GET | `src/app/api/sysadmin/mess/overview/route.ts` |
| 1258 | `/sysadmin/model-gateway/presets` | GET, POST | `src/app/api/sysadmin/model-gateway/presets/route.ts` |
| 1259 | `/sysadmin/model-gateway/providers` | GET, POST | `src/app/api/sysadmin/model-gateway/providers/route.ts` |
| 1260 | `/sysadmin/modules` | GET | `src/app/api/sysadmin/modules/route.ts` |
| 1261 | `/sysadmin/network` | GET | `src/app/api/sysadmin/network/route.ts` |
| 1262 | `/sysadmin/operations/agent-status` | GET | `src/app/api/sysadmin/operations/agent-status/route.ts` |
| 1263 | `/sysadmin/operations` | POST | `src/app/api/sysadmin/operations/route.ts` |
| 1264 | `/sysadmin/outbox/replay` | POST | `src/app/api/sysadmin/outbox/replay/route.ts` |
| 1265 | `/sysadmin/policy-console/dry-run-verify` | POST | `src/app/api/sysadmin/policy-console/dry-run-verify/route.ts` |
| 1266 | `/sysadmin/policy-console` | GET, POST | `src/app/api/sysadmin/policy-console/route.ts` |
| 1267 | `/sysadmin/quorum/cosign` | POST | `src/app/api/sysadmin/quorum/cosign/route.ts` |
| 1268 | `/sysadmin/recovery` | GET, POST | `src/app/api/sysadmin/recovery/route.ts` |
| 1269 | `/sysadmin/redis` | GET | `src/app/api/sysadmin/redis/route.ts` |
| 1270 | `/sysadmin/redis-worker` | GET | `src/app/api/sysadmin/redis-worker/route.ts` |
| 1271 | `/sysadmin/regulation/clone` | POST | `src/app/api/sysadmin/regulation/clone/route.ts` |
| 1272 | `/sysadmin/regulations/clone` | POST | `src/app/api/sysadmin/regulations/clone/route.ts` |
| 1273 | `/sysadmin/rls/drift` | GET | `src/app/api/sysadmin/rls/drift/route.ts` |
| 1274 | `/sysadmin/runtime/update` | POST | `src/app/api/sysadmin/runtime/update/route.ts` |
| 1275 | `/sysadmin/s5-power-schedule` | GET, POST | `src/app/api/sysadmin/s5-power-schedule/route.ts` |
| 1276 | `/sysadmin/security-posture` | GET | `src/app/api/sysadmin/security-posture/route.ts` |
| 1277 | `/sysadmin/sentinel/incidents` | GET, POST | `src/app/api/sysadmin/sentinel/incidents/route.ts` |
| 1278 | `/sysadmin/sentinel/rules` | GET | `src/app/api/sysadmin/sentinel/rules/route.ts` |
| 1279 | `/sysadmin/sentinel/sweep` | GET | `src/app/api/sysadmin/sentinel/sweep/route.ts` |
| 1280 | `/sysadmin/services` | GET | `src/app/api/sysadmin/services/route.ts` |
| 1281 | `/sysadmin/sso/role-mapping` | GET | `src/app/api/sysadmin/sso/role-mapping/route.ts` |
| 1282 | `/sysadmin/state` | GET | `src/app/api/sysadmin/state/route.ts` |
| 1283 | `/sysadmin/storage-devices` | GET, POST | `src/app/api/sysadmin/storage-devices/route.ts` |
| 1284 | `/sysadmin/topology/execute` | POST | `src/app/api/sysadmin/topology/execute/route.ts` |
| 1285 | `/sysadmin/topology/manage` | POST | `src/app/api/sysadmin/topology/manage/route.ts` |
| 1286 | `/sysadmin/topology` | GET, POST | `src/app/api/sysadmin/topology/route.ts` |
| 1287 | `/sysadmin/usb-discovery` | GET | `src/app/api/sysadmin/usb-discovery/route.ts` |
| 1288 | `/sysadmin/worker-jobs` | GET | `src/app/api/sysadmin/worker-jobs/route.ts` |
| 1289 | `/sysadmin/workspace-presets` | GET, POST | `src/app/api/sysadmin/workspace-presets/route.ts` |
| 1290 | `/system/config` | GET, PATCH | `src/app/api/system/config/route.ts` |
| 1291 | `/teaching-bindings` | GET | `src/app/api/teaching-bindings/route.ts` |
| 1292 | `/telegram/webhook` | POST | `src/app/api/telegram/webhook/route.ts` |
| 1293 | `/tpo/alumni/transition` | POST | `src/app/api/tpo/alumni/transition/route.ts` |
| 1294 | `/tpo/applications/[id]` | GET, POST | `src/app/api/tpo/applications/[id]/route.ts` |
| 1295 | `/tpo/applications/external-open` | POST | `src/app/api/tpo/applications/external-open/route.ts` |
| 1296 | `/tpo/applications` | GET, POST | `src/app/api/tpo/applications/route.ts` |
| 1297 | `/tpo/approve` | POST | `src/app/api/tpo/approve/route.ts` |
| 1298 | `/tpo/audit/events` | GET | `src/app/api/tpo/audit/events/route.ts` |
| 1299 | `/tpo/circular-extractions` | GET, POST | `src/app/api/tpo/circular-extractions/route.ts` |
| 1300 | `/tpo/companies` | GET, POST | `src/app/api/tpo/companies/route.ts` |
| 1301 | `/tpo/dashboard` | GET | `src/app/api/tpo/dashboard/route.ts` |
| 1302 | `/tpo/drives/[id]/documents` | POST | `src/app/api/tpo/drives/[id]/documents/route.ts` |
| 1303 | `/tpo/drives/[id]` | GET, POST | `src/app/api/tpo/drives/[id]/route.ts` |
| 1304 | `/tpo/drives` | GET, POST | `src/app/api/tpo/drives/route.ts` |
| 1305 | `/tpo/eligibility/me` | GET | `src/app/api/tpo/eligibility/me/route.ts` |
| 1306 | `/tpo/eligibility/overrides` | POST | `src/app/api/tpo/eligibility/overrides/route.ts` |
| 1307 | `/tpo/eligibility/run` | POST | `src/app/api/tpo/eligibility/run/route.ts` |
| 1308 | `/tpo/eligibility/run-async` | POST | `src/app/api/tpo/eligibility/run-async/route.ts` |
| 1309 | `/tpo/eligibility/student/[id]` | GET | `src/app/api/tpo/eligibility/student/[id]/route.ts` |
| 1310 | `/tpo/eligibility/students` | GET | `src/app/api/tpo/eligibility/students/route.ts` |
| 1311 | `/tpo/notifications/campaign` | GET, POST | `src/app/api/tpo/notifications/campaign/route.ts` |
| 1312 | `/tpo/notifications/recipients` | GET | `src/app/api/tpo/notifications/recipients/route.ts` |
| 1313 | `/tpo/performance` | GET | `src/app/api/tpo/performance/route.ts` |
| 1314 | `/traits/context` | GET | `src/app/api/traits/context/route.ts` |
| 1315 | `/users/[id]` | PATCH, DELETE | `src/app/api/users/[id]/route.ts` |
| 1316 | `/users/bulk/commit` | POST | `src/app/api/users/bulk/commit/route.ts` |
| 1317 | `/users/bulk` | POST | `src/app/api/users/bulk/route.ts` |
| 1318 | `/users/bulk/validate` | GET, POST | `src/app/api/users/bulk/validate/route.ts` |
| 1319 | `/users/bulk-graduate` | POST | `src/app/api/users/bulk-graduate/route.ts` |
| 1320 | `/users/lookup` | GET | `src/app/api/users/lookup/route.ts` |
| 1321 | `/users/me/export` | GET, POST | `src/app/api/users/me/export/route.ts` |
| 1322 | `/users/me/gate` | PATCH | `src/app/api/users/me/gate/route.ts` |
| 1323 | `/users` | GET, POST, PATCH | `src/app/api/users/route.ts` |
| 1324 | `/v1/identity/audit/events/[id]` | GET | `src/app/api/v1/identity/audit/events/[id]/route.ts` |
| 1325 | `/v1/identity/audit/events` | GET | `src/app/api/v1/identity/audit/events/route.ts` |
| 1326 | `/v1/identity/audit/export` | GET | `src/app/api/v1/identity/audit/export/route.ts` |
| 1327 | `/v1/identity/auth/config` | GET | `src/app/api/v1/identity/auth/config/route.ts` |
| 1328 | `/v1/identity/auth/identity/match` | POST | `src/app/api/v1/identity/auth/identity/match/route.ts` |
| 1329 | `/v1/identity/auth/login/mock` | POST | `src/app/api/v1/identity/auth/login/mock/route.ts` |
| 1330 | `/v1/identity/auth/logout` | POST | `src/app/api/v1/identity/auth/logout/route.ts` |
| 1331 | `/v1/identity/auth/providers` | GET | `src/app/api/v1/identity/auth/providers/route.ts` |
| 1332 | `/v1/identity/auth/session` | GET | `src/app/api/v1/identity/auth/session/route.ts` |
| 1333 | `/v1/identity/auth/sso/google` | GET | `src/app/api/v1/identity/auth/sso/google/route.ts` |
| 1334 | `/v1/identity/auth/sso/keycloak` | GET | `src/app/api/v1/identity/auth/sso/keycloak/route.ts` |
| 1335 | `/v1/identity/dashboard/activity` | GET | `src/app/api/v1/identity/dashboard/activity/route.ts` |
| 1336 | `/v1/identity/dashboard/security` | GET | `src/app/api/v1/identity/dashboard/security/route.ts` |
| 1337 | `/v1/identity/dashboard/summary` | GET | `src/app/api/v1/identity/dashboard/summary/route.ts` |
| 1338 | `/v1/identity/permissions` | GET | `src/app/api/v1/identity/permissions/route.ts` |
| 1339 | `/v1/identity/providers/[id]/disable` | POST | `src/app/api/v1/identity/providers/[id]/disable/route.ts` |
| 1340 | `/v1/identity/providers/[id]/enable` | POST | `src/app/api/v1/identity/providers/[id]/enable/route.ts` |
| 1341 | `/v1/identity/providers/[id]` | GET, PATCH | `src/app/api/v1/identity/providers/[id]/route.ts` |
| 1342 | `/v1/identity/providers/[id]/test-connection` | POST | `src/app/api/v1/identity/providers/[id]/test-connection/route.ts` |
| 1343 | `/v1/identity/providers/[id]/validate` | POST | `src/app/api/v1/identity/providers/[id]/validate/route.ts` |
| 1344 | `/v1/identity/providers` | GET | `src/app/api/v1/identity/providers/route.ts` |
| 1345 | `/v1/identity/provisioning/bulk-update/commit` | POST | `src/app/api/v1/identity/provisioning/bulk-update/commit/route.ts` |
| 1346 | `/v1/identity/provisioning/bulk-update/preview` | POST | `src/app/api/v1/identity/provisioning/bulk-update/preview/route.ts` |
| 1347 | `/v1/identity/provisioning/imports/[id]/errors` | GET | `src/app/api/v1/identity/provisioning/imports/[id]/errors/route.ts` |
| 1348 | `/v1/identity/provisioning/imports/[id]` | GET | `src/app/api/v1/identity/provisioning/imports/[id]/route.ts` |
| 1349 | `/v1/identity/provisioning/imports/commit` | POST | `src/app/api/v1/identity/provisioning/imports/commit/route.ts` |
| 1350 | `/v1/identity/provisioning/imports/preview` | POST | `src/app/api/v1/identity/provisioning/imports/preview/route.ts` |
| 1351 | `/v1/identity/provisioning/imports` | GET | `src/app/api/v1/identity/provisioning/imports/route.ts` |
| 1352 | `/v1/identity/provisioning/imports/validate` | POST | `src/app/api/v1/identity/provisioning/imports/validate/route.ts` |
| 1353 | `/v1/identity/provisioning/sync/commit` | POST | `src/app/api/v1/identity/provisioning/sync/commit/route.ts` |
| 1354 | `/v1/identity/provisioning/sync/preview` | POST | `src/app/api/v1/identity/provisioning/sync/preview/route.ts` |
| 1355 | `/v1/identity/roles/[id]/permissions` | GET, POST, PUT, DELETE | `src/app/api/v1/identity/roles/[id]/permissions/route.ts` |
| 1356 | `/v1/identity/roles/[id]` | GET, PATCH | `src/app/api/v1/identity/roles/[id]/route.ts` |
| 1357 | `/v1/identity/roles/[id]/users` | GET | `src/app/api/v1/identity/roles/[id]/users/route.ts` |
| 1358 | `/v1/identity/roles` | GET, POST | `src/app/api/v1/identity/roles/route.ts` |
| 1359 | `/v1/identity` | GET | `src/app/api/v1/identity/route.ts` |
| 1360 | `/v1/identity/scenarios` | GET | `src/app/api/v1/identity/scenarios/route.ts` |
| 1361 | `/v1/identity/sessions/[id]` | GET, POST | `src/app/api/v1/identity/sessions/[id]/route.ts` |
| 1362 | `/v1/identity/sessions/revoke-all` | POST | `src/app/api/v1/identity/sessions/revoke-all/route.ts` |
| 1363 | `/v1/identity/sessions` | GET | `src/app/api/v1/identity/sessions/route.ts` |
| 1364 | `/v1/identity/settings` | GET | `src/app/api/v1/identity/settings/route.ts` |
| 1365 | `/v1/identity/users/[id]/activate` | POST | `src/app/api/v1/identity/users/[id]/activate/route.ts` |
| 1366 | `/v1/identity/users/[id]/deactivate` | POST | `src/app/api/v1/identity/users/[id]/deactivate/route.ts` |
| 1367 | `/v1/identity/users/[id]/identities/[identityId]` | DELETE | `src/app/api/v1/identity/users/[id]/identities/[identityId]/route.ts` |
| 1368 | `/v1/identity/users/[id]/identities/link` | POST | `src/app/api/v1/identity/users/[id]/identities/link/route.ts` |
| 1369 | `/v1/identity/users/[id]/identities` | GET | `src/app/api/v1/identity/users/[id]/identities/route.ts` |
| 1370 | `/v1/identity/users/[id]/roles/[roleId]` | DELETE | `src/app/api/v1/identity/users/[id]/roles/[roleId]/route.ts` |
| 1371 | `/v1/identity/users/[id]/roles` | GET, POST | `src/app/api/v1/identity/users/[id]/roles/route.ts` |
| 1372 | `/v1/identity/users/[id]` | GET, PATCH | `src/app/api/v1/identity/users/[id]/route.ts` |
| 1373 | `/v1/identity/users/[id]/sessions/revoke` | POST | `src/app/api/v1/identity/users/[id]/sessions/revoke/route.ts` |
| 1374 | `/v1/identity/users/[id]/sessions` | GET | `src/app/api/v1/identity/users/[id]/sessions/route.ts` |
| 1375 | `/v1/identity/users/[id]/suspend` | POST | `src/app/api/v1/identity/users/[id]/suspend/route.ts` |
| 1376 | `/v1/identity/users` | GET, POST | `src/app/api/v1/identity/users/route.ts` |
| 1377 | `/visitor-passes/[passId]/photo` | POST | `src/app/api/visitor-passes/[passId]/photo/route.ts` |
| 1378 | `/visitor-passes/[passId]/scan` | POST | `src/app/api/visitor-passes/[passId]/scan/route.ts` |
| 1379 | `/visitor-passes/photo/[...key]` | GET | `src/app/api/visitor-passes/photo/[...key]/route.ts` |
| 1380 | `/visitor-passes` | GET, POST | `src/app/api/visitor-passes/route.ts` |
| 1381 | `/visitor-passes/tokens` | GET | `src/app/api/visitor-passes/tokens/route.ts` |
| 1382 | `/visitor-passes/validate` | POST | `src/app/api/visitor-passes/validate/route.ts` |
| 1383 | `/visitors/[id]/check-in` | POST | `src/app/api/visitors/[id]/check-in/route.ts` |
| 1384 | `/visitors/[id]/check-out` | POST | `src/app/api/visitors/[id]/check-out/route.ts` |
| 1385 | `/visitors/[id]` | GET | `src/app/api/visitors/[id]/route.ts` |
| 1386 | `/visitors/freeze` | POST | `src/app/api/visitors/freeze/route.ts` |
| 1387 | `/visitors/me/check-in` | POST | `src/app/api/visitors/me/check-in/route.ts` |
| 1388 | `/visitors/me/check-out` | POST | `src/app/api/visitors/me/check-out/route.ts` |
| 1389 | `/visitors/mine` | GET | `src/app/api/visitors/mine/route.ts` |
| 1390 | `/visitors` | GET, POST, PUT | `src/app/api/visitors/route.ts` |
| 1391 | `/voice/interpret` | POST | `src/app/api/voice/interpret/route.ts` |
| 1392 | `/vp/academics` | GET | `src/app/api/vp/academics/route.ts` |
| 1393 | `/vp/bridge` | GET, POST | `src/app/api/vp/bridge/route.ts` |
| 1394 | `/vp/dashboard` | GET | `src/app/api/vp/dashboard/route.ts` |
| 1395 | `/vp/history` | GET | `src/app/api/vp/history/route.ts` |
| 1396 | `/vp/hostel-summary` | GET | `src/app/api/vp/hostel-summary/route.ts` |
| 1397 | `/vp/retention` | GET | `src/app/api/vp/retention/route.ts` |
| 1398 | `/warden/leaves` | GET, POST | `src/app/api/warden/leaves/route.ts` |
| 1399 | `/webhooks/alertmanager` | POST | `src/app/api/webhooks/alertmanager/route.ts` |
| 1400 | `/webhooks/sbicollect` | POST | `src/app/api/webhooks/sbicollect/route.ts` |
| 1401 | `/webhooks/sms` | POST | `src/app/api/webhooks/sms/route.ts` |
| 1402 | `/workers/assignments` | GET, POST | `src/app/api/workers/assignments/route.ts` |
| 1403 | `/workers/attendance` | GET, POST, DELETE | `src/app/api/workers/attendance/route.ts` |
| 1404 | `/workers/my-shift` | GET | `src/app/api/workers/my-shift/route.ts` |
| 1405 | `/workers/my-work` | GET | `src/app/api/workers/my-work/route.ts` |
| 1406 | `/workers/my-work-orders` | GET | `src/app/api/workers/my-work-orders/route.ts` |
| 1407 | `/workers/personal-history` | GET | `src/app/api/workers/personal-history/route.ts` |
| 1408 | `/workers/shifts` | GET | `src/app/api/workers/shifts/route.ts` |
| 1409 | `/workers/types` | GET, POST | `src/app/api/workers/types/route.ts` |
| 1410 | `/ws` | GET | `src/app/api/ws/route.ts` |
