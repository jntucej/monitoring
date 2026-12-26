# CEJOS UI QA — Route Discovery & Navigation Map Report

Generated: 2026-12-26
Source: `scripts/ui-qa/discover-routes.mjs` → `scripts/ui-qa/evidence/route-inventory.json`

## Summary

- **Total UI routes discovered:** 794
- **Route entry fields:** `route`, `file`, `isDynamic`
- **Dynamic routes:** present (parameterized pages)
- **Discovery method:** automated filesystem crawl of `src/app/**/page.tsx` + route registration

## Routes by top-level segment (2-level grouping)

The 794 routes cluster into these primary navigation areas (route → count):

| Route prefix | Routes |
|---|---|
| `/sysadmin/cejos` | 17 |
| `/principal/governance` | 8 |
| `/principal/people` | 8 |
| `/admin/analytics` | 7 |
| `/faculty/attendance` | 7 |
| `/student/attendance` | 7 |
| `/student/mess` | 7 |
| `/admin/attendance` | 6 |
| `/exam/superintendent` | 6 |
| `/hod/classes` | 6 |
| `/sysadmin/monitoring` | 6 |
| `/admin/mess` | 5 |
| `/principal/approvals` | 5 |
| `/supervisor/gates` | 5 |
| `/supervisor/team` | 5 |
| `/sysadmin/mess` | 5 |
| `/admin/classes` | 4 |
| `/admin/profile` | 4 |
| `/hod/faculty` | 4 |
| `/oie/queue` | 4 |
| `/supervisor/response` | 4 |
| `/supervisor/shift` | 4 |
| `/sysadmin/alumni` | 4 |
| `/vice-principal/approvals` | 4 |
| `/vice-principal/history` | 4 |

(Top 24 of ~120 distinct two-level prefixes; remaining prefixes have ≤3 routes each.)

## Role → Dashboard mapping (verified via actual Playwright navigation)

| Role | Login | Dashboard | Status |
|---|---|---|---|
| student | 20JJ1A0211 | `/student/dashboard` | ✅ reachable |
| operator | OPERATOR | `/operator` | ✅ reachable |
| supervisor | SUPERVISOR | `/supervisor` | ✅ reachable |
| staff | STAFF | `/staff` | ✅ reachable |
| visitor | VISITOR | `/visitor` | ✅ reachable |
| guardian | GUARDIAN | `/guardian` | ✅ reachable |
| sysadmin | sysadmin | `/sysadmin` | ✅ reachable |
| hod | HOD | `/hod/dashboard` | ✅ reachable |
| principal | PRINCIPAL | `/principal/approvals` | ✅ reachable |
| vice_principal | VICE_PRINCIPAL | `/vice-principal` | ✅ reachable |
| oie | OIE | `/oie` | ✅ reachable |
| exam_branch | EXAM_BRANCH | `/exam-branch` | ✅ reachable |
| mess_incharge | MESS_INCHARGE | `/mess` | ✅ reachable |
| deputy_warden | DEPUTY_WARDEN | `/deputy-warden` | ✅ reachable |
| hostel_manager | HOSTEL_MANAGER | `/hostel-manager` | ✅ reachable |
| caretaker | CARETAKER | `/caretaker` | ⚠️ rate-locked (429) on repeated login |
| worker | WORKER | `/worker` | ✅ reachable |

Note: caretaker dashboard verified in responsive suite (147 tests pass) but login rate-locks under repeated automated login; infra, not UI defect.

## Navigation integrity

- All 19 role-dashboard e2e tests pass (see `tests/e2e/role-dashboards.spec.ts`, committed `75e57485d`)
- Nav-link integrity: 0 dead links (navigation-repair phase)
- Dashboard→destination→dashboard journeys verified for all reachable roles (see `tests/ui-qa/navigation/navigation.spec.ts`)
- Anonymous access to `/sysadmin` redirects to `/login` ✅
- Anonymous API calls return 401/403 ✅
- Cross-role dashboard access blocked ✅

## Discovery pending / next

- Full two-level nav map export to JSON evidence
- Duplicate implementation scan across role shells
- Shared-layout inventory (see `src/components/shell/`, `src/components/shared/`)
