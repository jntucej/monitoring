# Support Contacts

**Status:** PARTIAL — channel + escalation data is known; named human contacts are intentionally NOT stored in the repo (secrets/PII policy).

## Contact channels (evidence)
- `escalation_contacts` table stores per-level channels (telegram/sms/email) + wait windows; "live in escalation_contacts, editable at /sysadmin/actions."
  - source: `HANDOVER.md` §4; confidence HIGH.
- `CAMPUS_SECURITY_PHONE` env key exists (a named phone, value redacted).
  - source: `.env.example` key listing; confidence HIGH.
- Telegram alerts: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_CRITICAL_CHAT_ID` (values redacted).
  - source: `.env.example`; confidence HIGH.
- SMS/Email providers: `SMS_PROVIDER`, `EMAIL_PROVIDER` + provider credentials (values redacted).
  - source: `.env.example`; confidence HIGH.

## Not in repo (by design / PII)
- Actual phone numbers, named support staff, and SLA owner identities are not committed (`.env*` is gitignored; `README_CREDENTIALS.md` is a credentials reference doc — flagged, not reproduced).
  - source: `docs/SECURITY.md` §4 "Production credentials stored exclusively in /opt/monitoring/env/production.env … .env* excluded from Git"; confidence HIGH.

**Conclusion:** Support-channel architecture is VERIFIED; the named-contacts register is UNKNOWN (not present in repo). Recorded in 12-gaps.
