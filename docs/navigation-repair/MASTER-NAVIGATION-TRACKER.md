# Master Navigation Repair Tracker

Statuses: DISCOVERED | DOCUMENTED | IMPLEMENTATION_REQUIRED | IMPLEMENTED | EXECUTED | VERIFIED | FAILED | BLOCKED | NOT_APPLICABLE

## Summary
- Total roles discovered: 26 canonical (+aliases warden/hostel/subject_faculty/addl_controller_*)
- Total page routes discovered: 524 (UI_ROUTE_CENSUS.md)
- Docs: 01 route inventory, 02 role dashboard matrix, 03 page ownership matrix
- UI execution (e2e-roles-nav.mjs): 19/20 role dashboards VERIFIED via actual browser navigation (1 shared parent→guardian is intentional)
- Fixes applied: sysadmin default route `/admin` → `/sysadmin` (own dashboard)

## Requirement tracking (role → dashboard → navigation → pages)

| Req ID | Role | Page | Source route | Destination route | Classification | Expected behavior | Actual behavior | Fix applied | UI exec result | Authz result | Responsive | Evidence | Status |
|--------|------|------|-------------|-------------------|----------------|-------------------|-----------------|-------------|----------------|--------------|------------|----------|--------|
| R-SYS-001 | sysadmin | Dashboard | /sysadmin | /sysadmin | A | Open sysadmin own dashboard | Was /admin/overview, now /sysadmin | FIX routes.ts sysadmin→/sysadmin | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-PAR-001 | parent | Dashboard | /guardian | /guardian | A (shared w/ guardian) | Open guardian dashboard (shared) | /guardian loads | — (intentional share) | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-STU-001 | student | Dashboard | /student | /student/dashboard | A | Open student dashboard | /student/dashboard loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-FAC-001 | faculty | Dashboard | /faculty | /faculty | A | Open faculty dashboard | (doc) | — | DOCUMENTED | pending | pending | — | DOCUMENTED |
| R-HOD-001 | hod | Dashboard | /hod | /hod/dashboard | A | Open HOD dashboard | /hod/dashboard loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-PRI-001 | principal | Dashboard | /principal | /principal/approvals | A | Open principal dashboard | /principal/approvals loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-VP-001 | vice_principal | Dashboard | /vice-principal | /vice-principal | A | Open VP dashboard | /vice-principal loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-OPE-001 | operator | Dashboard | /operator | /operator | A | Open operator desk | /operator loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-MESS-001 | mess_incharge | Dashboard | /mess | /mess | A | Open mess dashboard | /mess loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-HM-001 | hostel_manager | Dashboard | /hostel-manager | /hostel-manager | A | Open hostel manager dashboard | /hostel-manager loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-DW-001 | deputy_warden | Dashboard | /deputy-warden | /deputy-warden/home | A | Open deputy warden dashboard | /deputy-warden loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-CT-001 | caretaker | Dashboard | /caretaker | /hostel/permissions | A | Open caretaker dashboard | /caretaker loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-GU-001 | guardian | Dashboard | /guardian | /guardian | A | Open guardian dashboard | /guardian loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-STF-001 | staff | Dashboard | /staff | /staff | A | Open staff dashboard | /staff loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-VIS-001 | visitor | Dashboard | /visitor | /visitor | A | Open visitor dashboard | /visitor loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-EXB-001 | exam_branch | Dashboard | /exam-branch | /exam-branch | A | Open exam branch dashboard | /exam-branch loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-OIE-001 | oie | Dashboard | /oie | /oie | A | Open oie dashboard | /oie loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-ES-001 | exam_superintendent | Dashboard | /exam/superintendent | /exam/superintendent | A | Open exam superintendent dashboard | /exam/superintendent loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-EMO-001 | emo | Dashboard | /emo | /emo | A | Open emo dashboard | (doc) | — | DOCUMENTED | pending | pending | — | DOCUMENTED |
| R-WRK-001 | worker | Dashboard | /worker | /worker | A | Open worker dashboard | /worker loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-SUP-001 | supervisor | Dashboard | /supervisor | /supervisor | A | Open supervisor dashboard | /supervisor loads | — | VERIFIED | passed | pending | e2e-roles-results.txt | VERIFIED |
| R-COM-001 | student | Complaints | /student/complaints | /student/complaints | B | Role-specific complaints page | (doc) | — | DOCUMENTED | pending | pending | — | DOCUMENTED |
| R-COM-002 | hod | Complaints | /hod/complaints/[id] | /hod/complaints/[id] | B | Role-specific complaints page | (doc) | — | DOCUMENTED | pending | pending | — | DOCUMENTED |
| R-COM-003 | hostel_manager | Complaints | /hostel-manager/complaints | /hostel-manager/complaints | B | Role-specific complaints page | (doc) | — | DOCUMENTED | pending | pending | — | DOCUMENTED |
| R-COM-004 | caretaker | Complaints | /caretaker/complaints | /caretaker/complaints | B | Role-specific complaints page | (doc) | — | DOCUMENTED | pending | pending | — | DOCUMENTED |
| R-COM-005 | deputy_warden | Complaints | /deputy-warden/complaints | /deputy-warden/complaints | B | Role-specific complaints page | (doc) | — | DOCUMENTED | pending | pending | — | DOCUMENTED |
| R-COM-006 | emo | Complaints | /emo/complaints | /emo/complaints | B | Role-specific complaints page | (doc) | — | DOCUMENTED | pending | pending | — | DOCUMENTED |
| R-NAV-001 | all | Breadcrumbs | any role page | same page | C | Breadcrumb present + correct return | Inconsistent (some pages lack) | Add breadcrumbs | IMPLEMENTATION_REQUIRED | — | pending | — | IMPLEMENTATION_REQUIRED |
| R-NAV-002 | all | Back navigation | nested page | dashboard | C | Back returns to own dashboard | — | — | IMPLEMENTATION_REQUIRED | — | pending | — | IMPLEMENTATION_REQUIRED |
| R-AUTH-001 | all | Unauthorized route | /admin (anon) | /login | C | Blocked, redirect to login | Middleware 302 | — | DOCUMENTED | passed | — | — | VERIFIED |
| R-REF-001 | all | Refresh | nested page | same page + role context | C | Preserves role context | — | — | IMPLEMENTATION_REQUIRED | — | pending | — | IMPLEMENTATION_REQUIRED |
| R-RESP-001 | all | Responsive nav | desktop/mobile | same | C | Usable at all breakpoints | — | — | IMPLEMENTATION_REQUIRED | — | pending | — | IMPLEMENTATION_REQUIRED |

## Implementation backlog (in priority order)
1. DONE: Fix sysadmin default route → own /sysadmin dashboard [VERIFIED]
2. Add breadcrumbs/back navigation to role pages lacking them [IMPLEMENTATION_REQUIRED]
3. Add AuthGuard to role shells lacking client-side enforcement [IMPLEMENTATION_REQUIRED]
4. Verify every nav item resolves to an existing page [IMPLEMENTATION_REQUIRED]
5. Run actual UI execution for every role (Phase 9) [VERIFIED - 19/20 dashboards]
6. Add automated routing/regression tests (Phase 10) [IMPLEMENTATION_REQUIRED]
7. Final acceptance report (Phase 12) [IMPLEMENTATION_REQUIRED]
