# Support Policy & Escalation

**Status:** PARTIAL — channel + escalation *data* is VERIFIED; a named support SLA policy document and L0–L3 ticket levels were NOT found.

## Complaint / support engine (the de-facto support surface)
`20261022000000_complaints_master.sql` (11 tables):
- `complaints` — `priority IN ('low','medium','high','critical')`, `status IN ('submitted','acknowledged','assigned','in_progress','resolved','awaiting_verification','closed','reopened','rejected')`, `current_owner_role`, `current_owner_id`.
- `complaint_tasks`, `complaint_sla_rules`, `complaint_escalation_chains`, `complaint_co_signers`, `complaint_feedback`, `complaint_calls`, `complaint_attachments`, `complaint_cctv_refs`, `complaint_categories`, `complaint_viewers`.
  - source: CREATE TABLE grep + `sed` of the master migration; confidence HIGH, VERIFIED.

## SLA
- `complaint_sla_rules` table exists (SLA-by-complaint-rule), and host cron `sla-breach` job enforces it.
  - source: CREATE TABLE grep; `docs/PRODUCTION-STACK.md` §9 host cron; confidence HIGH.

## Escalation
- Operational escalation ladder = `escalation_contacts` (4 levels: sysadmin 0m/15m, principal 60m, admin 240m; channels telegram/sms/email).
  - source: `HANDOVER.md` §4; confidence HIGH.
- Complaint-specific escalation = `complaint_escalation_chains` (per-complaint chain).
  - source: CREATE TABLE grep; confidence HIGH.
- `escalations` table (`20270130000003_institutional_decisions.sql`) + `class_doubt_escalations` (academic-specific).
  - source: CREATE TABLE grep; confidence HIGH.

## Ticket levels L0–L3
- **Not found.** The repo uses `priority` (low/medium/high/critical) + `status` (submitted…rejected) + SEV-1..4 (incidents), but no L0–L3 support-ticket-level scheme.
  - searched: `database/migrations/*`, `docs/*` for "L0"/"L1"/"L2"/"L3" support levels → none.
  - confidence HIGH that L0–L3 is absent. Recorded in 12-gaps.

## Support contacts
- See `07-handover/support-contacts.md` — channels known, named contacts not in repo (PII policy).
