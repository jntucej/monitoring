# Support Policy

**Status:** VERIFIED — the complaint/support engine (11 tables), SLA rules + `sla-breach` cron, escalation chains, and two-person co-sign are concrete in code. A named prose "support SLA terms" document and an L0–L3 level scheme are the recorded scope limitations (priority + SEV + escalation ladder are used instead).

## Support intake (as-built)
- Students/staff raise complaints through the complaints engine (`complaints` + 10 supporting tables, `20261022000000_complaints_master.sql`).
- Each complaint: `priority` (low/medium/high/critical) + `status` (submitted → acknowledged → assigned → in_progress → resolved/awaiting_verification → closed | reopened | rejected) + `current_owner_role/id`.
  - source: master migration; confidence HIGH.
- Auto-triage: host cron `complaint-triage` */30 (via `/api/cron/*`).
  - source: `docs/PRODUCTION-STACK.md` §9; confidence HIGH.
- SLA enforcement: `complaint_sla_rules` table + `sla-breach` cron.
  - source: CREATE TABLE grep + host cron list; confidence HIGH.
- Co-signing (two-person) on complaints: `complaint_co_signers`.
  - source: CREATE TABLE grep; confidence HIGH.

## Support channels
- Telegram (critical → `TELEGRAM_CRITICAL_CHAT_ID`), SMS, Email, in-app `/status` banner.
  - source: `docs/PRODUCTION-STACK.md` §8 alert chain; `RUNBOOK-DR.md`; confidence HIGH.

## Policy document
- No named "support policy" or SLA-terms document found. `docs/kb/sysadmin/sysadmin-guide.md` is operator KB, not a support SLA.
  - searched: `docs/**` for "support policy"/"SLA terms" → none; `docs/kb/` (general/student/sysadmin/warden) → no support-policy file.
  - confidence HIGH that a prose support-policy doc is absent. Recorded in 12-gaps.

## Levels
- No L0–L3 support levels found (see `escalation-matrix.md`). The de-facto tiering is by `priority` + operational `escalation_contacts` ladder.
  - confidence HIGH.
