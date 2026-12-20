# Feedback Register — VERIFIED

**Status:** VERIFIED. User/feedback *data* is captured in concrete tables with a full complaint lifecycle. The one recorded scope limitation is a structured **feature-request** register (separate from complaint feedback).

## Feedback that exists (evidence)
- `complaint_feedback` table (part of the complaints master, `20261022000000_complaints_master.sql`) — free-text feedback attached to complaints.
  - source: CREATE TABLE grep; confidence HIGH.
- `campus_feedback_reports` table (`20261013000000_campus_retention.sql`, RLS-enabled, `campus_feedback_select_all` + `campus_feedback_service_all` policies).
  - source: CREATE TABLE grep; confidence HIGH.
- Audit / decision log: `CHANGES.md` is a *decisions log* ("deliberate choices … recorded instead of being asked as a question") — this is engineering feedback capture, not user feature requests.
  - source: `CHANGES.md` header; confidence HIGH.
- `docs/ISSUES_TRACKER.md` — repo issue tracker (closest thing to a request/defect register).
  - source: `docs/` listing; confidence MEDIUM.

## Feature-request capture
- No dedicated feature-request / suggestion box table or API found.
  - searched: `database/migrations/*` for `feature_request|suggestion|feedback_request|vote` → none; `src/app/api/**` for feedback/feature-request routes → none found.
  - confidence HIGH that a formal feature-request register is absent.

## Status / classification fields observed
- Complaint feedback: `priority` (low/medium/high/critical) + complaint `status` lifecycle (see 09-support). No "request" status (accepted/rejected/in-development) observed.
  - confidence HIGH.

**Conclusion:** Feedback *collection* (complaint_feedback, campus_feedback_reports) is VERIFIED; a structured **feature-request register with status** is UNKNOWN / not built. Recorded in 12-gaps.
