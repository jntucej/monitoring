# CEJOS Endpoint Inventory

Generated: 2026-12-27T07:16:18.052Z
Total endpoints: 1377

| # | Path | Methods | File |
|---|------|---------|------|
| 1 | `/academic/catalogs` | GET, POST, PATCH | `src/app/api/academic/catalogs/route.ts` |
| 2 | `/academic/deadlines` | GET, POST, PATCH | `src/app/api/academic/deadlines/route.ts` |
| 3 | `/academic/promote` | POST | `src/app/api/academic/promote/route.ts` |
| 4 | `/academic/students/[id]/history` | GET, POST | `src/app/api/academic/students/[id]/history/route.ts` |
| 5 | `/academic-automation` | GET, POST | `src/app/api/academic-automation/route.ts` |
| 6 | `/academic-status/pending` | GET, POST | `src/app/api/academic-status/pending/route.ts` |
| 7 | `/academic-status` | GET, POST | `src/app/api/academic-status/route.ts` |
| 8 | `/access-requests/[id]/decide` | POST | `src/app/api/access-requests/[id]/decide/route.ts` |
| 9 | `/access-requests` | GET, POST | `src/app/api/access-requests/route.ts` |
| 10 | `/achievements/[id]/share` | POST | `src/app/api/achievements/[id]/share/route.ts` |
| 11 | `/achievements/award` | POST | `src/app/api/achievements/award/route.ts` |
| 12 | `/achievements/me` | GET | `src/app/api/achievements/me/route.ts` |
| 13 | `/achievements/share/[token]` | GET | `src/app/api/achievements/share/[token]/route.ts` |
| 14 | `/achievements/templates` | GET | `src/app/api/achievements/templates/route.ts` |
| 15 | `/actions` | POST | `src/app/api/actions/route.ts` |
| 16 | `/activity/authority-add` | POST | `src/app/api/activity/authority-add/route.ts` |
| 17 | `/activity/me/[id]/read` | POST | `src/app/api/activity/me/[id]/read/route.ts` |
| 18 | `/activity/me/archive` | POST | `src/app/api/activity/me/archive/route.ts` |
| 19 | `/activity/me` | GET | `src/app/api/activity/me/route.ts` |
| 20 | `/activity/me/summary` | GET | `src/app/api/activity/me/summary/route.ts` |
| 21 | `/admin/academic` | GET | `src/app/api/admin/academic/route.ts` |
| 22 | `/admin/academic-automation` | GET, POST | `src/app/api/admin/academic-automation/route.ts` |
| 23 | `/admin/academic-config/bulk/commit` | POST | `src/app/api/admin/academic-config/bulk/commit/route.ts` |
| 24 | `/admin/academic-config/bulk/validate` | POST | `src/app/api/admin/academic-config/bulk/validate/route.ts` |
| 25 | `/admin/academic-config/template` | GET | `src/app/api/admin/academic-config/template/route.ts` |
| 26 | `/admin/access/overview` | GET | `src/app/api/admin/access/overview/route.ts` |
| 27 | `/admin/achievements/verify` | POST | `src/app/api/admin/achievements/verify/route.ts` |
| 28 | `/admin/actions` | POST | `src/app/api/admin/actions/route.ts` |
| 29 | `/admin/alerts/[id]/actions` | POST | `src/app/api/admin/alerts/[id]/actions/route.ts` |
| 30 | `/admin/alerts/[id]` | GET | `src/app/api/admin/alerts/[id]/route.ts` |
| 31 | `/admin/alerts/overview` | GET | `src/app/api/admin/alerts/overview/route.ts` |
| 32 | `/admin/alerts` | GET, POST | `src/app/api/admin/alerts/route.ts` |
| 33 | `/admin/alerts/rules` | GET, POST, PATCH | `src/app/api/admin/alerts/rules/route.ts` |
| 34 | `/admin/alerts/runbooks/overview` | GET | `src/app/api/admin/alerts/runbooks/overview/route.ts` |
| 35 | `/admin/alerts/safety/overview` | GET | `src/app/api/admin/alerts/safety/overview/route.ts` |
| 36 | `/admin/alerts/stream` | GET | `src/app/api/admin/alerts/stream/route.ts` |
| 37 | `/admin/allocation-windows/[id]/toggle` | PATCH | `src/app/api/admin/allocation-windows/[id]/toggle/route.ts` |
| 38 | `/admin/allocation-windows` | GET | `src/app/api/admin/allocation-windows/route.ts` |
| 39 | `/admin/alumni/overview` | GET | `src/app/api/admin/alumni/overview/route.ts` |
| 40 | `/admin/alumni` | GET, POST | `src/app/api/admin/alumni/route.ts` |
| 41 | `/admin/analytics/alyze` | GET | `src/app/api/admin/analytics/alyze/route.ts` |
| 42 | `/admin/analytics/live` | GET | `src/app/api/admin/analytics/live/route.ts` |
| 43 | `/admin/analytics/report` | GET, POST | `src/app/api/admin/analytics/report/route.ts` |
| 44 | `/admin/analytics` | GET, POST | `src/app/api/admin/analytics/route.ts` |
| 45 | `/admin/analytics/users/engagement` | GET | `src/app/api/admin/analytics/users/engagement/route.ts` |
| 46 | `/admin/analytics/users/inactive` | GET | `src/app/api/admin/analytics/users/inactive/route.ts` |
| 47 | `/admin/analytics/users/trends` | GET | `src/app/api/admin/analytics/users/trends/route.ts` |
| 48 | `/admin/announcements/[id]` | GET, PATCH, DELETE | `src/app/api/admin/announcements/[id]/route.ts` |
| 49 | `/admin/announcements` | GET, POST | `src/app/api/admin/announcements/route.ts` |
| 50 | `/admin/anti-ragging-alert-config` | GET, PATCH | `src/app/api/admin/anti-ragging-alert-config/route.ts` |
| 51 | `/admin/anti-ragging-config` | GET, POST | `src/app/api/admin/anti-ragging-config/route.ts` |
| 52 | `/admin/approval-password-status/[userId]` | GET | `src/app/api/admin/approval-password-status/[userId]/route.ts` |
| 53 | `/admin/assignment-tree` | GET, POST | `src/app/api/admin/assignment-tree/route.ts` |
| 54 | `/admin/attendance/activity` | GET | `src/app/api/admin/attendance/activity/route.ts` |
| 55 | `/admin/attendance/bulk-import` | GET, POST | `src/app/api/admin/attendance/bulk-import/route.ts` |
| 56 | `/admin/attendance/calendar` | GET | `src/app/api/admin/attendance/calendar/route.ts` |
| 57 | `/admin/attendance/roster` | GET | `src/app/api/admin/attendance/roster/route.ts` |
| 58 | `/admin/attendance` | GET, POST | `src/app/api/admin/attendance/route.ts` |
| 59 | `/admin/attendance/summary` | GET | `src/app/api/admin/attendance/summary/route.ts` |
| 60 | `/admin/audit/export` | GET | `src/app/api/admin/audit/export/route.ts` |
| 61 | `/admin/audit` | GET | `src/app/api/admin/audit/route.ts` |
| 62 | `/admin/audit/stats` | GET | `src/app/api/admin/audit/stats/route.ts` |
| 63 | `/admin/audit-logs` | GET | `src/app/api/admin/audit-logs/route.ts` |
| 64 | `/admin/auto-assign/apply` | POST | `src/app/api/admin/auto-assign/apply/route.ts` |
| 65 | `/admin/automation/deployments/overview` | GET | `src/app/api/admin/automation/deployments/overview/route.ts` |
| 66 | `/admin/automation/jobs/overview` | GET | `src/app/api/admin/automation/jobs/overview/route.ts` |
| 67 | `/admin/automation/maintenance/overview` | GET | `src/app/api/admin/automation/maintenance/overview/route.ts` |
| 68 | `/admin/backup` | GET, POST | `src/app/api/admin/backup/route.ts` |
| 69 | `/admin/backup/stats` | GET | `src/app/api/admin/backup/stats/route.ts` |
| 70 | `/admin/backup/verify` | GET, POST | `src/app/api/admin/backup/verify/route.ts` |
| 71 | `/admin/branch-regulation-bindings/[branchCode]/[regulationCode]/window` | PATCH | `src/app/api/admin/branch-regulation-bindings/[branchCode]/[regulationCode]/window/route.ts` |
| 72 | `/admin/branches/[code]/assignment-mode` | PATCH | `src/app/api/admin/branches/[code]/assignment-mode/route.ts` |
| 73 | `/admin/branches` | GET, POST | `src/app/api/admin/branches/route.ts` |
| 74 | `/admin/cases` | GET, POST | `src/app/api/admin/cases/route.ts` |
| 75 | `/admin/categories` | GET | `src/app/api/admin/categories/route.ts` |
| 76 | `/admin/cejos/health/overview` | GET | `src/app/api/admin/cejos/health/overview/route.ts` |
| 77 | `/admin/cejos` | GET | `src/app/api/admin/cejos/route.ts` |
| 78 | `/admin/circulars` | GET, POST | `src/app/api/admin/circulars/route.ts` |
| 79 | `/admin/class-assignments` | GET | `src/app/api/admin/class-assignments/route.ts` |
| 80 | `/admin/class-sections` | POST | `src/app/api/admin/class-sections/route.ts` |
| 81 | `/admin/classes/lifecycle/metrics` | GET | `src/app/api/admin/classes/lifecycle/metrics/route.ts` |
| 82 | `/admin/classes` | GET, POST | `src/app/api/admin/classes/route.ts` |
| 83 | `/admin/complaint-categories/[code]` | PATCH | `src/app/api/admin/complaint-categories/[code]/route.ts` |
| 84 | `/admin/complaint-categories` | GET | `src/app/api/admin/complaint-categories/route.ts` |
| 85 | `/admin/complaints/categories` | GET, POST | `src/app/api/admin/complaints/categories/route.ts` |
| 86 | `/admin/complaints/chains` | GET, POST | `src/app/api/admin/complaints/chains/route.ts` |
| 87 | `/admin/compliance/anonymize` | POST | `src/app/api/admin/compliance/anonymize/route.ts` |
| 88 | `/admin/compliance/export` | POST | `src/app/api/admin/compliance/export/route.ts` |
| 89 | `/admin/compliance/report` | GET | `src/app/api/admin/compliance/report/route.ts` |
| 90 | `/admin/config/roll-formats` | GET, POST, PATCH | `src/app/api/admin/config/roll-formats/route.ts` |
| 91 | `/admin/config/roll-formats/test` | POST | `src/app/api/admin/config/roll-formats/test/route.ts` |
| 92 | `/admin/config-center/overview` | GET | `src/app/api/admin/config-center/overview/route.ts` |
| 93 | `/admin/consent/overrides` | GET, POST | `src/app/api/admin/consent/overrides/route.ts` |
| 94 | `/admin/consent/stats` | GET | `src/app/api/admin/consent/stats/route.ts` |
| 95 | `/admin/curricula/parse-pdf` | POST | `src/app/api/admin/curricula/parse-pdf/route.ts` |
| 96 | `/admin/curricula` | POST | `src/app/api/admin/curricula/route.ts` |
| 97 | `/admin/curriculum/import` | POST | `src/app/api/admin/curriculum/import/route.ts` |
| 98 | `/admin/curriculum` | POST | `src/app/api/admin/curriculum/route.ts` |
| 99 | `/admin/dashboard` | GET | `src/app/api/admin/dashboard/route.ts` |
| 100 | `/admin/data/overview` | GET | `src/app/api/admin/data/overview/route.ts` |
| 101 | `/admin/delegation-rules/[id]` | PATCH, DELETE | `src/app/api/admin/delegation-rules/[id]/route.ts` |
| 102 | `/admin/delegation-rules` | GET, POST | `src/app/api/admin/delegation-rules/route.ts` |
| 103 | `/admin/departments/[id]/hod` | GET, POST | `src/app/api/admin/departments/[id]/hod/route.ts` |
| 104 | `/admin/departments/[id]` | GET | `src/app/api/admin/departments/[id]/route.ts` |
| 105 | `/admin/departments/bulk/commit` | POST | `src/app/api/admin/departments/bulk/commit/route.ts` |
| 106 | `/admin/departments/bulk/validate` | POST | `src/app/api/admin/departments/bulk/validate/route.ts` |
| 107 | `/admin/departments` | GET, POST, PATCH, DELETE | `src/app/api/admin/departments/route.ts` |
| 108 | `/admin/deployments/overview` | GET | `src/app/api/admin/deployments/overview/route.ts` |
| 109 | `/admin/deployments` | POST | `src/app/api/admin/deployments/route.ts` |
| 110 | `/admin/device-settings/[id]` | PATCH | `src/app/api/admin/device-settings/[id]/route.ts` |
| 111 | `/admin/device-settings` | GET | `src/app/api/admin/device-settings/route.ts` |
| 112 | `/admin/digital-twin` | GET | `src/app/api/admin/digital-twin/route.ts` |
| 113 | `/admin/disk-status` | GET | `src/app/api/admin/disk-status/route.ts` |
| 114 | `/admin/equivalency-maps` | GET, POST | `src/app/api/admin/equivalency-maps/route.ts` |
| 115 | `/admin/events/[id]` | GET, PATCH, DELETE | `src/app/api/admin/events/[id]/route.ts` |
| 116 | `/admin/events/ics` | GET | `src/app/api/admin/events/ics/route.ts` |
| 117 | `/admin/events/import` | POST | `src/app/api/admin/events/import/route.ts` |
| 118 | `/admin/events` | GET, POST | `src/app/api/admin/events/route.ts` |
| 119 | `/admin/exam-schedule` | GET, POST, PATCH | `src/app/api/admin/exam-schedule/route.ts` |
| 120 | `/admin/exams/timetable` | GET | `src/app/api/admin/exams/timetable/route.ts` |
| 121 | `/admin/exceptions/[id]/resolve` | POST | `src/app/api/admin/exceptions/[id]/resolve/route.ts` |
| 122 | `/admin/exceptions/[id]` | GET, POST | `src/app/api/admin/exceptions/[id]/route.ts` |
| 123 | `/admin/exceptions` | GET | `src/app/api/admin/exceptions/route.ts` |
| 124 | `/admin/export` | GET, POST | `src/app/api/admin/export/route.ts` |
| 125 | `/admin/faculty-tracking/monthly` | GET | `src/app/api/admin/faculty-tracking/monthly/route.ts` |
| 126 | `/admin/faculty-wirings` | GET, POST, PATCH | `src/app/api/admin/faculty-wirings/route.ts` |
| 127 | `/admin/gate-device-configuration` | GET | `src/app/api/admin/gate-device-configuration/route.ts` |
| 128 | `/admin/gates/[id]/metrics` | GET | `src/app/api/admin/gates/[id]/metrics/route.ts` |
| 129 | `/admin/gates/[id]` | GET, PATCH | `src/app/api/admin/gates/[id]/route.ts` |
| 130 | `/admin/gates/devices/overview` | GET | `src/app/api/admin/gates/devices/overview/route.ts` |
| 131 | `/admin/gates` | GET, POST | `src/app/api/admin/gates/route.ts` |
| 132 | `/admin/gates/schedule` | GET, POST, PATCH | `src/app/api/admin/gates/schedule/route.ts` |
| 133 | `/admin/generic` | GET, POST | `src/app/api/admin/generic/route.ts` |
| 134 | `/admin/governance/audit/overview` | GET | `src/app/api/admin/governance/audit/overview/route.ts` |
| 135 | `/admin/governance/compliance/overview` | GET | `src/app/api/admin/governance/compliance/overview/route.ts` |
| 136 | `/admin/health/full` | GET | `src/app/api/admin/health/full/route.ts` |
| 137 | `/admin/health/overview` | GET | `src/app/api/admin/health/overview/route.ts` |
| 138 | `/admin/health` | GET, POST | `src/app/api/admin/health/route.ts` |
| 139 | `/admin/hod-alerts` | GET, POST | `src/app/api/admin/hod-alerts/route.ts` |
| 140 | `/admin/holidays/bulk/commit` | POST | `src/app/api/admin/holidays/bulk/commit/route.ts` |
| 141 | `/admin/holidays/bulk/validate` | POST | `src/app/api/admin/holidays/bulk/validate/route.ts` |
| 142 | `/admin/holidays` | GET, POST, DELETE | `src/app/api/admin/holidays/route.ts` |
| 143 | `/admin/hostel-tickets` | GET | `src/app/api/admin/hostel-tickets/route.ts` |
| 144 | `/admin/identity/people/overview` | GET | `src/app/api/admin/identity/people/overview/route.ts` |
| 145 | `/admin/imports/staff/commit` | POST | `src/app/api/admin/imports/staff/commit/route.ts` |
| 146 | `/admin/imports/staff/validate` | POST | `src/app/api/admin/imports/staff/validate/route.ts` |
| 147 | `/admin/imports/students/commit` | POST | `src/app/api/admin/imports/students/commit/route.ts` |
| 148 | `/admin/imports/students/validate` | POST | `src/app/api/admin/imports/students/validate/route.ts` |
| 149 | `/admin/institutional-configuration` | GET | `src/app/api/admin/institutional-configuration/route.ts` |
| 150 | `/admin/jobs/[id]` | PATCH | `src/app/api/admin/jobs/[id]/route.ts` |
| 151 | `/admin/jobs/[id]/run` | POST | `src/app/api/admin/jobs/[id]/run/route.ts` |
| 152 | `/admin/jobs/overview` | GET | `src/app/api/admin/jobs/overview/route.ts` |
| 153 | `/admin/jobs` | GET | `src/app/api/admin/jobs/route.ts` |
| 154 | `/admin/kb/documents` | POST | `src/app/api/admin/kb/documents/route.ts` |
| 155 | `/admin/kb` | GET, POST | `src/app/api/admin/kb/route.ts` |
| 156 | `/admin/kiosk` | GET, PATCH | `src/app/api/admin/kiosk/route.ts` |
| 157 | `/admin/ldap/sync` | POST | `src/app/api/admin/ldap/sync/route.ts` |
| 158 | `/admin/lockdown/attempts` | GET | `src/app/api/admin/lockdown/attempts/route.ts` |
| 159 | `/admin/lockdown/drill` | POST | `src/app/api/admin/lockdown/drill/route.ts` |
| 160 | `/admin/lockdown` | GET, POST, PATCH, DELETE | `src/app/api/admin/lockdown/route.ts` |
| 161 | `/admin/lockdown/stream` | GET | `src/app/api/admin/lockdown/stream/route.ts` |
| 162 | `/admin/maintenance/overview` | GET | `src/app/api/admin/maintenance/overview/route.ts` |
| 163 | `/admin/maintenance` | GET, POST, PATCH, DELETE | `src/app/api/admin/maintenance/route.ts` |
| 164 | `/admin/manual-binding/activate` | POST | `src/app/api/admin/manual-binding/activate/route.ts` |
| 165 | `/admin/mentor-groups/auto-assign` | POST | `src/app/api/admin/mentor-groups/auto-assign/route.ts` |
| 166 | `/admin/mentor-groups` | GET, POST, PATCH | `src/app/api/admin/mentor-groups/route.ts` |
| 167 | `/admin/mess/analytics` | GET, POST | `src/app/api/admin/mess/analytics/route.ts` |
| 168 | `/admin/mess/days` | GET, POST | `src/app/api/admin/mess/days/route.ts` |
| 169 | `/admin/mess/items` | GET, POST | `src/app/api/admin/mess/items/route.ts` |
| 170 | `/admin/mess/today` | GET, POST | `src/app/api/admin/mess/today/route.ts` |
| 171 | `/admin/mess-finalize` | POST | `src/app/api/admin/mess-finalize/route.ts` |
| 172 | `/admin/navigation` | GET | `src/app/api/admin/navigation/route.ts` |
| 173 | `/admin/notification-settings` | GET | `src/app/api/admin/notification-settings/route.ts` |
| 174 | `/admin/notifications` | GET, POST, PATCH, DELETE | `src/app/api/admin/notifications/route.ts` |
| 175 | `/admin/occupancy` | GET, POST | `src/app/api/admin/occupancy/route.ts` |
| 176 | `/admin/ops` | GET, POST | `src/app/api/admin/ops/route.ts` |
| 177 | `/admin/overview` | GET | `src/app/api/admin/overview/route.ts` |
| 178 | `/admin/parents` | GET, POST | `src/app/api/admin/parents/route.ts` |
| 179 | `/admin/passes` | GET, POST | `src/app/api/admin/passes/route.ts` |
| 180 | `/admin/people/[id]` | GET | `src/app/api/admin/people/[id]/route.ts` |
| 181 | `/admin/people/overview` | GET | `src/app/api/admin/people/overview/route.ts` |
| 182 | `/admin/permission-policies` | GET | `src/app/api/admin/permission-policies/route.ts` |
| 183 | `/admin/platform/feature-flags/[key]` | PATCH | `src/app/api/admin/platform/feature-flags/[key]/route.ts` |
| 184 | `/admin/platform/feature-flags/overview` | GET | `src/app/api/admin/platform/feature-flags/overview/route.ts` |
| 185 | `/admin/platform/feature-flags` | POST | `src/app/api/admin/platform/feature-flags/route.ts` |
| 186 | `/admin/platform/integrations/overview` | GET | `src/app/api/admin/platform/integrations/overview/route.ts` |
| 187 | `/admin/platform/notifications/overview` | GET | `src/app/api/admin/platform/notifications/overview/route.ts` |
| 188 | `/admin/platform/reasons/overview` | GET | `src/app/api/admin/platform/reasons/overview/route.ts` |
| 189 | `/admin/platform/system/overview` | GET | `src/app/api/admin/platform/system/overview/route.ts` |
| 190 | `/admin/platform/webhooks/overview` | GET | `src/app/api/admin/platform/webhooks/overview/route.ts` |
| 191 | `/admin/presence` | GET | `src/app/api/admin/presence/route.ts` |
| 192 | `/admin/profile/appearance` | GET, POST | `src/app/api/admin/profile/appearance/route.ts` |
| 193 | `/admin/profile/personal` | GET, POST | `src/app/api/admin/profile/personal/route.ts` |
| 194 | `/admin/profile` | GET, POST | `src/app/api/admin/profile/route.ts` |
| 195 | `/admin/profile/security` | GET, POST | `src/app/api/admin/profile/security/route.ts` |
| 196 | `/admin/promotions/overview` | GET | `src/app/api/admin/promotions/overview/route.ts` |
| 197 | `/admin/promotions` | POST | `src/app/api/admin/promotions/route.ts` |
| 198 | `/admin/reference/departments/overview` | GET | `src/app/api/admin/reference/departments/overview/route.ts` |
| 199 | `/admin/reference/hostel-tickets/overview` | GET | `src/app/api/admin/reference/hostel-tickets/overview/route.ts` |
| 200 | `/admin/registrations/verify` | POST | `src/app/api/admin/registrations/verify/route.ts` |
| 201 | `/admin/regulations/clone` | POST | `src/app/api/admin/regulations/clone/route.ts` |
| 202 | `/admin/regulations` | GET | `src/app/api/admin/regulations/route.ts` |
| 203 | `/admin/reports` | GET, POST | `src/app/api/admin/reports/route.ts` |
| 204 | `/admin/retention/run` | POST | `src/app/api/admin/retention/run/route.ts` |
| 205 | `/admin/retention-policies` | GET, PATCH | `src/app/api/admin/retention-policies/route.ts` |
| 206 | `/admin/role-requests/[id]` | PATCH | `src/app/api/admin/role-requests/[id]/route.ts` |
| 207 | `/admin/role-requests` | GET, POST | `src/app/api/admin/role-requests/route.ts` |
| 208 | `/admin/roles/delegate` | GET, POST | `src/app/api/admin/roles/delegate/route.ts` |
| 209 | `/admin/roles` | GET, POST | `src/app/api/admin/roles/route.ts` |
| 210 | `/admin/roster/override` | POST | `src/app/api/admin/roster/override/route.ts` |
| 211 | `/admin/roster/rebalance` | POST | `src/app/api/admin/roster/rebalance/route.ts` |
| 212 | `/admin/rosters/assign` | POST | `src/app/api/admin/rosters/assign/route.ts` |
| 213 | `/admin/rosters` | GET | `src/app/api/admin/rosters/route.ts` |
| 214 | `/admin/safety/overview` | GET | `src/app/api/admin/safety/overview/route.ts` |
| 215 | `/admin/scheduled-jobs` | GET | `src/app/api/admin/scheduled-jobs/route.ts` |
| 216 | `/admin/scheduling/apply` | POST | `src/app/api/admin/scheduling/apply/route.ts` |
| 217 | `/admin/scheduling` | GET, POST | `src/app/api/admin/scheduling/route.ts` |
| 218 | `/admin/scheduling/suggestions` | GET | `src/app/api/admin/scheduling/suggestions/route.ts` |
| 219 | `/admin/security/ip-allowlist` | POST | `src/app/api/admin/security/ip-allowlist/route.ts` |
| 220 | `/admin/security/lockout` | GET, POST | `src/app/api/admin/security/lockout/route.ts` |
| 221 | `/admin/security/password-policy` | GET, PATCH | `src/app/api/admin/security/password-policy/route.ts` |
| 222 | `/admin/security/stats` | GET | `src/app/api/admin/security/stats/route.ts` |
| 223 | `/admin/sessions/[id]` | DELETE | `src/app/api/admin/sessions/[id]/route.ts` |
| 224 | `/admin/sessions/geo` | GET | `src/app/api/admin/sessions/geo/route.ts` |
| 225 | `/admin/sessions/locations` | GET | `src/app/api/admin/sessions/locations/route.ts` |
| 226 | `/admin/sessions/revoke-all` | POST | `src/app/api/admin/sessions/revoke-all/route.ts` |
| 227 | `/admin/sessions` | GET | `src/app/api/admin/sessions/route.ts` |
| 228 | `/admin/settings` | GET, POST, PATCH, DELETE | `src/app/api/admin/settings/route.ts` |
| 229 | `/admin/shifts` | GET, POST, PATCH, DELETE | `src/app/api/admin/shifts/route.ts` |
| 230 | `/admin/sms/compose` | POST | `src/app/api/admin/sms/compose/route.ts` |
| 231 | `/admin/sms/queue/[id]/retry` | POST | `src/app/api/admin/sms/queue/[id]/retry/route.ts` |
| 232 | `/admin/sms/queue/[id]` | GET, DELETE | `src/app/api/admin/sms/queue/[id]/route.ts` |
| 233 | `/admin/sms/queue` | GET | `src/app/api/admin/sms/queue/route.ts` |
| 234 | `/admin/sms/stats` | GET | `src/app/api/admin/sms/stats/route.ts` |
| 235 | `/admin/sms/templates/[code]` | GET, PATCH | `src/app/api/admin/sms/templates/[code]/route.ts` |
| 236 | `/admin/sms/templates` | GET | `src/app/api/admin/sms/templates/route.ts` |
| 237 | `/admin/sso` | GET, PATCH | `src/app/api/admin/sso/route.ts` |
| 238 | `/admin/staff/[id]/escalation` | POST | `src/app/api/admin/staff/[id]/escalation/route.ts` |
| 239 | `/admin/staff/harness` | POST | `src/app/api/admin/staff/harness/route.ts` |
| 240 | `/admin/staff` | GET, POST | `src/app/api/admin/staff/route.ts` |
| 241 | `/admin/staff/state` | GET | `src/app/api/admin/staff/state/route.ts` |
| 242 | `/admin/staff/verify` | POST | `src/app/api/admin/staff/verify/route.ts` |
| 243 | `/admin/staff-tracking/monthly` | GET | `src/app/api/admin/staff-tracking/monthly/route.ts` |
| 244 | `/admin/steward/circulars/issue-or-recall` | POST | `src/app/api/admin/steward/circulars/issue-or-recall/route.ts` |
| 245 | `/admin/steward/delegates/activate` | POST | `src/app/api/admin/steward/delegates/activate/route.ts` |
| 246 | `/admin/steward/drafts/lint-and-submit` | POST | `src/app/api/admin/steward/drafts/lint-and-submit/route.ts` |
| 247 | `/admin/steward/harness` | POST | `src/app/api/admin/steward/harness/route.ts` |
| 248 | `/admin/steward/state` | GET | `src/app/api/admin/steward/state/route.ts` |
| 249 | `/admin/student-representatives/[id]` | DELETE | `src/app/api/admin/student-representatives/[id]/route.ts` |
| 250 | `/admin/student-representatives` | GET, POST | `src/app/api/admin/student-representatives/route.ts` |
| 251 | `/admin/students/import` | GET, POST | `src/app/api/admin/students/import/route.ts` |
| 252 | `/admin/students/ranking` | GET | `src/app/api/admin/students/ranking/route.ts` |
| 253 | `/admin/students` | GET, POST | `src/app/api/admin/students/route.ts` |
| 254 | `/admin/subjects` | GET, POST, PATCH, DELETE | `src/app/api/admin/subjects/route.ts` |
| 255 | `/admin/support/metrics` | GET | `src/app/api/admin/support/metrics/route.ts` |
| 256 | `/admin/support` | GET, POST | `src/app/api/admin/support/route.ts` |
| 257 | `/admin/support/tickets/[id]/comments` | GET, POST | `src/app/api/admin/support/tickets/[id]/comments/route.ts` |
| 258 | `/admin/support/tickets/[id]` | PATCH | `src/app/api/admin/support/tickets/[id]/route.ts` |
| 259 | `/admin/support/tickets` | GET | `src/app/api/admin/support/tickets/route.ts` |
| 260 | `/admin/sustainability/history` | GET | `src/app/api/admin/sustainability/history/route.ts` |
| 261 | `/admin/sustainability` | GET | `src/app/api/admin/sustainability/route.ts` |
| 262 | `/admin/tables` | GET | `src/app/api/admin/tables/route.ts` |
| 263 | `/admin/test` | GET, POST | `src/app/api/admin/test/route.ts` |
| 264 | `/admin/timetable/allocate/[id]` | PATCH | `src/app/api/admin/timetable/allocate/[id]/route.ts` |
| 265 | `/admin/timetable/allocate` | GET, POST | `src/app/api/admin/timetable/allocate/route.ts` |
| 266 | `/admin/timetable/entries/[id]` | PATCH, DELETE | `src/app/api/admin/timetable/entries/[id]/route.ts` |
| 267 | `/admin/timetable/entries` | GET, POST | `src/app/api/admin/timetable/entries/route.ts` |
| 268 | `/admin/timetable/lint` | GET | `src/app/api/admin/timetable/lint/route.ts` |
| 269 | `/admin/timetable/publish` | POST | `src/app/api/admin/timetable/publish/route.ts` |
| 270 | `/admin/timetable/request-change` | POST | `src/app/api/admin/timetable/request-change/route.ts` |
| 271 | `/admin/timetable/template` | GET, POST | `src/app/api/admin/timetable/template/route.ts` |
| 272 | `/admin/timetable-slots` | GET, POST, PATCH | `src/app/api/admin/timetable-slots/route.ts` |
| 273 | `/admin/ueba` | GET, POST | `src/app/api/admin/ueba/route.ts` |
| 274 | `/admin/users/[id]/enrollment-code` | POST | `src/app/api/admin/users/[id]/enrollment-code/route.ts` |
| 275 | `/admin/users/[id]/mobile-enrollment` | POST | `src/app/api/admin/users/[id]/mobile-enrollment/route.ts` |
| 276 | `/admin/users/[id]/reset-password` | POST | `src/app/api/admin/users/[id]/reset-password/route.ts` |
| 277 | `/admin/users/[id]/roles` | GET, POST | `src/app/api/admin/users/[id]/roles/route.ts` |
| 278 | `/admin/users/[id]` | GET, PATCH | `src/app/api/admin/users/[id]/route.ts` |
| 279 | `/admin/users/bulk/commit` | POST | `src/app/api/admin/users/bulk/commit/route.ts` |
| 280 | `/admin/users/bulk/validate` | POST | `src/app/api/admin/users/bulk/validate/route.ts` |
| 281 | `/admin/users/enrollment-codes/[id]` | DELETE | `src/app/api/admin/users/enrollment-codes/[id]/route.ts` |
| 282 | `/admin/users/enrollment-codes` | GET | `src/app/api/admin/users/enrollment-codes/route.ts` |
| 283 | `/admin/users` | GET, POST | `src/app/api/admin/users/route.ts` |
| 284 | `/admin/visitors/[id]` | GET, POST | `src/app/api/admin/visitors/[id]/route.ts` |
| 285 | `/admin/visitors` | GET, POST | `src/app/api/admin/visitors/route.ts` |
| 286 | `/admin/webhooks` | GET, POST, PATCH, DELETE | `src/app/api/admin/webhooks/route.ts` |
| 287 | `/admin/windows/[id]` | PATCH | `src/app/api/admin/windows/[id]/route.ts` |
| 288 | `/admin/worker-shifts/monthly` | GET | `src/app/api/admin/worker-shifts/monthly/route.ts` |
| 289 | `/admin/workers` | GET, POST | `src/app/api/admin/workers/route.ts` |
| 290 | `/admin/workflow-configuration` | GET | `src/app/api/admin/workflow-configuration/route.ts` |
| 291 | `/admin/workforce/attendance` | GET, POST | `src/app/api/admin/workforce/attendance/route.ts` |
| 292 | `/agent/circular-workflow` | POST | `src/app/api/agent/circular-workflow/route.ts` |
| 293 | `/agent/llm-circuit` | GET | `src/app/api/agent/llm-circuit/route.ts` |
| 294 | `/agent/manifests` | GET | `src/app/api/agent/manifests/route.ts` |
| 295 | `/agent/vision` | POST | `src/app/api/agent/vision/route.ts` |
| 296 | `/ai/documents` | POST | `src/app/api/ai/documents/route.ts` |
| 297 | `/alerts/[id]` | GET, PATCH | `src/app/api/alerts/[id]/route.ts` |
| 298 | `/alerts/assign` | POST | `src/app/api/alerts/assign/route.ts` |
| 299 | `/alerts` | GET, POST | `src/app/api/alerts/route.ts` |
| 300 | `/analytics/advanced` | GET | `src/app/api/analytics/advanced/route.ts` |
| 301 | `/analytics/campus` | GET | `src/app/api/analytics/campus/route.ts` |
| 302 | `/analytics/daily` | GET | `src/app/api/analytics/daily/route.ts` |
| 303 | `/analytics/daily-stats` | GET | `src/app/api/analytics/daily-stats/route.ts` |
| 304 | `/analytics/enhanced` | GET | `src/app/api/analytics/enhanced/route.ts` |
| 305 | `/analytics/export` | GET | `src/app/api/analytics/export/route.ts` |
| 306 | `/analytics/occupancy/retrain` | POST | `src/app/api/analytics/occupancy/retrain/route.ts` |
| 307 | `/analytics/occupancy` | GET | `src/app/api/analytics/occupancy/route.ts` |
| 308 | `/analytics/predictions/history` | GET | `src/app/api/analytics/predictions/history/route.ts` |
| 309 | `/analytics/predictions/retrain` | POST | `src/app/api/analytics/predictions/retrain/route.ts` |
| 310 | `/analytics/predictions` | GET | `src/app/api/analytics/predictions/route.ts` |
| 311 | `/analytics/reports/[id]` | DELETE | `src/app/api/analytics/reports/[id]/route.ts` |
| 312 | `/analytics/reports/[id]/run` | POST | `src/app/api/analytics/reports/[id]/run/route.ts` |
| 313 | `/analytics/reports` | GET, POST | `src/app/api/analytics/reports/route.ts` |
| 314 | `/analytics/sustainability/retrain` | POST | `src/app/api/analytics/sustainability/retrain/route.ts` |
| 315 | `/analytics/sustainability` | GET | `src/app/api/analytics/sustainability/route.ts` |
| 316 | `/analytics/traffic/retrain` | POST | `src/app/api/analytics/traffic/retrain/route.ts` |
| 317 | `/analytics/traffic` | GET | `src/app/api/analytics/traffic/route.ts` |
| 318 | `/analytics/visitors` | GET | `src/app/api/analytics/visitors/route.ts` |
| 319 | `/analytics/webhooks/retrain` | POST | `src/app/api/analytics/webhooks/retrain/route.ts` |
| 320 | `/analytics/webhooks` | GET | `src/app/api/analytics/webhooks/route.ts` |
| 321 | `/announcements/[id]/dismiss` | POST | `src/app/api/announcements/[id]/dismiss/route.ts` |
| 322 | `/announcements/[id]/follow` | GET, POST | `src/app/api/announcements/[id]/follow/route.ts` |
| 323 | `/announcements/[id]` | DELETE | `src/app/api/announcements/[id]/route.ts` |
| 324 | `/announcements/active` | GET | `src/app/api/announcements/active/route.ts` |
| 325 | `/anomalies/[id]/action` | POST | `src/app/api/anomalies/[id]/action/route.ts` |
| 326 | `/anomalies/[id]` | GET | `src/app/api/anomalies/[id]/route.ts` |
| 327 | `/anomalies` | GET | `src/app/api/anomalies/route.ts` |
| 328 | `/anti-ragging/cases/[id]` | PATCH | `src/app/api/anti-ragging/cases/[id]/route.ts` |
| 329 | `/anti-ragging/cases` | GET | `src/app/api/anti-ragging/cases/route.ts` |
| 330 | `/anti-ragging/report` | POST | `src/app/api/anti-ragging/report/route.ts` |
| 331 | `/approver/academics-department` | GET, PATCH | `src/app/api/approver/academics-department/route.ts` |
| 332 | `/approver/decision-history` | GET | `src/app/api/approver/decision-history/route.ts` |
| 333 | `/assignments/[assignmentId]/bulk-grade` | POST | `src/app/api/assignments/[assignmentId]/bulk-grade/route.ts` |
| 334 | `/assignments/[assignmentId]/confirm-complete` | POST | `src/app/api/assignments/[assignmentId]/confirm-complete/route.ts` |
| 335 | `/assignments/[assignmentId]/grade/[studentId]` | PATCH | `src/app/api/assignments/[assignmentId]/grade/[studentId]/route.ts` |
| 336 | `/assignments/[assignmentId]/submit` | POST | `src/app/api/assignments/[assignmentId]/submit/route.ts` |
| 337 | `/assignments` | GET, POST | `src/app/api/assignments/route.ts` |
| 338 | `/attachments/storage-status` | GET | `src/app/api/attachments/storage-status/route.ts` |
| 339 | `/attendance/condonation/[id]` | POST | `src/app/api/attendance/condonation/[id]/route.ts` |
| 340 | `/attendance/hierarchy` | GET | `src/app/api/attendance/hierarchy/route.ts` |
| 341 | `/attendance_records` | GET, POST | `src/app/api/attendance_records/route.ts` |
| 342 | `/attention/queue` | GET | `src/app/api/attention/queue/route.ts` |
| 343 | `/attention/timeline` | GET | `src/app/api/attention/timeline/route.ts` |
| 344 | `/audit/photo-capture` | POST | `src/app/api/audit/photo-capture/route.ts` |
| 345 | `/auth/_drill/token-short` | POST | `src/app/api/auth/_drill/token-short/route.ts` |
| 346 | `/auth/approval-password/rotate` | POST | `src/app/api/auth/approval-password/rotate/route.ts` |
| 347 | `/auth/approval-password/set` | POST | `src/app/api/auth/approval-password/set/route.ts` |
| 348 | `/auth/bootstrap` | GET, POST | `src/app/api/auth/bootstrap/route.ts` |
| 349 | `/auth/change-password` | POST | `src/app/api/auth/change-password/route.ts` |
| 350 | `/auth/heartbeat` | POST | `src/app/api/auth/heartbeat/route.ts` |
| 351 | `/auth/lock` | POST | `src/app/api/auth/lock/route.ts` |
| 352 | `/auth/login` | POST | `src/app/api/auth/login/route.ts` |
| 353 | `/auth/logout` | POST | `src/app/api/auth/logout/route.ts` |
| 354 | `/auth/logout-all` | POST | `src/app/api/auth/logout-all/route.ts` |
| 355 | `/auth/passkeys/authenticate/options` | POST | `src/app/api/auth/passkeys/authenticate/options/route.ts` |
| 356 | `/auth/passkeys/authenticate/verify` | POST | `src/app/api/auth/passkeys/authenticate/verify/route.ts` |
| 357 | `/auth/passkeys/register/options` | POST | `src/app/api/auth/passkeys/register/options/route.ts` |
| 358 | `/auth/passkeys/register/verify` | POST | `src/app/api/auth/passkeys/register/verify/route.ts` |
| 359 | `/auth/refresh` | POST | `src/app/api/auth/refresh/route.ts` |
| 360 | `/auth/reset-password` | POST | `src/app/api/auth/reset-password/route.ts` |
| 361 | `/auth/session` | GET | `src/app/api/auth/session/route.ts` |
| 362 | `/auth/sso` | GET | `src/app/api/auth/sso/route.ts` |
| 363 | `/auth/step-up` | POST | `src/app/api/auth/step-up/route.ts` |
| 364 | `/autopilot/waves` | GET | `src/app/api/autopilot/waves/route.ts` |
| 365 | `/bot/chat` | POST | `src/app/api/bot/chat/route.ts` |
| 366 | `/bot/feedback` | POST | `src/app/api/bot/feedback/route.ts` |
| 367 | `/bot/session/current` | GET | `src/app/api/bot/session/current/route.ts` |
| 368 | `/bot/stream` | GET | `src/app/api/bot/stream/route.ts` |
| 369 | `/bot/telegram-onboard-sweep` | POST | `src/app/api/bot/telegram-onboard-sweep/route.ts` |
| 370 | `/bot/telegram-sync` | GET, POST | `src/app/api/bot/telegram-sync/route.ts` |
| 371 | `/bot/telegram-verify` | POST | `src/app/api/bot/telegram-verify/route.ts` |
| 372 | `/brand/logo` | GET | `src/app/api/brand/logo/route.ts` |
| 373 | `/calendar/me` | GET | `src/app/api/calendar/me/route.ts` |
| 374 | `/calendar/today` | GET | `src/app/api/calendar/today/route.ts` |
| 375 | `/campus/achievements` | GET | `src/app/api/campus/achievements/route.ts` |
| 376 | `/campus/assistant` | POST | `src/app/api/campus/assistant/route.ts` |
| 377 | `/campus/communities/[id]/join` | POST | `src/app/api/campus/communities/[id]/join/route.ts` |
| 378 | `/campus/communities/[id]/leave` | POST | `src/app/api/campus/communities/[id]/leave/route.ts` |
| 379 | `/campus/communities/[id]/moderate` | POST | `src/app/api/campus/communities/[id]/moderate/route.ts` |
| 380 | `/campus/communities/[id]/posts` | GET, POST | `src/app/api/campus/communities/[id]/posts/route.ts` |
| 381 | `/campus/communities/[id]/report` | POST | `src/app/api/campus/communities/[id]/report/route.ts` |
| 382 | `/campus/communities/[id]` | GET | `src/app/api/campus/communities/[id]/route.ts` |
| 383 | `/campus/communities` | GET, POST | `src/app/api/campus/communities/route.ts` |
| 384 | `/campus/events/[id]/attend` | POST | `src/app/api/campus/events/[id]/attend/route.ts` |
| 385 | `/campus/events/[id]/feedback` | POST | `src/app/api/campus/events/[id]/feedback/route.ts` |
| 386 | `/campus/events/[id]/register` | POST | `src/app/api/campus/events/[id]/register/route.ts` |
| 387 | `/campus/events/[id]` | GET | `src/app/api/campus/events/[id]/route.ts` |
| 388 | `/campus/events/me/registrations` | GET | `src/app/api/campus/events/me/registrations/route.ts` |
| 389 | `/campus/events` | GET | `src/app/api/campus/events/route.ts` |
| 390 | `/campus/feed` | GET | `src/app/api/campus/feed/route.ts` |
| 391 | `/campus/goals/[id]/complete` | POST | `src/app/api/campus/goals/[id]/complete/route.ts` |
| 392 | `/campus/goals` | GET, POST | `src/app/api/campus/goals/route.ts` |
| 393 | `/campus/me` | GET | `src/app/api/campus/me/route.ts` |
| 394 | `/campus/recap` | GET | `src/app/api/campus/recap/route.ts` |
| 395 | `/campus-boundary` | GET | `src/app/api/campus-boundary/route.ts` |
| 396 | `/campus-extra/analytics` | GET | `src/app/api/campus-extra/analytics/route.ts` |
| 397 | `/campus-extra/calendar` | GET, POST | `src/app/api/campus-extra/calendar/route.ts` |
| 398 | `/campus-extra/feedback` | GET, POST | `src/app/api/campus-extra/feedback/route.ts` |
| 399 | `/campus-extra/handover` | GET, POST | `src/app/api/campus-extra/handover/route.ts` |
| 400 | `/campus-extra/knowledge` | GET, POST | `src/app/api/campus-extra/knowledge/route.ts` |
| 401 | `/campus-extra/portfolio` | GET | `src/app/api/campus-extra/portfolio/route.ts` |
| 402 | `/campus-extra/saved-views` | GET, POST, DELETE | `src/app/api/campus-extra/saved-views/route.ts` |
| 403 | `/campus-extra/task-drafts` | GET, POST, DELETE | `src/app/api/campus-extra/task-drafts/route.ts` |
| 404 | `/campus-feed/[id]/dismiss` | POST | `src/app/api/campus-feed/[id]/dismiss/route.ts` |
| 405 | `/campus-feed/[id]/seen` | POST | `src/app/api/campus-feed/[id]/seen/route.ts` |
| 406 | `/campus-feed/drafts/[id]/publish` | POST | `src/app/api/campus-feed/drafts/[id]/publish/route.ts` |
| 407 | `/campus-feed/ingest-pdf` | POST | `src/app/api/campus-feed/ingest-pdf/route.ts` |
| 408 | `/campus-feed/me` | GET | `src/app/api/campus-feed/me/route.ts` |
| 409 | `/campus-feed/me/summary` | GET | `src/app/api/campus-feed/me/summary/route.ts` |
| 410 | `/caretaker/maintenance` | GET | `src/app/api/caretaker/maintenance/route.ts` |
| 411 | `/caretaker/mess/check-on` | POST | `src/app/api/caretaker/mess/check-on/route.ts` |
| 412 | `/caretaker/mess/presence` | GET, POST | `src/app/api/caretaker/mess/presence/route.ts` |
| 413 | `/caretaker/mess/report` | POST | `src/app/api/caretaker/mess/report/route.ts` |
| 414 | `/caretaker/mess` | GET | `src/app/api/caretaker/mess/route.ts` |
| 415 | `/caretaker/students` | GET | `src/app/api/caretaker/students/route.ts` |
| 416 | `/caretaker/summary` | GET | `src/app/api/caretaker/summary/route.ts` |
| 417 | `/cases/[id]/documents` | GET, POST | `src/app/api/cases/[id]/documents/route.ts` |
| 418 | `/cases/[id]` | GET, POST | `src/app/api/cases/[id]/route.ts` |
| 419 | `/cases` | GET, POST | `src/app/api/cases/route.ts` |
| 420 | `/cejos/heartbeats` | GET | `src/app/api/cejos/heartbeats/route.ts` |
| 421 | `/chat/announcements/dispatch` | POST | `src/app/api/chat/announcements/dispatch/route.ts` |
| 422 | `/chat/announcements/prepare` | POST | `src/app/api/chat/announcements/prepare/route.ts` |
| 423 | `/chat/capabilities` | GET | `src/app/api/chat/capabilities/route.ts` |
| 424 | `/chat/doubts/[doubtId]/reply` | POST | `src/app/api/chat/doubts/[doubtId]/reply/route.ts` |
| 425 | `/chat/doubts/[doubtId]` | POST | `src/app/api/chat/doubts/[doubtId]/route/route.ts` |
| 426 | `/chat/groups/[groupId]/doubts` | GET, POST | `src/app/api/chat/groups/[groupId]/doubts/route.ts` |
| 427 | `/chat/groups/[groupId]/members` | GET | `src/app/api/chat/groups/[groupId]/members/route.ts` |
| 428 | `/chat/groups/[groupId]/messages` | GET, POST | `src/app/api/chat/groups/[groupId]/messages/route.ts` |
| 429 | `/chat/groups/[groupId]/notifications` | GET, PATCH | `src/app/api/chat/groups/[groupId]/notifications/route.ts` |
| 430 | `/chat/groups/[groupId]/settings` | PATCH | `src/app/api/chat/groups/[groupId]/settings/route.ts` |
| 431 | `/chat/groups/[groupId]/stream` | GET | `src/app/api/chat/groups/[groupId]/stream/route.ts` |
| 432 | `/chat/groups` | GET, POST | `src/app/api/chat/groups/route.ts` |
| 433 | `/chat/knowledge` | GET, POST | `src/app/api/chat/knowledge/route.ts` |
| 434 | `/chat/messages/[messageId]/noted` | POST | `src/app/api/chat/messages/[messageId]/noted/route.ts` |
| 435 | `/chat/messages/[messageId]/reactions` | POST | `src/app/api/chat/messages/[messageId]/reactions/route.ts` |
| 436 | `/chat/messages/[messageId]/recall` | POST | `src/app/api/chat/messages/[messageId]/recall/route.ts` |
| 437 | `/chat/messages/[messageId]/redact` | POST | `src/app/api/chat/messages/[messageId]/redact/route.ts` |
| 438 | `/circulars/[id]/compliance` | GET | `src/app/api/circulars/[id]/compliance/route.ts` |
| 439 | `/circulars/[id]/decide` | POST | `src/app/api/circulars/[id]/decide/route.ts` |
| 440 | `/circulars/[id]/noted` | POST | `src/app/api/circulars/[id]/noted/route.ts` |
| 441 | `/circulars/[id]/relay` | POST | `src/app/api/circulars/[id]/relay/route.ts` |
| 442 | `/circulars/[id]/remind` | POST | `src/app/api/circulars/[id]/remind/route.ts` |
| 443 | `/circulars/[id]` | GET | `src/app/api/circulars/[id]/route.ts` |
| 444 | `/circulars/my-inbox` | GET | `src/app/api/circulars/my-inbox/route.ts` |
| 445 | `/circulars/ocr-classify` | POST | `src/app/api/circulars/ocr-classify/route.ts` |
| 446 | `/circulars` | GET, POST | `src/app/api/circulars/route.ts` |
| 447 | `/circulars/share/[token]` | GET | `src/app/api/circulars/share/[token]/route.ts` |
| 448 | `/class/[id]/leaderboard` | GET | `src/app/api/class/[id]/leaderboard/route.ts` |
| 449 | `/class/[id]/leaderboard.csv` | GET | `src/app/api/class/[id]/leaderboard.csv/route.ts` |
| 450 | `/class-coordinators/me` | GET | `src/app/api/class-coordinators/me/route.ts` |
| 451 | `/class-coordinators` | GET, POST | `src/app/api/class-coordinators/route.ts` |
| 452 | `/class-level-issues/[id]/resolve` | POST | `src/app/api/class-level-issues/[id]/resolve/route.ts` |
| 453 | `/class-level-issues` | GET, POST | `src/app/api/class-level-issues/route.ts` |
| 454 | `/class-messages/[id]/release` | POST | `src/app/api/class-messages/[id]/release/route.ts` |
| 455 | `/class-messages` | GET, POST | `src/app/api/class-messages/route.ts` |
| 456 | `/class-polls/[pollId]/close` | POST | `src/app/api/class-polls/[pollId]/close/route.ts` |
| 457 | `/class-polls/[pollId]/csv` | GET | `src/app/api/class-polls/[pollId]/csv/route.ts` |
| 458 | `/class-polls/[pollId]/vote` | POST | `src/app/api/class-polls/[pollId]/vote/route.ts` |
| 459 | `/class-polls/batch` | POST | `src/app/api/class-polls/batch/route.ts` |
| 460 | `/class-polls/overview` | GET | `src/app/api/class-polls/overview/route.ts` |
| 461 | `/class-polls` | GET, POST | `src/app/api/class-polls/route.ts` |
| 462 | `/class-requests/[id]/interest` | POST | `src/app/api/class-requests/[id]/interest/route.ts` |
| 463 | `/class-requests/[id]/metrics` | GET | `src/app/api/class-requests/[id]/metrics/route.ts` |
| 464 | `/class-requests/[id]/metrics.csv` | GET | `src/app/api/class-requests/[id]/metrics.csv/route.ts` |
| 465 | `/class-requests/[id]/resolve` | POST | `src/app/api/class-requests/[id]/resolve/route.ts` |
| 466 | `/class-requests/[id]/schedule` | POST | `src/app/api/class-requests/[id]/schedule/route.ts` |
| 467 | `/class-requests` | GET, POST | `src/app/api/class-requests/route.ts` |
| 468 | `/class-sessions/[sessionId]/confirm` | POST | `src/app/api/class-sessions/[sessionId]/confirm/route.ts` |
| 469 | `/class-sessions/[sessionId]/review` | POST | `src/app/api/class-sessions/[sessionId]/review/route.ts` |
| 470 | `/class-sessions/[sessionId]` | GET | `src/app/api/class-sessions/[sessionId]/route.ts` |
| 471 | `/class-sessions/confirm-bulk` | POST | `src/app/api/class-sessions/confirm-bulk/route.ts` |
| 472 | `/class-sessions/confirmations/today` | GET | `src/app/api/class-sessions/confirmations/today/route.ts` |
| 473 | `/class-sessions/live` | GET | `src/app/api/class-sessions/live/route.ts` |
| 474 | `/class-sessions/reviews/[reviewId]/reply` | POST | `src/app/api/class-sessions/reviews/[reviewId]/reply/route.ts` |
| 475 | `/class-sessions/reviews/[reviewId]` | GET | `src/app/api/class-sessions/reviews/[reviewId]/route.ts` |
| 476 | `/class-sessions/reviews/summary` | GET | `src/app/api/class-sessions/reviews/summary/route.ts` |
| 477 | `/classes/[id]/attendance` | GET, POST | `src/app/api/classes/[id]/attendance/route.ts` |
| 478 | `/classes/[id]` | GET, PATCH, DELETE | `src/app/api/classes/[id]/route.ts` |
| 479 | `/classes/[id]/students` | GET | `src/app/api/classes/[id]/students/route.ts` |
| 480 | `/classes/generate` | POST | `src/app/api/classes/generate/route.ts` |
| 481 | `/classes` | GET, POST | `src/app/api/classes/route.ts` |
| 482 | `/complaints/[id]/attachments/[attId]` | GET, DELETE | `src/app/api/complaints/[id]/attachments/[attId]/route.ts` |
| 483 | `/complaints/[id]/attachments` | GET, POST | `src/app/api/complaints/[id]/attachments/route.ts` |
| 484 | `/complaints/[id]/call` | POST | `src/app/api/complaints/[id]/call/route.ts` |
| 485 | `/complaints/[id]/cosign` | POST | `src/app/api/complaints/[id]/cosign/route.ts` |
| 486 | `/complaints/[id]/feedback` | POST | `src/app/api/complaints/[id]/feedback/route.ts` |
| 487 | `/complaints/[id]/reopen` | POST | `src/app/api/complaints/[id]/reopen/route.ts` |
| 488 | `/complaints/[id]` | GET, PATCH, DELETE | `src/app/api/complaints/[id]/route.ts` |
| 489 | `/complaints/[id]/timeline` | GET | `src/app/api/complaints/[id]/timeline/route.ts` |
| 490 | `/complaints/[id]/viewers` | GET | `src/app/api/complaints/[id]/viewers/route.ts` |
| 491 | `/complaints/analytics/domain-breakdown` | GET | `src/app/api/complaints/analytics/domain-breakdown/route.ts` |
| 492 | `/complaints/analytics/satisfaction` | GET | `src/app/api/complaints/analytics/satisfaction/route.ts` |
| 493 | `/complaints/analytics/sla-breaches` | GET | `src/app/api/complaints/analytics/sla-breaches/route.ts` |
| 494 | `/complaints/analytics/summary` | GET | `src/app/api/complaints/analytics/summary/route.ts` |
| 495 | `/complaints/audit/trail` | GET | `src/app/api/complaints/audit/trail/route.ts` |
| 496 | `/complaints/categories` | GET | `src/app/api/complaints/categories/route.ts` |
| 497 | `/complaints/config/features` | GET | `src/app/api/complaints/config/features/route.ts` |
| 498 | `/complaints/config/health` | GET | `src/app/api/complaints/config/health/route.ts` |
| 499 | `/complaints/config/notifications` | GET | `src/app/api/complaints/config/notifications/route.ts` |
| 500 | `/complaints/config/permissions` | GET | `src/app/api/complaints/config/permissions/route.ts` |
| 501 | `/complaints/config/priorities` | GET | `src/app/api/complaints/config/priorities/route.ts` |
| 502 | `/complaints/config/routing` | GET | `src/app/api/complaints/config/routing/route.ts` |
| 503 | `/complaints/config/sla` | GET | `src/app/api/complaints/config/sla/route.ts` |
| 504 | `/complaints/config/version` | GET | `src/app/api/complaints/config/version/route.ts` |
| 505 | `/complaints/export/advanced` | GET | `src/app/api/complaints/export/advanced/route.ts` |
| 506 | `/complaints/metrics/daily` | GET | `src/app/api/complaints/metrics/daily/route.ts` |
| 507 | `/complaints/metrics/roles` | GET | `src/app/api/complaints/metrics/roles/route.ts` |
| 508 | `/complaints/monthly-review` | GET | `src/app/api/complaints/monthly-review/route.ts` |
| 509 | `/complaints/notices` | GET | `src/app/api/complaints/notices/route.ts` |
| 510 | `/complaints` | GET, POST | `src/app/api/complaints/route.ts` |
| 511 | `/complaints/search` | GET | `src/app/api/complaints/search/route.ts` |
| 512 | `/complaints/tags` | GET | `src/app/api/complaints/tags/route.ts` |
| 513 | `/complaints/watchlist` | GET | `src/app/api/complaints/watchlist/route.ts` |
| 514 | `/conduct/events` | GET, POST | `src/app/api/conduct/events/route.ts` |
| 515 | `/conduct/flags/[userId]/clear` | POST | `src/app/api/conduct/flags/[userId]/clear/route.ts` |
| 516 | `/conduct/flags/[userId]` | GET | `src/app/api/conduct/flags/[userId]/route.ts` |
| 517 | `/conduct/flags/[userId]/set` | POST | `src/app/api/conduct/flags/[userId]/set/route.ts` |
| 518 | `/config/catalog` | GET | `src/app/api/config/catalog/route.ts` |
| 519 | `/config/college-info` | GET, PATCH | `src/app/api/config/college-info/route.ts` |
| 520 | `/config/custom-reasons/[id]` | PATCH, DELETE | `src/app/api/config/custom-reasons/[id]/route.ts` |
| 521 | `/config/custom-reasons` | GET, POST | `src/app/api/config/custom-reasons/route.ts` |
| 522 | `/config/emergency-contacts` | POST | `src/app/api/config/emergency-contacts/route.ts` |
| 523 | `/config/exit-reasons` | GET, POST, PATCH, DELETE | `src/app/api/config/exit-reasons/route.ts` |
| 524 | `/config/navigation` | GET, POST, PATCH, DELETE | `src/app/api/config/navigation/route.ts` |
| 525 | `/config/pass-types` | GET, PATCH | `src/app/api/config/pass-types/route.ts` |
| 526 | `/config/roles` | GET, POST, PATCH, DELETE | `src/app/api/config/roles/route.ts` |
| 527 | `/config/student-rules` | GET, POST, PUT | `src/app/api/config/student-rules/route.ts` |
| 528 | `/config/subjects` | GET | `src/app/api/config/subjects/route.ts` |
| 529 | `/confirmations/[id]/decide` | POST | `src/app/api/confirmations/[id]/decide/route.ts` |
| 530 | `/confirmations/me` | GET | `src/app/api/confirmations/me/route.ts` |
| 531 | `/cron/academic-automation` | POST | `src/app/api/cron/academic-automation/route.ts` |
| 532 | `/cron/alerts-eval` | POST | `src/app/api/cron/alerts-eval/route.ts` |
| 533 | `/cron/assignment-due-reminders` | POST | `src/app/api/cron/assignment-due-reminders/route.ts` |
| 534 | `/cron/audit-chain` | POST | `src/app/api/cron/audit-chain/route.ts` |
| 535 | `/cron/audit-rotate` | POST | `src/app/api/cron/audit-rotate/route.ts` |
| 536 | `/cron/birthday-check` | POST | `src/app/api/cron/birthday-check/route.ts` |
| 537 | `/cron/class-confirmation-prompts` | POST | `src/app/api/cron/class-confirmation-prompts/route.ts` |
| 538 | `/cron/class-issue-aggregation` | POST | `src/app/api/cron/class-issue-aggregation/route.ts` |
| 539 | `/cron/class-message-release` | POST | `src/app/api/cron/class-message-release/route.ts` |
| 540 | `/cron/class-reminders` | POST | `src/app/api/cron/class-reminders/route.ts` |
| 541 | `/cron/class-review-prompt` | POST | `src/app/api/cron/class-review-prompt/route.ts` |
| 542 | `/cron/complaint-sla-sweep` | POST | `src/app/api/cron/complaint-sla-sweep/route.ts` |
| 543 | `/cron/complaint-triage` | POST | `src/app/api/cron/complaint-triage/route.ts` |
| 544 | `/cron/dispatch-notifications` | POST | `src/app/api/cron/dispatch-notifications/route.ts` |
| 545 | `/cron/exam-eligibility-manifest` | POST | `src/app/api/cron/exam-eligibility-manifest/route.ts` |
| 546 | `/cron/expire-passes` | POST | `src/app/api/cron/expire-passes/route.ts` |
| 547 | `/cron/face-time-reconcile` | GET | `src/app/api/cron/face-time-reconcile/route.ts` |
| 548 | `/cron/faculty-review` | POST | `src/app/api/cron/faculty-review/route.ts` |
| 549 | `/cron/gate-reconcile` | POST | `src/app/api/cron/gate-reconcile/route.ts` |
| 550 | `/cron/leave-chain` | POST | `src/app/api/cron/leave-chain/route.ts` |
| 551 | `/cron/mess-event-tokens` | POST | `src/app/api/cron/mess-event-tokens/route.ts` |
| 552 | `/cron/mess-finalize` | POST | `src/app/api/cron/mess-finalize/route.ts` |
| 553 | `/cron/mess-no-show-check` | POST | `src/app/api/cron/mess-no-show-check/route.ts` |
| 554 | `/cron/mess-reconcile` | POST | `src/app/api/cron/mess-reconcile/route.ts` |
| 555 | `/cron/mess-reminder` | POST | `src/app/api/cron/mess-reminder/route.ts` |
| 556 | `/cron/mess-review-digest` | POST | `src/app/api/cron/mess-review-digest/route.ts` |
| 557 | `/cron/mess-review-retention` | POST | `src/app/api/cron/mess-review-retention/route.ts` |
| 558 | `/cron/mess-token-cleanup` | POST | `src/app/api/cron/mess-token-cleanup/route.ts` |
| 559 | `/cron/register-open` | POST | `src/app/api/cron/register-open/route.ts` |
| 560 | `/cron/reports` | GET | `src/app/api/cron/reports/route.ts` |
| 561 | `/cron/silence-ticker` | GET | `src/app/api/cron/silence-ticker/route.ts` |
| 562 | `/cron/sla-breach` | POST | `src/app/api/cron/sla-breach/route.ts` |
| 563 | `/dashboard/campus` | GET | `src/app/api/dashboard/campus/route.ts` |
| 564 | `/dashboard/hostel` | GET | `src/app/api/dashboard/hostel/route.ts` |
| 565 | `/delegations/graph` | GET | `src/app/api/delegations/graph/route.ts` |
| 566 | `/departments/[dept]/classes` | GET | `src/app/api/departments/[dept]/classes/route.ts` |
| 567 | `/departments` | GET, POST, PATCH, DELETE | `src/app/api/departments/route.ts` |
| 568 | `/deployment/logs` | GET | `src/app/api/deployment/logs/route.ts` |
| 569 | `/deputy-warden/delegation` | GET | `src/app/api/deputy-warden/delegation/route.ts` |
| 570 | `/dev/contact` | GET, POST | `src/app/api/dev/contact/route.ts` |
| 571 | `/devices` | GET, POST | `src/app/api/devices/route.ts` |
| 572 | `/directory` | GET | `src/app/api/directory/route.ts` |
| 573 | `/disputes` | GET, POST | `src/app/api/disputes/route.ts` |
| 574 | `/docs` | GET | `src/app/api/docs/route.ts` |
| 575 | `/duty-schedule` | GET, POST | `src/app/api/duty-schedule/route.ts` |
| 576 | `/emergency/alerts/[id]/acknowledge` | PATCH | `src/app/api/emergency/alerts/[id]/acknowledge/route.ts` |
| 577 | `/emergency/alerts/[id]/resolve` | PATCH | `src/app/api/emergency/alerts/[id]/resolve/route.ts` |
| 578 | `/emergency/alerts` | GET | `src/app/api/emergency/alerts/route.ts` |
| 579 | `/emergency/sos` | GET, POST | `src/app/api/emergency/sos/route.ts` |
| 580 | `/engagement/achievements/review` | GET | `src/app/api/engagement/achievements/review/route.ts` |
| 581 | `/exam/access` | GET, POST | `src/app/api/exam/access/route.ts` |
| 582 | `/exam/access-exceptions` | GET, POST, PATCH | `src/app/api/exam/access-exceptions/route.ts` |
| 583 | `/exam/candidate-attendance` | GET | `src/app/api/exam/candidate-attendance/route.ts` |
| 584 | `/exam/eligibility-rules` | GET, POST | `src/app/api/exam/eligibility-rules/route.ts` |
| 585 | `/exam/gap-detection` | GET | `src/app/api/exam/gap-detection/route.ts` |
| 586 | `/exam/hall-ticket-eligibility` | GET | `src/app/api/exam/hall-ticket-eligibility/route.ts` |
| 587 | `/exam/hall-tickets/generate` | POST | `src/app/api/exam/hall-tickets/generate/route.ts` |
| 588 | `/exam/results/process` | POST | `src/app/api/exam/results/process/route.ts` |
| 589 | `/exam/results/publish` | POST | `src/app/api/exam/results/publish/route.ts` |
| 590 | `/exam/superintendent` | GET | `src/app/api/exam/superintendent/route.ts` |
| 591 | `/executive/ai/inbox` | GET | `src/app/api/executive/ai/inbox/route.ts` |
| 592 | `/faculty/ai/attendance/execute` | POST | `src/app/api/faculty/ai/attendance/execute/route.ts` |
| 593 | `/faculty/ai/attendance/prepare` | POST | `src/app/api/faculty/ai/attendance/prepare/route.ts` |
| 594 | `/faculty/ai/confirm` | POST | `src/app/api/faculty/ai/confirm/route.ts` |
| 595 | `/faculty/ai/evidence` | POST | `src/app/api/faculty/ai/evidence/route.ts` |
| 596 | `/faculty/ai/intake` | POST | `src/app/api/faculty/ai/intake/route.ts` |
| 597 | `/faculty/ai/marks/execute` | POST | `src/app/api/faculty/ai/marks/execute/route.ts` |
| 598 | `/faculty/ai/marks/prepare` | POST | `src/app/api/faculty/ai/marks/prepare/route.ts` |
| 599 | `/faculty/ai/mission/[missionId]/correction` | POST | `src/app/api/faculty/ai/mission/[missionId]/correction/route.ts` |
| 600 | `/faculty/ai/mission/[missionId]` | GET | `src/app/api/faculty/ai/mission/[missionId]/route.ts` |
| 601 | `/faculty/ai/mission` | GET, POST | `src/app/api/faculty/ai/mission/route.ts` |
| 602 | `/faculty/assignments/[id]/deal-out` | POST | `src/app/api/faculty/assignments/[id]/deal-out/route.ts` |
| 603 | `/faculty/assignments` | GET, POST | `src/app/api/faculty/assignments/route.ts` |
| 604 | `/faculty/attendance/amend` | POST | `src/app/api/faculty/attendance/amend/route.ts` |
| 605 | `/faculty/attendance/confirm` | POST | `src/app/api/faculty/attendance/confirm/route.ts` |
| 606 | `/faculty/attendance/export` | GET | `src/app/api/faculty/attendance/export/route.ts` |
| 607 | `/faculty/attendance/lock` | POST | `src/app/api/faculty/attendance/lock/route.ts` |
| 608 | `/faculty/attendance/roster/[studentId]` | PATCH | `src/app/api/faculty/attendance/roster/[studentId]/route.ts` |
| 609 | `/faculty/attendance/roster` | GET | `src/app/api/faculty/attendance/roster/route.ts` |
| 610 | `/faculty/attendance` | GET | `src/app/api/faculty/attendance/route.ts` |
| 611 | `/faculty/attendance/session` | GET, POST | `src/app/api/faculty/attendance/session/route.ts` |
| 612 | `/faculty/attendance/student-disputes` | GET | `src/app/api/faculty/attendance/student-disputes/route.ts` |
| 613 | `/faculty/attendance/take` | POST | `src/app/api/faculty/attendance/take/route.ts` |
| 614 | `/faculty/attendance/upcoming` | GET | `src/app/api/faculty/attendance/upcoming/route.ts` |
| 615 | `/faculty/bridge/reply` | POST | `src/app/api/faculty/bridge/reply/route.ts` |
| 616 | `/faculty/class/[id]` | GET, POST | `src/app/api/faculty/class/[id]/route.ts` |
| 617 | `/faculty/evaluations/save` | POST | `src/app/api/faculty/evaluations/save/route.ts` |
| 618 | `/faculty/forms/submit` | POST | `src/app/api/faculty/forms/submit/route.ts` |
| 619 | `/faculty/internal-exam/propose` | GET, POST | `src/app/api/faculty/internal-exam/propose/route.ts` |
| 620 | `/faculty/marks/correct` | POST | `src/app/api/faculty/marks/correct/route.ts` |
| 621 | `/faculty/marks/import` | POST | `src/app/api/faculty/marks/import/route.ts` |
| 622 | `/faculty/marks/publish` | POST | `src/app/api/faculty/marks/publish/route.ts` |
| 623 | `/faculty/marks` | GET, POST | `src/app/api/faculty/marks/route.ts` |
| 624 | `/faculty/marks/submit` | POST | `src/app/api/faculty/marks/submit/route.ts` |
| 625 | `/faculty/materials` | GET, POST | `src/app/api/faculty/materials/route.ts` |
| 626 | `/faculty/mentees/act` | POST | `src/app/api/faculty/mentees/act/route.ts` |
| 627 | `/faculty/mentees` | GET | `src/app/api/faculty/mentees/route.ts` |
| 628 | `/faculty/my-class/[id]` | GET | `src/app/api/faculty/my-class/[id]/route.ts` |
| 629 | `/faculty/my-classes` | GET | `src/app/api/faculty/my-classes/route.ts` |
| 630 | `/faculty/profile` | GET | `src/app/api/faculty/profile/route.ts` |
| 631 | `/faculty/registrations/advise` | POST | `src/app/api/faculty/registrations/advise/route.ts` |
| 632 | `/faculty` | GET | `src/app/api/faculty/route.ts` |
| 633 | `/faculty/state/gatekeeper` | GET | `src/app/api/faculty/state/gatekeeper/route.ts` |
| 634 | `/faculty/state` | GET | `src/app/api/faculty/state/route.ts` |
| 635 | `/faculty/study-materials` | GET, POST | `src/app/api/faculty/study-materials/route.ts` |
| 636 | `/faculty-assignments/[id]` | DELETE | `src/app/api/faculty-assignments/[id]/route.ts` |
| 637 | `/faculty-assignments` | GET, POST | `src/app/api/faculty-assignments/route.ts` |
| 638 | `/faculty-delegations` | GET, POST | `src/app/api/faculty-delegations/route.ts` |
| 639 | `/family/consent` | POST | `src/app/api/family/consent/route.ts` |
| 640 | `/family/export/csv` | GET | `src/app/api/family/export/csv/route.ts` |
| 641 | `/family/harness` | POST | `src/app/api/family/harness/route.ts` |
| 642 | `/family/pay-dues` | POST | `src/app/api/family/pay-dues/route.ts` |
| 643 | `/family/state` | GET | `src/app/api/family/state/route.ts` |
| 644 | `/family/visitor/request` | POST | `src/app/api/family/visitor/request/route.ts` |
| 645 | `/features` | GET | `src/app/api/features/route.ts` |
| 646 | `/feedback` | GET, POST | `src/app/api/feedback/route.ts` |
| 647 | `/forms/submit` | POST | `src/app/api/forms/submit/route.ts` |
| 648 | `/gate/device-push` | POST | `src/app/api/gate/device-push/route.ts` |
| 649 | `/gate/devices` | GET | `src/app/api/gate/devices/route.ts` |
| 650 | `/gate/events` | GET, POST | `src/app/api/gate/events/route.ts` |
| 651 | `/gate/logs` | GET | `src/app/api/gate/logs/route.ts` |
| 652 | `/gate/scan/[id]` | GET, PATCH | `src/app/api/gate/scan/[id]/route.ts` |
| 653 | `/gate/scan/mess` | POST | `src/app/api/gate/scan/mess/route.ts` |
| 654 | `/gate/scan` | POST | `src/app/api/gate/scan/route.ts` |
| 655 | `/gate/stream` | GET | `src/app/api/gate/stream/route.ts` |
| 656 | `/gate/verify-face` | POST | `src/app/api/gate/verify-face/route.ts` |
| 657 | `/gate/verify-leave-chain` | GET | `src/app/api/gate/verify-leave-chain/route.ts` |
| 658 | `/gate/verify-pass` | GET, POST | `src/app/api/gate/verify-pass/route.ts` |
| 659 | `/gate/verify-thumbprint` | POST | `src/app/api/gate/verify-thumbprint/route.ts` |
| 660 | `/gates/[id]` | PATCH, DELETE | `src/app/api/gates/[id]/route.ts` |
| 661 | `/gates` | GET, POST, PATCH, DELETE | `src/app/api/gates/route.ts` |
| 662 | `/gates/schedule/[id]` | PUT, DELETE | `src/app/api/gates/schedule/[id]/route.ts` |
| 663 | `/gates/schedule/current` | GET | `src/app/api/gates/schedule/current/route.ts` |
| 664 | `/gates/schedule` | GET, POST | `src/app/api/gates/schedule/route.ts` |
| 665 | `/governance/actions/[id]/execute` | POST | `src/app/api/governance/actions/[id]/execute/route.ts` |
| 666 | `/governance/actions/[id]/sign` | POST | `src/app/api/governance/actions/[id]/sign/route.ts` |
| 667 | `/governance/actions` | GET, POST | `src/app/api/governance/actions/route.ts` |
| 668 | `/guardian/links/reverify` | POST | `src/app/api/guardian/links/reverify/route.ts` |
| 669 | `/guardian/verify` | POST | `src/app/api/guardian/verify/route.ts` |
| 670 | `/harness` | POST | `src/app/api/harness/route.ts` |
| 671 | `/health/ecosystem` | GET | `src/app/api/health/ecosystem/route.ts` |
| 672 | `/health/public` | GET | `src/app/api/health/public/route.ts` |
| 673 | `/health` | GET | `src/app/api/health/route.ts` |
| 674 | `/hierarchy/relationships/[id]` | PATCH, DELETE | `src/app/api/hierarchy/relationships/[id]/route.ts` |
| 675 | `/hierarchy/relationships` | POST | `src/app/api/hierarchy/relationships/route.ts` |
| 676 | `/hierarchy` | GET | `src/app/api/hierarchy/route.ts` |
| 677 | `/hod/attendance/corrections/[id]/resolve` | POST | `src/app/api/hod/attendance/corrections/[id]/resolve/route.ts` |
| 678 | `/hod/attendance/corrections/[id]` | GET | `src/app/api/hod/attendance/corrections/[id]/route.ts` |
| 679 | `/hod/attendance/corrections` | GET | `src/app/api/hod/attendance/corrections/route.ts` |
| 680 | `/hod/attendance/performance` | GET | `src/app/api/hod/attendance/performance/route.ts` |
| 681 | `/hod/attendance-sessions` | GET | `src/app/api/hod/attendance-sessions/route.ts` |
| 682 | `/hod/class/[id]/set-cr` | POST | `src/app/api/hod/class/[id]/set-cr/route.ts` |
| 683 | `/hod/classes/[id]/attendance` | GET | `src/app/api/hod/classes/[id]/attendance/route.ts` |
| 684 | `/hod/classes` | GET | `src/app/api/hod/classes/route.ts` |
| 685 | `/hod/contents` | GET, POST | `src/app/api/hod/contents/route.ts` |
| 686 | `/hod/dashboard` | GET | `src/app/api/hod/dashboard/route.ts` |
| 687 | `/hod/departments` | GET | `src/app/api/hod/departments/route.ts` |
| 688 | `/hod/exam-review` | GET, POST | `src/app/api/hod/exam-review/route.ts` |
| 689 | `/hod/faculty/[id]/classes` | GET | `src/app/api/hod/faculty/[id]/classes/route.ts` |
| 690 | `/hod/faculty` | GET | `src/app/api/hod/faculty/route.ts` |
| 691 | `/hod/flexible-class/[id]` | PATCH | `src/app/api/hod/flexible-class/[id]/route.ts` |
| 692 | `/hod/leaves` | GET | `src/app/api/hod/leaves/route.ts` |
| 693 | `/hod/os/approvals/1click` | POST | `src/app/api/hod/os/approvals/1click/route.ts` |
| 694 | `/hod/os/bridge/escalate-oie` | POST | `src/app/api/hod/os/bridge/escalate-oie/route.ts` |
| 695 | `/hod/os/bridge/reply` | POST | `src/app/api/hod/os/bridge/reply/route.ts` |
| 696 | `/hod/os/circular/recall` | POST | `src/app/api/hod/os/circular/recall/route.ts` |
| 697 | `/hod/os/courses/action` | POST | `src/app/api/hod/os/courses/action/route.ts` |
| 698 | `/hod/os/forms/submit` | POST | `src/app/api/hod/os/forms/submit/route.ts` |
| 699 | `/hod/os/state` | GET | `src/app/api/hod/os/state/route.ts` |
| 700 | `/hod/preferences/channel` | GET | `src/app/api/hod/preferences/channel/route.ts` |
| 701 | `/hod/preferences` | GET, POST | `src/app/api/hod/preferences/route.ts` |
| 702 | `/hod/pulse` | GET | `src/app/api/hod/pulse/route.ts` |
| 703 | `/hod/registrations/approve` | POST | `src/app/api/hod/registrations/approve/route.ts` |
| 704 | `/hod/retention` | GET | `src/app/api/hod/retention/route.ts` |
| 705 | `/hod/schedule` | GET, POST | `src/app/api/hod/schedule/route.ts` |
| 706 | `/hod/students/attendance` | GET | `src/app/api/hod/students/attendance/route.ts` |
| 707 | `/hod/workforce` | GET | `src/app/api/hod/workforce/route.ts` |
| 708 | `/home/generate` | GET | `src/app/api/home/generate/route.ts` |
| 709 | `/home/live` | GET | `src/app/api/home/live/route.ts` |
| 710 | `/hostel/blocks/[block]/rooms/[room]/assign` | POST | `src/app/api/hostel/blocks/[block]/rooms/[room]/assign/route.ts` |
| 711 | `/hostel/blocks/[block]/rooms` | GET | `src/app/api/hostel/blocks/[block]/rooms/route.ts` |
| 712 | `/hostel/blocks/[block]/students` | GET | `src/app/api/hostel/blocks/[block]/students/route.ts` |
| 713 | `/hostel/blocks` | GET | `src/app/api/hostel/blocks/route.ts` |
| 714 | `/hostel/bridge/reply-or-recall` | POST | `src/app/api/hostel/bridge/reply-or-recall/route.ts` |
| 715 | `/hostel/config/draft-and-lint` | POST | `src/app/api/hostel/config/draft-and-lint/route.ts` |
| 716 | `/hostel/extended-absence-cross-ref` | GET | `src/app/api/hostel/extended-absence-cross-ref/route.ts` |
| 717 | `/hostel/hardware/reconcile` | POST | `src/app/api/hostel/hardware/reconcile/route.ts` |
| 718 | `/hostel/harness` | POST | `src/app/api/hostel/harness/route.ts` |
| 719 | `/hostel/housekeeping` | GET, POST | `src/app/api/hostel/housekeeping/route.ts` |
| 720 | `/hostel/mess/rebate-or-bill` | POST | `src/app/api/hostel/mess/rebate-or-bill/route.ts` |
| 721 | `/hostel/occupancy-heatmap` | GET | `src/app/api/hostel/occupancy-heatmap/route.ts` |
| 722 | `/hostel/passes/action` | POST | `src/app/api/hostel/passes/action/route.ts` |
| 723 | `/hostel/returns-timeline` | GET | `src/app/api/hostel/returns-timeline/route.ts` |
| 724 | `/hostel/room-allotments` | GET, POST | `src/app/api/hostel/room-allotments/route.ts` |
| 725 | `/hostel/state` | GET | `src/app/api/hostel/state/route.ts` |
| 726 | `/hostel/tickets/sla` | GET | `src/app/api/hostel/tickets/sla/route.ts` |
| 727 | `/hostel-manager/housekeeping-tasks` | GET | `src/app/api/hostel-manager/housekeeping-tasks/route.ts` |
| 728 | `/hostel-manager/incidents/[id]/escalate` | POST | `src/app/api/hostel-manager/incidents/[id]/escalate/route.ts` |
| 729 | `/hostel-manager/incidents` | GET, POST | `src/app/api/hostel-manager/incidents/route.ts` |
| 730 | `/hostel-manager/rooms/allot` | POST | `src/app/api/hostel-manager/rooms/allot/route.ts` |
| 731 | `/hostel-manager/summary` | GET | `src/app/api/hostel-manager/summary/route.ts` |
| 732 | `/hostel-roster` | GET | `src/app/api/hostel-roster/route.ts` |
| 733 | `/hostel-structure` | GET, POST | `src/app/api/hostel-structure/route.ts` |
| 734 | `/hub/student` | GET | `src/app/api/hub/student/route.ts` |
| 735 | `/integrations/[id]` | PATCH, DELETE | `src/app/api/integrations/[id]/route.ts` |
| 736 | `/integrations/[id]/sync` | POST | `src/app/api/integrations/[id]/sync/route.ts` |
| 737 | `/integrations/lms/attendance` | POST | `src/app/api/integrations/lms/attendance/route.ts` |
| 738 | `/integrations/lms/configure` | POST | `src/app/api/integrations/lms/configure/route.ts` |
| 739 | `/integrations/lms/status` | GET | `src/app/api/integrations/lms/status/route.ts` |
| 740 | `/integrations/lms/sync` | POST | `src/app/api/integrations/lms/sync/route.ts` |
| 741 | `/integrations/logs` | GET | `src/app/api/integrations/logs/route.ts` |
| 742 | `/integrations` | GET, POST, PUT | `src/app/api/integrations/route.ts` |
| 743 | `/integrations/test` | POST | `src/app/api/integrations/test/route.ts` |
| 744 | `/intelligence/command-center` | GET, POST | `src/app/api/intelligence/command-center/route.ts` |
| 745 | `/live-location/pings` | GET | `src/app/api/live-location/pings/route.ts` |
| 746 | `/live-location/share` | GET | `src/app/api/live-location/share/route.ts` |
| 747 | `/live-location/share-link` | POST | `src/app/api/live-location/share-link/route.ts` |
| 748 | `/live-location/telegram-push` | POST | `src/app/api/live-location/telegram-push/route.ts` |
| 749 | `/lockdown/active` | GET | `src/app/api/lockdown/active/route.ts` |
| 750 | `/mcp` | GET, POST, DELETE | `src/app/api/mcp/route.ts` |
| 751 | `/me/access-log` | GET | `src/app/api/me/access-log/route.ts` |
| 752 | `/me/active-context` | GET, PATCH | `src/app/api/me/active-context/route.ts` |
| 753 | `/me/active-lockdown` | GET | `src/app/api/me/active-lockdown/route.ts` |
| 754 | `/me/consent` | GET, POST | `src/app/api/me/consent/route.ts` |
| 755 | `/me/health` | GET | `src/app/api/me/health/route.ts` |
| 756 | `/me/passes` | GET | `src/app/api/me/passes/route.ts` |
| 757 | `/me/presence` | GET | `src/app/api/me/presence/route.ts` |
| 758 | `/me/scope` | GET | `src/app/api/me/scope/route.ts` |
| 759 | `/me/sessions/[id]/revoke` | POST | `src/app/api/me/sessions/[id]/revoke/route.ts` |
| 760 | `/me/sessions/revoke-others` | POST | `src/app/api/me/sessions/revoke-others/route.ts` |
| 761 | `/me/sessions` | GET | `src/app/api/me/sessions/route.ts` |
| 762 | `/me/workspace` | GET | `src/app/api/me/workspace/route.ts` |
| 763 | `/me/workspaces` | GET | `src/app/api/me/workspaces/route.ts` |
| 764 | `/mess/analytics` | GET | `src/app/api/mess/analytics/route.ts` |
| 765 | `/mess/arrivals` | GET, POST | `src/app/api/mess/arrivals/route.ts` |
| 766 | `/mess/attendance` | GET | `src/app/api/mess/attendance/route.ts` |
| 767 | `/mess/bills` | GET | `src/app/api/mess/bills/route.ts` |
| 768 | `/mess/consumption` | GET | `src/app/api/mess/consumption/route.ts` |
| 769 | `/mess/days/[id]` | PATCH, DELETE | `src/app/api/mess/days/[id]/route.ts` |
| 770 | `/mess/days` | GET, POST | `src/app/api/mess/days/route.ts` |
| 771 | `/mess/default` | GET, PUT | `src/app/api/mess/default/route.ts` |
| 772 | `/mess/events/[id]/token/[tokenId]/regenerate-code` | POST | `src/app/api/mess/events/[id]/token/[tokenId]/regenerate-code/route.ts` |
| 773 | `/mess/events/[id]/token/[tokenId]/unlock` | POST | `src/app/api/mess/events/[id]/token/[tokenId]/unlock/route.ts` |
| 774 | `/mess/events/[id]/tokens` | GET | `src/app/api/mess/events/[id]/tokens/route.ts` |
| 775 | `/mess/history` | GET | `src/app/api/mess/history/route.ts` |
| 776 | `/mess/interest-polls/[id]/close` | POST | `src/app/api/mess/interest-polls/[id]/close/route.ts` |
| 777 | `/mess/interest-polls/[id]/result` | GET | `src/app/api/mess/interest-polls/[id]/result/route.ts` |
| 778 | `/mess/interest-polls/[id]/vote` | POST | `src/app/api/mess/interest-polls/[id]/vote/route.ts` |
| 779 | `/mess/interest-polls` | GET, POST | `src/app/api/mess/interest-polls/route.ts` |
| 780 | `/mess/inventory` | GET | `src/app/api/mess/inventory/route.ts` |
| 781 | `/mess/issues` | GET, POST | `src/app/api/mess/issues/route.ts` |
| 782 | `/mess/live` | GET | `src/app/api/mess/live/route.ts` |
| 783 | `/mess/meal-counts` | GET | `src/app/api/mess/meal-counts/route.ts` |
| 784 | `/mess/meal-tokens/[mealDayId]` | GET | `src/app/api/mess/meal-tokens/[mealDayId]/route.ts` |
| 785 | `/mess/menu/[id]/publish` | POST | `src/app/api/mess/menu/[id]/publish/route.ts` |
| 786 | `/mess/menu/[id]/signoff` | POST | `src/app/api/mess/menu/[id]/signoff/route.ts` |
| 787 | `/mess/menu/catalog` | GET | `src/app/api/mess/menu/catalog/route.ts` |
| 788 | `/mess/menu` | GET | `src/app/api/mess/menu/route.ts` |
| 789 | `/mess/menu-items/[id]/interest` | POST | `src/app/api/mess/menu-items/[id]/interest/route.ts` |
| 790 | `/mess/menu-items/[id]/interest-poll/results` | GET | `src/app/api/mess/menu-items/[id]/interest-poll/results/route.ts` |
| 791 | `/mess/menu-items/[id]/interest-poll` | POST | `src/app/api/mess/menu-items/[id]/interest-poll/route.ts` |
| 792 | `/mess/menu-items/[id]` | PATCH, DELETE | `src/app/api/mess/menu-items/[id]/route.ts` |
| 793 | `/mess/menu-items` | GET, POST | `src/app/api/mess/menu-items/route.ts` |
| 794 | `/mess/menus/[id]/items` | POST | `src/app/api/mess/menus/[id]/items/route.ts` |
| 795 | `/mess/menus` | GET | `src/app/api/mess/menus/route.ts` |
| 796 | `/mess/my-qr` | GET | `src/app/api/mess/my-qr/route.ts` |
| 797 | `/mess/my-token` | GET | `src/app/api/mess/my-token/route.ts` |
| 798 | `/mess/operational-requests` | GET, POST | `src/app/api/mess/operational-requests/route.ts` |
| 799 | `/mess/preference` | GET, POST | `src/app/api/mess/preference/route.ts` |
| 800 | `/mess/reconcile` | GET, POST | `src/app/api/mess/reconcile/route.ts` |
| 801 | `/mess/register` | POST | `src/app/api/mess/register/route.ts` |
| 802 | `/mess/reviews/[id]/reply` | POST | `src/app/api/mess/reviews/[id]/reply/route.ts` |
| 803 | `/mess/reviews/[id]` | PATCH, DELETE | `src/app/api/mess/reviews/[id]/route.ts` |
| 804 | `/mess/reviews/aggregate` | GET | `src/app/api/mess/reviews/aggregate/route.ts` |
| 805 | `/mess/reviews/export` | GET | `src/app/api/mess/reviews/export/route.ts` |
| 806 | `/mess/reviews` | GET, POST | `src/app/api/mess/reviews/route.ts` |
| 807 | `/mess/reviews/summary` | GET | `src/app/api/mess/reviews/summary/route.ts` |
| 808 | `/mess/reviews/today` | GET | `src/app/api/mess/reviews/today/route.ts` |
| 809 | `/mess/reviews/trends` | GET | `src/app/api/mess/reviews/trends/route.ts` |
| 810 | `/mess/revoke` | POST | `src/app/api/mess/revoke/route.ts` |
| 811 | `/mess/serve` | POST | `src/app/api/mess/serve/route.ts` |
| 812 | `/mess/special-events/[id]/interests/counts` | GET | `src/app/api/mess/special-events/[id]/interests/counts/route.ts` |
| 813 | `/mess/special-events/[id]/interests` | POST | `src/app/api/mess/special-events/[id]/interests/route.ts` |
| 814 | `/mess/special-events/[id]` | PATCH | `src/app/api/mess/special-events/[id]/route.ts` |
| 815 | `/mess/special-events/[id]/token/audit` | GET | `src/app/api/mess/special-events/[id]/token/audit/route.ts` |
| 816 | `/mess/special-events/[id]/token/revoke` | POST | `src/app/api/mess/special-events/[id]/token/revoke/route.ts` |
| 817 | `/mess/special-events/[id]/token` | GET | `src/app/api/mess/special-events/[id]/token/route.ts` |
| 818 | `/mess/special-events/[id]/token/verify` | POST | `src/app/api/mess/special-events/[id]/token/verify/route.ts` |
| 819 | `/mess/special-events` | GET, POST | `src/app/api/mess/special-events/route.ts` |
| 820 | `/mess/special-items/[id]/close` | POST | `src/app/api/mess/special-items/[id]/close/route.ts` |
| 821 | `/mess/special-items` | GET, POST | `src/app/api/mess/special-items/route.ts` |
| 822 | `/mess/token/[code]/regenerate` | POST | `src/app/api/mess/token/[code]/regenerate/route.ts` |
| 823 | `/mess/token/[code]/revoke` | POST | `src/app/api/mess/token/[code]/revoke/route.ts` |
| 824 | `/mess/token/[code]` | GET | `src/app/api/mess/token/[code]/route.ts` |
| 825 | `/mess/token/[code]/send-sms` | POST | `src/app/api/mess/token/[code]/send-sms/route.ts` |
| 826 | `/mess/token/bulk-revoke` | POST | `src/app/api/mess/token/bulk-revoke/route.ts` |
| 827 | `/mess/token/verify` | GET | `src/app/api/mess/token/verify/route.ts` |
| 828 | `/mess/tokens/[block]` | GET | `src/app/api/mess/tokens/[block]/route.ts` |
| 829 | `/mess/tokens/anomaly` | GET | `src/app/api/mess/tokens/anomaly/route.ts` |
| 830 | `/mess/tokens/id` | GET | `src/app/api/mess/tokens/id/route.ts` |
| 831 | `/mess/tokens/redeem` | POST | `src/app/api/mess/tokens/redeem/route.ts` |
| 832 | `/mess/violations` | GET, POST | `src/app/api/mess/violations/route.ts` |
| 833 | `/metrics` | GET | `src/app/api/metrics/route.ts` |
| 834 | `/mobile/[...path]` | GET, POST | `src/app/api/mobile/[...path]/route.ts` |
| 835 | `/mobile/history` | GET | `src/app/api/mobile/history/route.ts` |
| 836 | `/mobile/idcard` | GET | `src/app/api/mobile/idcard/route.ts` |
| 837 | `/mobile/login` | POST | `src/app/api/mobile/login/route.ts` |
| 838 | `/mobile/profile` | GET | `src/app/api/mobile/profile/route.ts` |
| 839 | `/movements/csv` | GET | `src/app/api/movements/csv/route.ts` |
| 840 | `/movements/feed` | GET | `src/app/api/movements/feed/route.ts` |
| 841 | `/movements` | GET | `src/app/api/movements/route.ts` |
| 842 | `/muster/[id]/checkin` | POST | `src/app/api/muster/[id]/checkin/route.ts` |
| 843 | `/muster/[id]/close` | POST | `src/app/api/muster/[id]/close/route.ts` |
| 844 | `/muster/active` | GET | `src/app/api/muster/active/route.ts` |
| 845 | `/muster/start` | POST | `src/app/api/muster/start/route.ts` |
| 846 | `/my/pass-notifications` | GET | `src/app/api/my/pass-notifications/route.ts` |
| 847 | `/notifications/[id]` | PATCH, DELETE | `src/app/api/notifications/[id]/route.ts` |
| 848 | `/notifications/preferences` | GET, POST, PUT | `src/app/api/notifications/preferences/route.ts` |
| 849 | `/notifications/read-all` | POST | `src/app/api/notifications/read-all/route.ts` |
| 850 | `/notifications` | GET | `src/app/api/notifications/route.ts` |
| 851 | `/notifications/stream` | GET | `src/app/api/notifications/stream/route.ts` |
| 852 | `/occupancy/current` | GET | `src/app/api/occupancy/current/route.ts` |
| 853 | `/occupancy/history` | GET | `src/app/api/occupancy/history/route.ts` |
| 854 | `/occupancy/presence-matrix` | GET | `src/app/api/occupancy/presence-matrix/route.ts` |
| 855 | `/occupancy/stream` | GET | `src/app/api/occupancy/stream/route.ts` |
| 856 | `/oie/bridge/reply-or-recall` | POST | `src/app/api/oie/bridge/reply-or-recall/route.ts` |
| 857 | `/oie/harness` | POST | `src/app/api/oie/harness/route.ts` |
| 858 | `/oie/queue` | GET | `src/app/api/oie/queue/route.ts` |
| 859 | `/oie/rcrv/process` | POST | `src/app/api/oie/rcrv/process/route.ts` |
| 860 | `/oie/regulations/draft-and-lint` | POST | `src/app/api/oie/regulations/draft-and-lint/route.ts` |
| 861 | `/oie/results/publish-or-hold` | POST | `src/app/api/oie/results/publish-or-hold/route.ts` |
| 862 | `/oie/state` | GET | `src/app/api/oie/state/route.ts` |
| 863 | `/omniroute/usage` | GET | `src/app/api/omniroute/usage/route.ts` |
| 864 | `/onboarding/complete` | POST | `src/app/api/onboarding/complete/route.ts` |
| 865 | `/onboarding/next` | GET | `src/app/api/onboarding/next/route.ts` |
| 866 | `/onboarding/status` | GET | `src/app/api/onboarding/status/route.ts` |
| 867 | `/operator/advanced` | GET, POST | `src/app/api/operator/advanced/route.ts` |
| 868 | `/operator/claim-gate` | POST | `src/app/api/operator/claim-gate/route.ts` |
| 869 | `/operator/emergency-dispatch` | POST | `src/app/api/operator/emergency-dispatch/route.ts` |
| 870 | `/operator/entry-type` | POST | `src/app/api/operator/entry-type/route.ts` |
| 871 | `/operator/gate/device-health` | POST | `src/app/api/operator/gate/device-health/route.ts` |
| 872 | `/operator/kiosk-session` | GET, POST | `src/app/api/operator/kiosk-session/route.ts` |
| 873 | `/operator/last-scan` | GET | `src/app/api/operator/last-scan/route.ts` |
| 874 | `/operator/location` | POST | `src/app/api/operator/location/route.ts` |
| 875 | `/operator/lookup` | GET | `src/app/api/operator/lookup/route.ts` |
| 876 | `/operator/manual-entry` | GET, POST | `src/app/api/operator/manual-entry/route.ts` |
| 877 | `/operator/mode` | GET, POST | `src/app/api/operator/mode/route.ts` |
| 878 | `/operator/my-schedule` | GET | `src/app/api/operator/my-schedule/route.ts` |
| 879 | `/operator/passes/batch-verify` | POST | `src/app/api/operator/passes/batch-verify/route.ts` |
| 880 | `/operator/recent-scans/summary` | GET | `src/app/api/operator/recent-scans/summary/route.ts` |
| 881 | `/operator/register-thumbprint` | POST | `src/app/api/operator/register-thumbprint/route.ts` |
| 882 | `/operator/scans/[id]/category` | PATCH | `src/app/api/operator/scans/[id]/category/route.ts` |
| 883 | `/operator/scans/[id]/edits` | GET | `src/app/api/operator/scans/[id]/edits/route.ts` |
| 884 | `/operator/security-presence` | GET | `src/app/api/operator/security-presence/route.ts` |
| 885 | `/operator/stats/exit-reasons` | GET | `src/app/api/operator/stats/exit-reasons/route.ts` |
| 886 | `/operator/stats` | GET | `src/app/api/operator/stats/route.ts` |
| 887 | `/operator/stats/weekly` | GET | `src/app/api/operator/stats/weekly/route.ts` |
| 888 | `/operator/transactions` | GET | `src/app/api/operator/transactions/route.ts` |
| 889 | `/ops/caretaker/night-roll` | POST | `src/app/api/ops/caretaker/night-roll/route.ts` |
| 890 | `/ops/caretaker/ticket` | POST | `src/app/api/ops/caretaker/ticket/route.ts` |
| 891 | `/ops/harness` | POST | `src/app/api/ops/harness/route.ts` |
| 892 | `/ops/mess/lock-daily-rate` | POST | `src/app/api/ops/mess/lock-daily-rate/route.ts` |
| 893 | `/ops/state` | GET | `src/app/api/ops/state/route.ts` |
| 894 | `/ops/supervisor/dispatch` | POST | `src/app/api/ops/supervisor/dispatch/route.ts` |
| 895 | `/ops/supervisor/verify` | POST | `src/app/api/ops/supervisor/verify/route.ts` |
| 896 | `/ops/worker/task-action` | POST | `src/app/api/ops/worker/task-action/route.ts` |
| 897 | `/org-map` | GET | `src/app/api/org-map/route.ts` |
| 898 | `/parent/child-activity` | GET | `src/app/api/parent/child-activity/route.ts` |
| 899 | `/parent/leave/acknowledge` | POST | `src/app/api/parent/leave/acknowledge/route.ts` |
| 900 | `/parent/now` | GET | `src/app/api/parent/now/route.ts` |
| 901 | `/parent/weekly-digest` | GET | `src/app/api/parent/weekly-digest/route.ts` |
| 902 | `/parents/link` | POST | `src/app/api/parents/link/route.ts` |
| 903 | `/parents/me/children/[childId]/movements` | GET | `src/app/api/parents/me/children/[childId]/movements/route.ts` |
| 904 | `/parents/me/children/[childId]/passes` | GET | `src/app/api/parents/me/children/[childId]/passes/route.ts` |
| 905 | `/parents/me/children` | GET | `src/app/api/parents/me/children/route.ts` |
| 906 | `/parents/me/consent` | POST | `src/app/api/parents/me/consent/route.ts` |
| 907 | `/parents/me` | GET | `src/app/api/parents/me/route.ts` |
| 908 | `/parents` | GET, POST | `src/app/api/parents/route.ts` |
| 909 | `/passes/[passId]/action` | POST | `src/app/api/passes/[passId]/action/route.ts` |
| 910 | `/passes/[passId]/feedback` | POST | `src/app/api/passes/[passId]/feedback/route.ts` |
| 911 | `/passes/[passId]` | GET, PUT | `src/app/api/passes/[passId]/route.ts` |
| 912 | `/passes/[passId]/status` | GET | `src/app/api/passes/[passId]/status/route.ts` |
| 913 | `/passes` | GET, POST | `src/app/api/passes/route.ts` |
| 914 | `/permissions/[ticket]/amend` | POST | `src/app/api/permissions/[ticket]/amend/route.ts` |
| 915 | `/permissions/[ticket]/biometric` | POST | `src/app/api/permissions/[ticket]/biometric/route.ts` |
| 916 | `/permissions/[ticket]/can-act` | GET | `src/app/api/permissions/[ticket]/can-act/route.ts` |
| 917 | `/permissions/[ticket]/comments` | GET, POST | `src/app/api/permissions/[ticket]/comments/route.ts` |
| 918 | `/permissions/[ticket]/document` | GET | `src/app/api/permissions/[ticket]/document/route.ts` |
| 919 | `/permissions/[ticket]/document/verify` | GET | `src/app/api/permissions/[ticket]/document/verify/route.ts` |
| 920 | `/permissions/[ticket]/escalate` | POST | `src/app/api/permissions/[ticket]/escalate/route.ts` |
| 921 | `/permissions/[ticket]/forward` | POST | `src/app/api/permissions/[ticket]/forward/route.ts` |
| 922 | `/permissions/[ticket]/forward-bundle` | POST | `src/app/api/permissions/[ticket]/forward-bundle/route.ts` |
| 923 | `/permissions/[ticket]/qr` | GET | `src/app/api/permissions/[ticket]/qr/route.ts` |
| 924 | `/permissions/[ticket]/revoke` | POST | `src/app/api/permissions/[ticket]/revoke/route.ts` |
| 925 | `/permissions/[ticket]` | GET, PATCH | `src/app/api/permissions/[ticket]/route.ts` |
| 926 | `/permissions/[ticket]/sign` | POST | `src/app/api/permissions/[ticket]/sign/route.ts` |
| 927 | `/permissions/[ticket]/track` | GET | `src/app/api/permissions/[ticket]/track/route.ts` |
| 928 | `/permissions/[ticket]/upload` | POST | `src/app/api/permissions/[ticket]/upload/route.ts` |
| 929 | `/permissions/[ticket]/verify` | GET | `src/app/api/permissions/[ticket]/verify/route.ts` |
| 930 | `/permissions/active` | GET | `src/app/api/permissions/active/route.ts` |
| 931 | `/permissions/approved` | GET | `src/app/api/permissions/approved/route.ts` |
| 932 | `/permissions/bulk` | POST | `src/app/api/permissions/bulk/route.ts` |
| 933 | `/permissions/direct-generate` | POST | `src/app/api/permissions/direct-generate/route.ts` |
| 934 | `/permissions/export` | GET | `src/app/api/permissions/export/route.ts` |
| 935 | `/permissions/my-counts` | GET | `src/app/api/permissions/my-counts/route.ts` |
| 936 | `/permissions/preview` | POST | `src/app/api/permissions/preview/route.ts` |
| 937 | `/permissions` | GET, POST | `src/app/api/permissions/route.ts` |
| 938 | `/persons/[uniqueId]/history/csv` | GET | `src/app/api/persons/[uniqueId]/history/csv/route.ts` |
| 939 | `/persons/[uniqueId]/history` | GET | `src/app/api/persons/[uniqueId]/history/route.ts` |
| 940 | `/persons/[uniqueId]` | GET | `src/app/api/persons/[uniqueId]/route.ts` |
| 941 | `/persons` | GET, POST, PATCH, DELETE | `src/app/api/persons/route.ts` |
| 942 | `/policy/verification-runs` | GET | `src/app/api/policy/verification-runs/route.ts` |
| 943 | `/positions/[id]/occupants` | POST | `src/app/api/positions/[id]/occupants/route.ts` |
| 944 | `/positions/[id]` | GET | `src/app/api/positions/[id]/route.ts` |
| 945 | `/positions` | GET | `src/app/api/positions/route.ts` |
| 946 | `/preferences` | GET, PATCH | `src/app/api/preferences/route.ts` |
| 947 | `/preferences/theme` | GET, PATCH | `src/app/api/preferences/theme/route.ts` |
| 948 | `/presence/list` | GET | `src/app/api/presence/list/route.ts` |
| 949 | `/presence/matrix` | GET | `src/app/api/presence/matrix/route.ts` |
| 950 | `/presence/person/[id]/timeline` | GET | `src/app/api/presence/person/[id]/timeline/route.ts` |
| 951 | `/presence/taxonomy-tree` | GET | `src/app/api/presence/taxonomy-tree/route.ts` |
| 952 | `/presence/uncategorized/[personId]/categorize` | POST | `src/app/api/presence/uncategorized/[personId]/categorize/route.ts` |
| 953 | `/presence/uncategorized` | GET | `src/app/api/presence/uncategorized/route.ts` |
| 954 | `/principal/attention` | GET, POST | `src/app/api/principal/attention/route.ts` |
| 955 | `/principal/audit/[id]` | GET | `src/app/api/principal/audit/[id]/route.ts` |
| 956 | `/principal/audit` | GET | `src/app/api/principal/audit/route.ts` |
| 957 | `/principal/catch-up` | GET | `src/app/api/principal/catch-up/route.ts` |
| 958 | `/principal/class-attendance` | GET | `src/app/api/principal/class-attendance/route.ts` |
| 959 | `/principal/contents` | GET, POST | `src/app/api/principal/contents/route.ts` |
| 960 | `/principal/contents/upload` | POST | `src/app/api/principal/contents/upload/route.ts` |
| 961 | `/principal/dashboard` | GET | `src/app/api/principal/dashboard/route.ts` |
| 962 | `/principal/decisions/[id]` | GET | `src/app/api/principal/decisions/[id]/route.ts` |
| 963 | `/principal/decisions` | GET | `src/app/api/principal/decisions/route.ts` |
| 964 | `/principal/delegations/[id]` | GET | `src/app/api/principal/delegations/[id]/route.ts` |
| 965 | `/principal/delegations` | GET, POST | `src/app/api/principal/delegations/route.ts` |
| 966 | `/principal/digest` | GET | `src/app/api/principal/digest/route.ts` |
| 967 | `/principal/emergency/[id]` | GET | `src/app/api/principal/emergency/[id]/route.ts` |
| 968 | `/principal/emergency` | GET | `src/app/api/principal/emergency/route.ts` |
| 969 | `/principal/escalations/[id]/resolve` | POST | `src/app/api/principal/escalations/[id]/resolve/route.ts` |
| 970 | `/principal/escalations/[id]` | GET | `src/app/api/principal/escalations/[id]/route.ts` |
| 971 | `/principal/escalations` | GET | `src/app/api/principal/escalations/route.ts` |
| 972 | `/principal/governance/analytics` | GET | `src/app/api/principal/governance/analytics/route.ts` |
| 973 | `/principal/governance/case-documents` | GET | `src/app/api/principal/governance/case-documents/route.ts` |
| 974 | `/principal/harness` | POST | `src/app/api/principal/harness/route.ts` |
| 975 | `/principal/inbound/[flagId]/respond` | POST | `src/app/api/principal/inbound/[flagId]/respond/route.ts` |
| 976 | `/principal/inbound` | GET | `src/app/api/principal/inbound/route.ts` |
| 977 | `/principal/inbox/review` | GET | `src/app/api/principal/inbox/review/route.ts` |
| 978 | `/principal/operations` | GET | `src/app/api/principal/operations/route.ts` |
| 979 | `/principal/policy/lint-and-dryrun` | POST | `src/app/api/principal/policy/lint-and-dryrun/route.ts` |
| 980 | `/principal/policy/publish-or-rollback` | POST | `src/app/api/principal/policy/publish-or-rollback/route.ts` |
| 981 | `/principal/quorum/sign` | POST | `src/app/api/principal/quorum/sign/route.ts` |
| 982 | `/principal/retention` | GET | `src/app/api/principal/retention/route.ts` |
| 983 | `/principal/role-activity` | GET | `src/app/api/principal/role-activity/route.ts` |
| 984 | `/principal/role-context` | GET | `src/app/api/principal/role-context/route.ts` |
| 985 | `/principal/rollover/execute` | POST | `src/app/api/principal/rollover/execute/route.ts` |
| 986 | `/principal/sla-heatmap` | GET | `src/app/api/principal/sla-heatmap/route.ts` |
| 987 | `/principal/staff/[id]` | GET | `src/app/api/principal/staff/[id]/route.ts` |
| 988 | `/principal/state` | GET | `src/app/api/principal/state/route.ts` |
| 989 | `/principal/student-overview/matrix` | GET | `src/app/api/principal/student-overview/matrix/route.ts` |
| 990 | `/principal/student-overview` | GET | `src/app/api/principal/student-overview/route.ts` |
| 991 | `/principal/students/[id]/requests` | GET | `src/app/api/principal/students/[id]/requests/route.ts` |
| 992 | `/principal/students/[id]` | GET | `src/app/api/principal/students/[id]/route.ts` |
| 993 | `/principal/week-digest` | GET | `src/app/api/principal/week-digest/route.ts` |
| 994 | `/profile` | GET, PATCH | `src/app/api/profile/route.ts` |
| 995 | `/profiles/[userId]` | GET | `src/app/api/profiles/[userId]/route.ts` |
| 996 | `/qr/me/identity` | GET | `src/app/api/qr/me/identity/route.ts` |
| 997 | `/qr/me/rotating` | GET | `src/app/api/qr/me/rotating/route.ts` |
| 998 | `/qr/verify` | POST | `src/app/api/qr/verify/route.ts` |
| 999 | `/question-pool` | GET, POST | `src/app/api/question-pool/route.ts` |
| 1000 | `/reconciliation/anomalies/[id]/action` | POST | `src/app/api/reconciliation/anomalies/[id]/action/route.ts` |
| 1001 | `/reconciliation/anomalies` | GET | `src/app/api/reconciliation/anomalies/route.ts` |
| 1002 | `/records/me` | GET | `src/app/api/records/me/route.ts` |
| 1003 | `/ref/categories` | GET | `src/app/api/ref/categories/route.ts` |
| 1004 | `/registrations/[id]/decision` | POST | `src/app/api/registrations/[id]/decision/route.ts` |
| 1005 | `/registrations/options` | GET | `src/app/api/registrations/options/route.ts` |
| 1006 | `/registrations/submit` | POST | `src/app/api/registrations/submit/route.ts` |
| 1007 | `/regulations/publish/dry-run` | GET, POST | `src/app/api/regulations/publish/dry-run/route.ts` |
| 1008 | `/regulations/publish` | POST | `src/app/api/regulations/publish/route.ts` |
| 1009 | `/resources/categories` | GET, POST, DELETE | `src/app/api/resources/categories/route.ts` |
| 1010 | `/resources/curriculum` | GET, POST, PATCH, DELETE | `src/app/api/resources/curriculum/route.ts` |
| 1011 | `/resources/download` | GET | `src/app/api/resources/download/route.ts` |
| 1012 | `/resources/items` | GET, POST, PATCH, DELETE | `src/app/api/resources/items/route.ts` |
| 1013 | `/resources/items/search` | GET | `src/app/api/resources/items/search/route.ts` |
| 1014 | `/resources/permissions` | GET, POST | `src/app/api/resources/permissions/route.ts` |
| 1015 | `/resources/preview` | GET | `src/app/api/resources/preview/route.ts` |
| 1016 | `/resources/spaces` | GET, POST | `src/app/api/resources/spaces/route.ts` |
| 1017 | `/role-assessments/complete` | POST | `src/app/api/role-assessments/complete/route.ts` |
| 1018 | `/role-assessments/status` | GET | `src/app/api/role-assessments/status/route.ts` |
| 1019 | `/roles-graph` | GET | `src/app/api/roles-graph/route.ts` |
| 1020 | `/rules` | GET, POST | `src/app/api/rules/route.ts` |
| 1021 | `/scans/apply` | POST | `src/app/api/scans/apply/route.ts` |
| 1022 | `/scans/extract` | POST | `src/app/api/scans/extract/route.ts` |
| 1023 | `/schedules/exceptions` | GET, POST | `src/app/api/schedules/exceptions/route.ts` |
| 1024 | `/security/gates/[gateId]/logs` | GET | `src/app/api/security/gates/[gateId]/logs/route.ts` |
| 1025 | `/security/gates/[gateId]/logs.csv` | GET | `src/app/api/security/gates/[gateId]/logs.csv/route.ts` |
| 1026 | `/security/live` | GET | `src/app/api/security/live/route.ts` |
| 1027 | `/security/locations` | GET, POST, PATCH, DELETE | `src/app/api/security/locations/route.ts` |
| 1028 | `/security/notify` | POST | `src/app/api/security/notify/route.ts` |
| 1029 | `/security/ping` | POST | `src/app/api/security/ping/route.ts` |
| 1030 | `/security/posts` | GET, POST, PATCH, DELETE | `src/app/api/security/posts/route.ts` |
| 1031 | `/security/presence-ping` | POST | `src/app/api/security/presence-ping/route.ts` |
| 1032 | `/security/protocols` | GET, POST | `src/app/api/security/protocols/route.ts` |
| 1033 | `/security/shifts/[id]/assignments/[aid]` | PATCH, DELETE | `src/app/api/security/shifts/[id]/assignments/[aid]/route.ts` |
| 1034 | `/security/shifts/[id]/assignments` | GET, POST | `src/app/api/security/shifts/[id]/assignments/route.ts` |
| 1035 | `/security/shifts/[id]/close` | POST | `src/app/api/security/shifts/[id]/close/route.ts` |
| 1036 | `/security/shifts/extra` | POST | `src/app/api/security/shifts/extra/route.ts` |
| 1037 | `/security/shifts/handover/[id]/accept` | POST | `src/app/api/security/shifts/handover/[id]/accept/route.ts` |
| 1038 | `/security/shifts/handover` | GET, POST | `src/app/api/security/shifts/handover/route.ts` |
| 1039 | `/security/shifts/pending-slots` | GET | `src/app/api/security/shifts/pending-slots/route.ts` |
| 1040 | `/security/shifts/publish` | POST | `src/app/api/security/shifts/publish/route.ts` |
| 1041 | `/security/shifts` | GET | `src/app/api/security/shifts/route.ts` |
| 1042 | `/security/shifts/templates` | GET, POST, PATCH | `src/app/api/security/shifts/templates/route.ts` |
| 1043 | `/security/stats` | GET | `src/app/api/security/stats/route.ts` |
| 1044 | `/sessions/[id]/messages` | GET, DELETE | `src/app/api/sessions/[id]/messages/route.ts` |
| 1045 | `/sessions` | GET, POST | `src/app/api/sessions/route.ts` |
| 1046 | `/sos/[id]/cancel` | POST | `src/app/api/sos/[id]/cancel/route.ts` |
| 1047 | `/sos/[id]/dispatch/[did]/accept` | POST | `src/app/api/sos/[id]/dispatch/[did]/accept/route.ts` |
| 1048 | `/sos/[id]/dispatch/[did]/cleared` | POST | `src/app/api/sos/[id]/dispatch/[did]/cleared/route.ts` |
| 1049 | `/sos/[id]/dispatch/[did]/decline` | POST | `src/app/api/sos/[id]/dispatch/[did]/decline/route.ts` |
| 1050 | `/sos/[id]/dispatch/[did]/en_route` | POST | `src/app/api/sos/[id]/dispatch/[did]/en_route/route.ts` |
| 1051 | `/sos/[id]/dispatch/[did]/on_scene` | POST | `src/app/api/sos/[id]/dispatch/[did]/on_scene/route.ts` |
| 1052 | `/sos/[id]/note` | POST | `src/app/api/sos/[id]/note/route.ts` |
| 1053 | `/sos/[id]` | GET | `src/app/api/sos/[id]/route.ts` |
| 1054 | `/sos/me` | GET | `src/app/api/sos/me/route.ts` |
| 1055 | `/sos` | POST | `src/app/api/sos/route.ts` |
| 1056 | `/staff/ai/attendance/execute` | POST | `src/app/api/staff/ai/attendance/execute/route.ts` |
| 1057 | `/staff/ai/attendance/prepare` | POST | `src/app/api/staff/ai/attendance/prepare/route.ts` |
| 1058 | `/staff/ai/confirm` | POST | `src/app/api/staff/ai/confirm/route.ts` |
| 1059 | `/staff/ai/duties/execute` | POST | `src/app/api/staff/ai/duties/execute/route.ts` |
| 1060 | `/staff/ai/duties/prepare` | POST | `src/app/api/staff/ai/duties/prepare/route.ts` |
| 1061 | `/staff/ai/evidence` | POST | `src/app/api/staff/ai/evidence/route.ts` |
| 1062 | `/staff/ai/mission/[missionId]` | GET | `src/app/api/staff/ai/mission/[missionId]/route.ts` |
| 1063 | `/staff/ai/requests/execute` | POST | `src/app/api/staff/ai/requests/execute/route.ts` |
| 1064 | `/staff/ai/requests/prepare` | POST | `src/app/api/staff/ai/requests/prepare/route.ts` |
| 1065 | `/staff/attendance/check-in` | POST | `src/app/api/staff/attendance/check-in/route.ts` |
| 1066 | `/staff/attendance/check-out` | POST | `src/app/api/staff/attendance/check-out/route.ts` |
| 1067 | `/staff/attendance/missed-scan` | POST | `src/app/api/staff/attendance/missed-scan/route.ts` |
| 1068 | `/staff/attendance/movement` | GET | `src/app/api/staff/attendance/movement/route.ts` |
| 1069 | `/staff/attendance` | GET | `src/app/api/staff/attendance/route.ts` |
| 1070 | `/staff/attendance-exceptions` | GET | `src/app/api/staff/attendance-exceptions/route.ts` |
| 1071 | `/staff/attendance-intervals` | GET | `src/app/api/staff/attendance-intervals/route.ts` |
| 1072 | `/staff/circulars/[announcementId]/acknowledge` | POST | `src/app/api/staff/circulars/[announcementId]/acknowledge/route.ts` |
| 1073 | `/staff/circulars` | GET | `src/app/api/staff/circulars/route.ts` |
| 1074 | `/staff/history` | GET | `src/app/api/staff/history/route.ts` |
| 1075 | `/staff/import` | POST | `src/app/api/staff/import/route.ts` |
| 1076 | `/staff/my-day` | GET | `src/app/api/staff/my-day/route.ts` |
| 1077 | `/staff/notifications` | GET, POST | `src/app/api/staff/notifications/route.ts` |
| 1078 | `/staff/profile` | GET, PUT | `src/app/api/staff/profile/route.ts` |
| 1079 | `/staff/register` | GET | `src/app/api/staff/register/route.ts` |
| 1080 | `/staff/requests/[requestId]/action` | POST | `src/app/api/staff/requests/[requestId]/action/route.ts` |
| 1081 | `/staff/requests` | GET, POST | `src/app/api/staff/requests/route.ts` |
| 1082 | `/staff/requests-status` | GET | `src/app/api/staff/requests-status/route.ts` |
| 1083 | `/staff/roster` | GET | `src/app/api/staff/roster/route.ts` |
| 1084 | `/staff/stats` | GET | `src/app/api/staff/stats/route.ts` |
| 1085 | `/staff/tasks/[taskId]/action` | POST | `src/app/api/staff/tasks/[taskId]/action/route.ts` |
| 1086 | `/staff/tasks/[taskId]` | GET | `src/app/api/staff/tasks/[taskId]/route.ts` |
| 1087 | `/staff/tasks/list` | GET | `src/app/api/staff/tasks/list/route.ts` |
| 1088 | `/staff/workplace` | GET, POST | `src/app/api/staff/workplace/route.ts` |
| 1089 | `/status` | GET | `src/app/api/status/route.ts` |
| 1090 | `/student/academic-plan` | GET, POST | `src/app/api/student/academic-plan/route.ts` |
| 1091 | `/student/assignments/[id]/dispute` | POST | `src/app/api/student/assignments/[id]/dispute/route.ts` |
| 1092 | `/student/assignments` | GET | `src/app/api/student/assignments/route.ts` |
| 1093 | `/student/attendance/condonation` | GET, POST | `src/app/api/student/attendance/condonation/route.ts` |
| 1094 | `/student/attendance/dispute` | POST | `src/app/api/student/attendance/dispute/route.ts` |
| 1095 | `/student/attendance/heatmap` | GET | `src/app/api/student/attendance/heatmap/route.ts` |
| 1096 | `/student/attendance/live` | GET, POST | `src/app/api/student/attendance/live/route.ts` |
| 1097 | `/student/attendance/logs` | GET | `src/app/api/student/attendance/logs/route.ts` |
| 1098 | `/student/attendance/overview` | GET | `src/app/api/student/attendance/overview/route.ts` |
| 1099 | `/student/attendance` | GET | `src/app/api/student/attendance/route.ts` |
| 1100 | `/student/attendance/threshold` | GET | `src/app/api/student/attendance/threshold/route.ts` |
| 1101 | `/student/attendance-calendar` | GET | `src/app/api/student/attendance-calendar/route.ts` |
| 1102 | `/student/capabilities` | GET | `src/app/api/student/capabilities/route.ts` |
| 1103 | `/student/class-confirmations/today` | GET | `src/app/api/student/class-confirmations/today/route.ts` |
| 1104 | `/student/curfew-acknowledge` | POST | `src/app/api/student/curfew-acknowledge/route.ts` |
| 1105 | `/student/dashboard` | GET | `src/app/api/student/dashboard/route.ts` |
| 1106 | `/student/emergency-alert` | POST | `src/app/api/student/emergency-alert/route.ts` |
| 1107 | `/student/facility-feedback` | GET, POST | `src/app/api/student/facility-feedback/route.ts` |
| 1108 | `/student/fees` | GET, POST | `src/app/api/student/fees/route.ts` |
| 1109 | `/student/guardian` | GET | `src/app/api/student/guardian/route.ts` |
| 1110 | `/student/guardian-link` | GET, POST | `src/app/api/student/guardian-link/route.ts` |
| 1111 | `/student/identity` | PATCH | `src/app/api/student/identity/route.ts` |
| 1112 | `/student/insights` | GET | `src/app/api/student/insights/route.ts` |
| 1113 | `/student/leave` | GET, POST | `src/app/api/student/leave/route.ts` |
| 1114 | `/student/library` | GET | `src/app/api/student/library/route.ts` |
| 1115 | `/student/marks/dispute` | POST | `src/app/api/student/marks/dispute/route.ts` |
| 1116 | `/student/marks` | GET | `src/app/api/student/marks/route.ts` |
| 1117 | `/student/me/class` | GET | `src/app/api/student/me/class/route.ts` |
| 1118 | `/student/meal-opt-out/[id]` | DELETE | `src/app/api/student/meal-opt-out/[id]/route.ts` |
| 1119 | `/student/meal-opt-out` | GET, POST | `src/app/api/student/meal-opt-out/route.ts` |
| 1120 | `/student/mentor` | GET | `src/app/api/student/mentor/route.ts` |
| 1121 | `/student/mess-bill` | GET | `src/app/api/student/mess-bill/route.ts` |
| 1122 | `/student/next-exam` | GET | `src/app/api/student/next-exam/route.ts` |
| 1123 | `/student/parent-visits` | GET, POST | `src/app/api/student/parent-visits/route.ts` |
| 1124 | `/student/pass-profile` | GET | `src/app/api/student/pass-profile/route.ts` |
| 1125 | `/student/period-feedback` | GET, POST | `src/app/api/student/period-feedback/route.ts` |
| 1126 | `/student/registration` | GET, POST | `src/app/api/student/registration/route.ts` |
| 1127 | `/student/registration/upload` | POST | `src/app/api/student/registration/upload/route.ts` |
| 1128 | `/student/scholarships` | GET | `src/app/api/student/scholarships/route.ts` |
| 1129 | `/student/security-presence` | POST | `src/app/api/student/security-presence/route.ts` |
| 1130 | `/student/session-distribution` | GET | `src/app/api/student/session-distribution/route.ts` |
| 1131 | `/student/session-overview` | GET | `src/app/api/student/session-overview/route.ts` |
| 1132 | `/student/state` | GET | `src/app/api/student/state/route.ts` |
| 1133 | `/student/subject-detail` | GET | `src/app/api/student/subject-detail/route.ts` |
| 1134 | `/student/timetable` | GET | `src/app/api/student/timetable/route.ts` |
| 1135 | `/students/[id]/academic-history` | GET | `src/app/api/students/[id]/academic-history/route.ts` |
| 1136 | `/students/[id]/attendance` | GET | `src/app/api/students/[id]/attendance/route.ts` |
| 1137 | `/students/[id]/history` | GET | `src/app/api/students/[id]/history/route.ts` |
| 1138 | `/students/[id]/movement-stop` | POST | `src/app/api/students/[id]/movement-stop/route.ts` |
| 1139 | `/students/[id]/movements` | GET | `src/app/api/students/[id]/movements/route.ts` |
| 1140 | `/students/[id]/overview` | GET | `src/app/api/students/[id]/overview/route.ts` |
| 1141 | `/students/[id]` | GET, PATCH, DELETE | `src/app/api/students/[id]/route.ts` |
| 1142 | `/students/extended-absence` | GET | `src/app/api/students/extended-absence/route.ts` |
| 1143 | `/students/me/class` | GET | `src/app/api/students/me/class/route.ts` |
| 1144 | `/students/me/guardian` | GET | `src/app/api/students/me/guardian/route.ts` |
| 1145 | `/students/qr-token` | GET | `src/app/api/students/qr-token/route.ts` |
| 1146 | `/students/register` | GET | `src/app/api/students/register/route.ts` |
| 1147 | `/students` | GET | `src/app/api/students/route.ts` |
| 1148 | `/students/stats` | GET | `src/app/api/students/stats/route.ts` |
| 1149 | `/students/weekly-attendance` | GET | `src/app/api/students/weekly-attendance/route.ts` |
| 1150 | `/supervisor/assignees` | GET | `src/app/api/supervisor/assignees/route.ts` |
| 1151 | `/supervisor/assistance` | GET, POST | `src/app/api/supervisor/assistance/route.ts` |
| 1152 | `/supervisor/claim-codes` | GET, POST, DELETE | `src/app/api/supervisor/claim-codes/route.ts` |
| 1153 | `/supervisor/coverage-summary` | GET | `src/app/api/supervisor/coverage-summary/route.ts` |
| 1154 | `/supervisor/curfew` | GET | `src/app/api/supervisor/curfew/route.ts` |
| 1155 | `/supervisor/dashboard` | GET | `src/app/api/supervisor/dashboard/route.ts` |
| 1156 | `/supervisor/escalations` | GET | `src/app/api/supervisor/escalations/route.ts` |
| 1157 | `/supervisor/exceptions` | GET | `src/app/api/supervisor/exceptions/route.ts` |
| 1158 | `/supervisor/feedback` | GET, POST | `src/app/api/supervisor/feedback/route.ts` |
| 1159 | `/supervisor/gate-live` | GET | `src/app/api/supervisor/gate-live/route.ts` |
| 1160 | `/supervisor/gates/devices/replace` | POST | `src/app/api/supervisor/gates/devices/replace/route.ts` |
| 1161 | `/supervisor/gates/events` | GET | `src/app/api/supervisor/gates/events/route.ts` |
| 1162 | `/supervisor/gates/hardware-health` | GET | `src/app/api/supervisor/gates/hardware-health/route.ts` |
| 1163 | `/supervisor/gates/headcount` | GET | `src/app/api/supervisor/gates/headcount/route.ts` |
| 1164 | `/supervisor/guard-posts/audit` | GET | `src/app/api/supervisor/guard-posts/audit/route.ts` |
| 1165 | `/supervisor/guard-posts` | GET, POST, PATCH, DELETE | `src/app/api/supervisor/guard-posts/route.ts` |
| 1166 | `/supervisor/guards/live` | GET | `src/app/api/supervisor/guards/live/route.ts` |
| 1167 | `/supervisor/location-map` | GET | `src/app/api/supervisor/location-map/route.ts` |
| 1168 | `/supervisor/reports/csv` | GET | `src/app/api/supervisor/reports/csv/route.ts` |
| 1169 | `/supervisor/retention` | GET | `src/app/api/supervisor/retention/route.ts` |
| 1170 | `/supervisor/security-presence/history` | GET | `src/app/api/supervisor/security-presence/history/route.ts` |
| 1171 | `/supervisor/shift/handover` | GET, POST | `src/app/api/supervisor/shift/handover/route.ts` |
| 1172 | `/supervisor/shift/history` | GET | `src/app/api/supervisor/shift/history/route.ts` |
| 1173 | `/supervisor/shift/live` | GET | `src/app/api/supervisor/shift/live/route.ts` |
| 1174 | `/supervisor/shift` | GET, POST | `src/app/api/supervisor/shift/route.ts` |
| 1175 | `/supervisor/team/assignments` | GET, POST | `src/app/api/supervisor/team/assignments/route.ts` |
| 1176 | `/supervisor/team/posts` | GET | `src/app/api/supervisor/team/posts/route.ts` |
| 1177 | `/supervisor/team/shifts` | GET | `src/app/api/supervisor/team/shifts/route.ts` |
| 1178 | `/supervisor/team/workers` | GET | `src/app/api/supervisor/team/workers/route.ts` |
| 1179 | `/supervisor/team-roster` | GET | `src/app/api/supervisor/team-roster/route.ts` |
| 1180 | `/supervisor/visitors/overstay` | GET | `src/app/api/supervisor/visitors/overstay/route.ts` |
| 1181 | `/supervisor/visitors/pre-register` | GET, POST | `src/app/api/supervisor/visitors/pre-register/route.ts` |
| 1182 | `/supervisor/visitors/watchlist` | GET, POST | `src/app/api/supervisor/visitors/watchlist/route.ts` |
| 1183 | `/supervisor/workers/[id]` | GET | `src/app/api/supervisor/workers/[id]/route.ts` |
| 1184 | `/supervisor/workers` | GET | `src/app/api/supervisor/workers/route.ts` |
| 1185 | `/support/tickets/[id]/comments` | GET, POST | `src/app/api/support/tickets/[id]/comments/route.ts` |
| 1186 | `/support/tickets/[id]` | PATCH | `src/app/api/support/tickets/[id]/route.ts` |
| 1187 | `/support/tickets` | GET, POST | `src/app/api/support/tickets/route.ts` |
| 1188 | `/sysadmin/actions/[id]/approve` | POST | `src/app/api/sysadmin/actions/[id]/approve/route.ts` |
| 1189 | `/sysadmin/actions/[id]` | PATCH | `src/app/api/sysadmin/actions/[id]/route.ts` |
| 1190 | `/sysadmin/actions` | GET | `src/app/api/sysadmin/actions/route.ts` |
| 1191 | `/sysadmin/adapters/upsert-or-test` | POST | `src/app/api/sysadmin/adapters/upsert-or-test/route.ts` |
| 1192 | `/sysadmin/agent-traces` | GET | `src/app/api/sysadmin/agent-traces/route.ts` |
| 1193 | `/sysadmin/application-health` | GET | `src/app/api/sysadmin/application-health/route.ts` |
| 1194 | `/sysadmin/approvals/two-person` | GET, POST | `src/app/api/sysadmin/approvals/two-person/route.ts` |
| 1195 | `/sysadmin/assignments/[id]/history` | GET | `src/app/api/sysadmin/assignments/[id]/history/route.ts` |
| 1196 | `/sysadmin/assignments/[id]` | PATCH, DELETE | `src/app/api/sysadmin/assignments/[id]/route.ts` |
| 1197 | `/sysadmin/assignments` | GET, POST | `src/app/api/sysadmin/assignments/route.ts` |
| 1198 | `/sysadmin/automation-controls/[id]` | PATCH | `src/app/api/sysadmin/automation-controls/[id]/route.ts` |
| 1199 | `/sysadmin/automation-controls` | GET | `src/app/api/sysadmin/automation-controls/route.ts` |
| 1200 | `/sysadmin/autonomous-cejos` | GET, POST | `src/app/api/sysadmin/autonomous-cejos/route.ts` |
| 1201 | `/sysadmin/autopilot` | GET, POST | `src/app/api/sysadmin/autopilot/route.ts` |
| 1202 | `/sysadmin/autopilot/universityos` | GET | `src/app/api/sysadmin/autopilot/universityos/route.ts` |
| 1203 | `/sysadmin/backup-maintenance-center` | GET, POST | `src/app/api/sysadmin/backup-maintenance-center/route.ts` |
| 1204 | `/sysadmin/backup-repo` | GET, POST | `src/app/api/sysadmin/backup-repo/route.ts` |
| 1205 | `/sysadmin/backup-status` | GET | `src/app/api/sysadmin/backup-status/route.ts` |
| 1206 | `/sysadmin/bot/anomaly` | GET, POST | `src/app/api/sysadmin/bot/anomaly/route.ts` |
| 1207 | `/sysadmin/center` | GET, POST | `src/app/api/sysadmin/center/route.ts` |
| 1208 | `/sysadmin/conduct` | GET | `src/app/api/sysadmin/conduct/route.ts` |
| 1209 | `/sysadmin/database-health` | GET | `src/app/api/sysadmin/database-health/route.ts` |
| 1210 | `/sysadmin/deployments` | GET | `src/app/api/sysadmin/deployments/route.ts` |
| 1211 | `/sysadmin/domains/monthly-review` | GET | `src/app/api/sysadmin/domains/monthly-review/route.ts` |
| 1212 | `/sysadmin/drills/rearm/[id]/approve` | POST | `src/app/api/sysadmin/drills/rearm/[id]/approve/route.ts` |
| 1213 | `/sysadmin/drills/rearm` | GET, POST | `src/app/api/sysadmin/drills/rearm/route.ts` |
| 1214 | `/sysadmin/drills` | GET | `src/app/api/sysadmin/drills/route.ts` |
| 1215 | `/sysadmin/feature-flags` | GET | `src/app/api/sysadmin/feature-flags/route.ts` |
| 1216 | `/sysadmin/forecasts` | GET | `src/app/api/sysadmin/forecasts/route.ts` |
| 1217 | `/sysadmin/form-schemas` | POST | `src/app/api/sysadmin/form-schemas/route.ts` |
| 1218 | `/sysadmin/grafana/embed` | GET | `src/app/api/sysadmin/grafana/embed/route.ts` |
| 1219 | `/sysadmin/grafana/health` | GET | `src/app/api/sysadmin/grafana/health/route.ts` |
| 1220 | `/sysadmin/harness` | POST | `src/app/api/sysadmin/harness/route.ts` |
| 1221 | `/sysadmin/infrastructure` | GET | `src/app/api/sysadmin/infrastructure/route.ts` |
| 1222 | `/sysadmin/intelligence/actions` | POST | `src/app/api/sysadmin/intelligence/actions/route.ts` |
| 1223 | `/sysadmin/intelligence` | GET | `src/app/api/sysadmin/intelligence/route.ts` |
| 1224 | `/sysadmin/logs` | GET | `src/app/api/sysadmin/logs/route.ts` |
| 1225 | `/sysadmin/loki-logs` | GET | `src/app/api/sysadmin/loki-logs/route.ts` |
| 1226 | `/sysadmin/mess/overview` | GET | `src/app/api/sysadmin/mess/overview/route.ts` |
| 1227 | `/sysadmin/modules` | GET | `src/app/api/sysadmin/modules/route.ts` |
| 1228 | `/sysadmin/network` | GET | `src/app/api/sysadmin/network/route.ts` |
| 1229 | `/sysadmin/operations/agent-status` | GET | `src/app/api/sysadmin/operations/agent-status/route.ts` |
| 1230 | `/sysadmin/operations` | POST | `src/app/api/sysadmin/operations/route.ts` |
| 1231 | `/sysadmin/outbox/replay` | POST | `src/app/api/sysadmin/outbox/replay/route.ts` |
| 1232 | `/sysadmin/policy-console/dry-run-verify` | POST | `src/app/api/sysadmin/policy-console/dry-run-verify/route.ts` |
| 1233 | `/sysadmin/policy-console` | GET, POST | `src/app/api/sysadmin/policy-console/route.ts` |
| 1234 | `/sysadmin/quorum/cosign` | POST | `src/app/api/sysadmin/quorum/cosign/route.ts` |
| 1235 | `/sysadmin/recovery` | GET, POST | `src/app/api/sysadmin/recovery/route.ts` |
| 1236 | `/sysadmin/redis` | GET | `src/app/api/sysadmin/redis/route.ts` |
| 1237 | `/sysadmin/redis-worker` | GET | `src/app/api/sysadmin/redis-worker/route.ts` |
| 1238 | `/sysadmin/regulation/clone` | POST | `src/app/api/sysadmin/regulation/clone/route.ts` |
| 1239 | `/sysadmin/regulations/clone` | POST | `src/app/api/sysadmin/regulations/clone/route.ts` |
| 1240 | `/sysadmin/rls/drift` | GET | `src/app/api/sysadmin/rls/drift/route.ts` |
| 1241 | `/sysadmin/runtime/update` | POST | `src/app/api/sysadmin/runtime/update/route.ts` |
| 1242 | `/sysadmin/s5-power-schedule` | GET, POST | `src/app/api/sysadmin/s5-power-schedule/route.ts` |
| 1243 | `/sysadmin/security-posture` | GET | `src/app/api/sysadmin/security-posture/route.ts` |
| 1244 | `/sysadmin/sentinel/incidents` | GET, POST | `src/app/api/sysadmin/sentinel/incidents/route.ts` |
| 1245 | `/sysadmin/sentinel/rules` | GET | `src/app/api/sysadmin/sentinel/rules/route.ts` |
| 1246 | `/sysadmin/sentinel/sweep` | GET | `src/app/api/sysadmin/sentinel/sweep/route.ts` |
| 1247 | `/sysadmin/services` | GET | `src/app/api/sysadmin/services/route.ts` |
| 1248 | `/sysadmin/sso/role-mapping` | GET | `src/app/api/sysadmin/sso/role-mapping/route.ts` |
| 1249 | `/sysadmin/state` | GET | `src/app/api/sysadmin/state/route.ts` |
| 1250 | `/sysadmin/storage-devices` | GET, POST | `src/app/api/sysadmin/storage-devices/route.ts` |
| 1251 | `/sysadmin/topology/execute` | POST | `src/app/api/sysadmin/topology/execute/route.ts` |
| 1252 | `/sysadmin/topology/manage` | POST | `src/app/api/sysadmin/topology/manage/route.ts` |
| 1253 | `/sysadmin/topology` | GET, POST | `src/app/api/sysadmin/topology/route.ts` |
| 1254 | `/sysadmin/usb-discovery` | GET | `src/app/api/sysadmin/usb-discovery/route.ts` |
| 1255 | `/sysadmin/worker-jobs` | GET | `src/app/api/sysadmin/worker-jobs/route.ts` |
| 1256 | `/sysadmin/workspace-presets` | GET, POST | `src/app/api/sysadmin/workspace-presets/route.ts` |
| 1257 | `/system/config` | GET, PATCH | `src/app/api/system/config/route.ts` |
| 1258 | `/teaching-bindings` | GET | `src/app/api/teaching-bindings/route.ts` |
| 1259 | `/telegram/webhook` | POST | `src/app/api/telegram/webhook/route.ts` |
| 1260 | `/tpo/alumni/transition` | POST | `src/app/api/tpo/alumni/transition/route.ts` |
| 1261 | `/tpo/applications/[id]` | GET, POST | `src/app/api/tpo/applications/[id]/route.ts` |
| 1262 | `/tpo/applications/external-open` | POST | `src/app/api/tpo/applications/external-open/route.ts` |
| 1263 | `/tpo/applications` | GET, POST | `src/app/api/tpo/applications/route.ts` |
| 1264 | `/tpo/approve` | POST | `src/app/api/tpo/approve/route.ts` |
| 1265 | `/tpo/audit/events` | GET | `src/app/api/tpo/audit/events/route.ts` |
| 1266 | `/tpo/circular-extractions` | GET, POST | `src/app/api/tpo/circular-extractions/route.ts` |
| 1267 | `/tpo/companies` | GET, POST | `src/app/api/tpo/companies/route.ts` |
| 1268 | `/tpo/dashboard` | GET | `src/app/api/tpo/dashboard/route.ts` |
| 1269 | `/tpo/drives/[id]/documents` | POST | `src/app/api/tpo/drives/[id]/documents/route.ts` |
| 1270 | `/tpo/drives/[id]` | GET, POST | `src/app/api/tpo/drives/[id]/route.ts` |
| 1271 | `/tpo/drives` | GET, POST | `src/app/api/tpo/drives/route.ts` |
| 1272 | `/tpo/eligibility/me` | GET | `src/app/api/tpo/eligibility/me/route.ts` |
| 1273 | `/tpo/eligibility/overrides` | POST | `src/app/api/tpo/eligibility/overrides/route.ts` |
| 1274 | `/tpo/eligibility/run` | POST | `src/app/api/tpo/eligibility/run/route.ts` |
| 1275 | `/tpo/eligibility/run-async` | POST | `src/app/api/tpo/eligibility/run-async/route.ts` |
| 1276 | `/tpo/eligibility/student/[id]` | GET | `src/app/api/tpo/eligibility/student/[id]/route.ts` |
| 1277 | `/tpo/eligibility/students` | GET | `src/app/api/tpo/eligibility/students/route.ts` |
| 1278 | `/tpo/notifications/campaign` | GET, POST | `src/app/api/tpo/notifications/campaign/route.ts` |
| 1279 | `/tpo/notifications/recipients` | GET | `src/app/api/tpo/notifications/recipients/route.ts` |
| 1280 | `/tpo/performance` | GET | `src/app/api/tpo/performance/route.ts` |
| 1281 | `/traits/context` | GET | `src/app/api/traits/context/route.ts` |
| 1282 | `/users/[id]` | PATCH, DELETE | `src/app/api/users/[id]/route.ts` |
| 1283 | `/users/bulk/commit` | POST | `src/app/api/users/bulk/commit/route.ts` |
| 1284 | `/users/bulk` | POST | `src/app/api/users/bulk/route.ts` |
| 1285 | `/users/bulk/validate` | GET, POST | `src/app/api/users/bulk/validate/route.ts` |
| 1286 | `/users/bulk-graduate` | POST | `src/app/api/users/bulk-graduate/route.ts` |
| 1287 | `/users/lookup` | GET | `src/app/api/users/lookup/route.ts` |
| 1288 | `/users/me/export` | GET, POST | `src/app/api/users/me/export/route.ts` |
| 1289 | `/users/me/gate` | PATCH | `src/app/api/users/me/gate/route.ts` |
| 1290 | `/users` | GET, POST, PATCH | `src/app/api/users/route.ts` |
| 1291 | `/v1/identity/audit/events/[id]` | GET | `src/app/api/v1/identity/audit/events/[id]/route.ts` |
| 1292 | `/v1/identity/audit/events` | GET | `src/app/api/v1/identity/audit/events/route.ts` |
| 1293 | `/v1/identity/audit/export` | GET | `src/app/api/v1/identity/audit/export/route.ts` |
| 1294 | `/v1/identity/auth/config` | GET | `src/app/api/v1/identity/auth/config/route.ts` |
| 1295 | `/v1/identity/auth/identity/match` | POST | `src/app/api/v1/identity/auth/identity/match/route.ts` |
| 1296 | `/v1/identity/auth/login/mock` | POST | `src/app/api/v1/identity/auth/login/mock/route.ts` |
| 1297 | `/v1/identity/auth/logout` | POST | `src/app/api/v1/identity/auth/logout/route.ts` |
| 1298 | `/v1/identity/auth/providers` | GET | `src/app/api/v1/identity/auth/providers/route.ts` |
| 1299 | `/v1/identity/auth/session` | GET | `src/app/api/v1/identity/auth/session/route.ts` |
| 1300 | `/v1/identity/auth/sso/google` | GET | `src/app/api/v1/identity/auth/sso/google/route.ts` |
| 1301 | `/v1/identity/auth/sso/keycloak` | GET | `src/app/api/v1/identity/auth/sso/keycloak/route.ts` |
| 1302 | `/v1/identity/dashboard/activity` | GET | `src/app/api/v1/identity/dashboard/activity/route.ts` |
| 1303 | `/v1/identity/dashboard/security` | GET | `src/app/api/v1/identity/dashboard/security/route.ts` |
| 1304 | `/v1/identity/dashboard/summary` | GET | `src/app/api/v1/identity/dashboard/summary/route.ts` |
| 1305 | `/v1/identity/permissions` | GET | `src/app/api/v1/identity/permissions/route.ts` |
| 1306 | `/v1/identity/providers/[id]/disable` | POST | `src/app/api/v1/identity/providers/[id]/disable/route.ts` |
| 1307 | `/v1/identity/providers/[id]/enable` | POST | `src/app/api/v1/identity/providers/[id]/enable/route.ts` |
| 1308 | `/v1/identity/providers/[id]` | GET, PATCH | `src/app/api/v1/identity/providers/[id]/route.ts` |
| 1309 | `/v1/identity/providers/[id]/test-connection` | POST | `src/app/api/v1/identity/providers/[id]/test-connection/route.ts` |
| 1310 | `/v1/identity/providers/[id]/validate` | POST | `src/app/api/v1/identity/providers/[id]/validate/route.ts` |
| 1311 | `/v1/identity/providers` | GET | `src/app/api/v1/identity/providers/route.ts` |
| 1312 | `/v1/identity/provisioning/bulk-update/commit` | POST | `src/app/api/v1/identity/provisioning/bulk-update/commit/route.ts` |
| 1313 | `/v1/identity/provisioning/bulk-update/preview` | POST | `src/app/api/v1/identity/provisioning/bulk-update/preview/route.ts` |
| 1314 | `/v1/identity/provisioning/imports/[id]/errors` | GET | `src/app/api/v1/identity/provisioning/imports/[id]/errors/route.ts` |
| 1315 | `/v1/identity/provisioning/imports/[id]` | GET | `src/app/api/v1/identity/provisioning/imports/[id]/route.ts` |
| 1316 | `/v1/identity/provisioning/imports/commit` | POST | `src/app/api/v1/identity/provisioning/imports/commit/route.ts` |
| 1317 | `/v1/identity/provisioning/imports/preview` | POST | `src/app/api/v1/identity/provisioning/imports/preview/route.ts` |
| 1318 | `/v1/identity/provisioning/imports` | GET | `src/app/api/v1/identity/provisioning/imports/route.ts` |
| 1319 | `/v1/identity/provisioning/imports/validate` | POST | `src/app/api/v1/identity/provisioning/imports/validate/route.ts` |
| 1320 | `/v1/identity/provisioning/sync/commit` | POST | `src/app/api/v1/identity/provisioning/sync/commit/route.ts` |
| 1321 | `/v1/identity/provisioning/sync/preview` | POST | `src/app/api/v1/identity/provisioning/sync/preview/route.ts` |
| 1322 | `/v1/identity/roles/[id]/permissions` | GET, POST, PUT, DELETE | `src/app/api/v1/identity/roles/[id]/permissions/route.ts` |
| 1323 | `/v1/identity/roles/[id]` | GET, PATCH | `src/app/api/v1/identity/roles/[id]/route.ts` |
| 1324 | `/v1/identity/roles/[id]/users` | GET | `src/app/api/v1/identity/roles/[id]/users/route.ts` |
| 1325 | `/v1/identity/roles` | GET, POST | `src/app/api/v1/identity/roles/route.ts` |
| 1326 | `/v1/identity` | GET | `src/app/api/v1/identity/route.ts` |
| 1327 | `/v1/identity/scenarios` | GET | `src/app/api/v1/identity/scenarios/route.ts` |
| 1328 | `/v1/identity/sessions/[id]` | GET, POST | `src/app/api/v1/identity/sessions/[id]/route.ts` |
| 1329 | `/v1/identity/sessions/revoke-all` | POST | `src/app/api/v1/identity/sessions/revoke-all/route.ts` |
| 1330 | `/v1/identity/sessions` | GET | `src/app/api/v1/identity/sessions/route.ts` |
| 1331 | `/v1/identity/settings` | GET | `src/app/api/v1/identity/settings/route.ts` |
| 1332 | `/v1/identity/users/[id]/activate` | POST | `src/app/api/v1/identity/users/[id]/activate/route.ts` |
| 1333 | `/v1/identity/users/[id]/deactivate` | POST | `src/app/api/v1/identity/users/[id]/deactivate/route.ts` |
| 1334 | `/v1/identity/users/[id]/identities/[identityId]` | DELETE | `src/app/api/v1/identity/users/[id]/identities/[identityId]/route.ts` |
| 1335 | `/v1/identity/users/[id]/identities/link` | POST | `src/app/api/v1/identity/users/[id]/identities/link/route.ts` |
| 1336 | `/v1/identity/users/[id]/identities` | GET | `src/app/api/v1/identity/users/[id]/identities/route.ts` |
| 1337 | `/v1/identity/users/[id]/roles/[roleId]` | DELETE | `src/app/api/v1/identity/users/[id]/roles/[roleId]/route.ts` |
| 1338 | `/v1/identity/users/[id]/roles` | GET, POST | `src/app/api/v1/identity/users/[id]/roles/route.ts` |
| 1339 | `/v1/identity/users/[id]` | GET, PATCH | `src/app/api/v1/identity/users/[id]/route.ts` |
| 1340 | `/v1/identity/users/[id]/sessions/revoke` | POST | `src/app/api/v1/identity/users/[id]/sessions/revoke/route.ts` |
| 1341 | `/v1/identity/users/[id]/sessions` | GET | `src/app/api/v1/identity/users/[id]/sessions/route.ts` |
| 1342 | `/v1/identity/users/[id]/suspend` | POST | `src/app/api/v1/identity/users/[id]/suspend/route.ts` |
| 1343 | `/v1/identity/users` | GET, POST | `src/app/api/v1/identity/users/route.ts` |
| 1344 | `/visitor-passes/[passId]/photo` | POST | `src/app/api/visitor-passes/[passId]/photo/route.ts` |
| 1345 | `/visitor-passes/[passId]/scan` | POST | `src/app/api/visitor-passes/[passId]/scan/route.ts` |
| 1346 | `/visitor-passes/photo/[...key]` | GET | `src/app/api/visitor-passes/photo/[...key]/route.ts` |
| 1347 | `/visitor-passes` | GET, POST | `src/app/api/visitor-passes/route.ts` |
| 1348 | `/visitor-passes/tokens` | GET | `src/app/api/visitor-passes/tokens/route.ts` |
| 1349 | `/visitor-passes/validate` | POST | `src/app/api/visitor-passes/validate/route.ts` |
| 1350 | `/visitors/[id]/check-in` | POST | `src/app/api/visitors/[id]/check-in/route.ts` |
| 1351 | `/visitors/[id]/check-out` | POST | `src/app/api/visitors/[id]/check-out/route.ts` |
| 1352 | `/visitors/[id]` | GET | `src/app/api/visitors/[id]/route.ts` |
| 1353 | `/visitors/freeze` | POST | `src/app/api/visitors/freeze/route.ts` |
| 1354 | `/visitors/me/check-in` | POST | `src/app/api/visitors/me/check-in/route.ts` |
| 1355 | `/visitors/me/check-out` | POST | `src/app/api/visitors/me/check-out/route.ts` |
| 1356 | `/visitors/mine` | GET | `src/app/api/visitors/mine/route.ts` |
| 1357 | `/visitors` | GET, POST, PUT | `src/app/api/visitors/route.ts` |
| 1358 | `/voice/interpret` | POST | `src/app/api/voice/interpret/route.ts` |
| 1359 | `/vp/academics` | GET | `src/app/api/vp/academics/route.ts` |
| 1360 | `/vp/bridge` | GET, POST | `src/app/api/vp/bridge/route.ts` |
| 1361 | `/vp/dashboard` | GET | `src/app/api/vp/dashboard/route.ts` |
| 1362 | `/vp/history` | GET | `src/app/api/vp/history/route.ts` |
| 1363 | `/vp/hostel-summary` | GET | `src/app/api/vp/hostel-summary/route.ts` |
| 1364 | `/vp/retention` | GET | `src/app/api/vp/retention/route.ts` |
| 1365 | `/warden/leaves` | GET, POST | `src/app/api/warden/leaves/route.ts` |
| 1366 | `/webhooks/alertmanager` | POST | `src/app/api/webhooks/alertmanager/route.ts` |
| 1367 | `/webhooks/sbicollect` | POST | `src/app/api/webhooks/sbicollect/route.ts` |
| 1368 | `/webhooks/sms` | POST | `src/app/api/webhooks/sms/route.ts` |
| 1369 | `/workers/assignments` | GET, POST | `src/app/api/workers/assignments/route.ts` |
| 1370 | `/workers/attendance` | GET, POST, DELETE | `src/app/api/workers/attendance/route.ts` |
| 1371 | `/workers/my-shift` | GET | `src/app/api/workers/my-shift/route.ts` |
| 1372 | `/workers/my-work` | GET | `src/app/api/workers/my-work/route.ts` |
| 1373 | `/workers/my-work-orders` | GET | `src/app/api/workers/my-work-orders/route.ts` |
| 1374 | `/workers/personal-history` | GET | `src/app/api/workers/personal-history/route.ts` |
| 1375 | `/workers/shifts` | GET | `src/app/api/workers/shifts/route.ts` |
| 1376 | `/workers/types` | GET, POST | `src/app/api/workers/types/route.ts` |
| 1377 | `/ws` | GET | `src/app/api/ws/route.ts` |
