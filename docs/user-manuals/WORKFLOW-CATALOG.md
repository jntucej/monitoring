# Workflow Catalog

Permission/request workflows and their stage model. Generated from
`src/app/api/permissions/route.ts` (`STAGES_BY_ROLE`) and the approval
migrations. Read-only; no workflows were executed.

## Stage model
`src/app/api/permissions/route.ts` filters the stages a role may act on via
`STAGES_BY_ROLE[role]`. A role absent from the map gets **no** stage filter
(deny-by-default) — this is the information-leak guard documented in the
route (e.g. `hod` is scoped to `["hod"]`). `SLA_HOURS` was promoted to the
`config_permission_sla` table (migration `20271231000004`) and read
data-driven via `resolveSlaHours()` in `src/lib/permission-workflow.ts`.

## Known workflow types
| workflowType | requester | approver chain | notes |
|---|---|---|---|
| hostel (outing/home leave) | student | parent/guardian ack → hostel_manager / deputy_warden → (principal for exceptions) | JNTUH control: parent ack is a required gate-link |
| day.out | student (day scholar) | faculty/HOD | own request |
| mess.off | student (hosteller) | mess_incharge | in-campus |
| pass (guest/visit) | visitor / guardian | operator check-in + admin/approval chain | issuance vs check-in SoD |
| incident | supervisor / operator | supervisor → escalation_contacts | area scope |
| complaint | student/staff | complaint routing + SLA (`complaint_sla_rules`) | two-person where required |

## Two-person / quorum gates
- DEBARRED / SUSPENDED status changes park in `pending_approvals` and require
  a second approver (two-person rule, migration `20270114000001`).
- `governance_matrix` edits require `step_up_quorum` of principal+sysadmin
  (migration `20270206000002`).
- Committee quorum (`20271222000002_committee_admin_only_quorum`) governs
  T0 committee actions.

## Not verified live
Stage behaviour above is from code/config, not a live run. The live negative
tests (expired delegation, cross-scope, IDOR) are Phase 2.
