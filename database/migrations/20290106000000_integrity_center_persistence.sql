-- ============================================================================
-- Integrity Center persistence + role routing (audit 2026-12-29, Phase 2).
--
-- Detection already exists and is read-only (src/lib/integrity-center.ts,
-- rules I-01..I-05, API /api/sysadmin/integrity-center). This migration adds
-- the PERSISTENCE layer so a defect is a first-class, durable record:
--
--   integrity_issues         one row per stable (rule, entity, entity_id)
--   integrity_issue_events   immutable activity history
--
-- Semantics (acceptance condition, 2026-12-29):
--   * A person inserted directly into the DB without its required
--     relationships is DETECTED by the reconciliation scan, PERSISTED as an
--     issue with stable id + evidence, and ASSIGNED to the authorized role
--     (owner_role/owner_scope) computed at detection time.
--   * The issue stays OPEN until the detector stops returning the row — i.e.
--     the relationship actually exists and is VERIFIED — which flips the
--     status to RESOLVED and records resolved_at/resolved_by.
--
-- Idempotency: the scan upserts on (rule, entity_type, entity_id, status)
-- so re-running never duplicates an open issue; it only refreshes
-- last_detected_at and re-asserts owner/assignment (owner re-assertion only
-- while the issue is still OPEN, so a human's explicit assignment is never
-- stomped by a scan).
--
-- gate_app grants: SELECT/UPDATE on issues, INSERT/SELECT on events.
-- Detection is a server-side scan, so no RLS row-filter is required here —
-- visibility is enforced at the API layer (role + scope), matching the
-- existing /api/sysadmin/* and scoped-faculty conventions.

CREATE TABLE IF NOT EXISTS public.integrity_issues (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule             text NOT NULL,           -- stable detector id: I-01-student-without-details
  entity_type      text NOT NULL,           -- 'student' | 'faculty' | 'class' | ...
  entity_id        uuid NOT NULL,           -- the affected record (users.id / classes.id)
  severity         text NOT NULL,           -- 'critical' | 'high' | 'medium' | 'low'
  status           text NOT NULL DEFAULT 'OPEN'
                  CHECK (status IN ('OPEN','ACKNOWLEDGED','IN_PROGRESS','RESOLVED','REOPENED','ESCALATED')),
  evidence         jsonb,                   -- detector evidence (record ids only, no PII payloads)
  affected_modules jsonb,                   -- which modules are impacted
  recommended_correction text,
  owner_role       text,                   -- role authorized to correct (existing CEJOS role)
  owner_scope      text,                   -- canonical scope value: department_id / class_id / hostel id
  assigned_user_id uuid,                   -- explicit assignment (NULL = role-level, no named owner yet)
  first_detected_at timestamptz NOT NULL DEFAULT now(),
  last_detected_at  timestamptz NOT NULL DEFAULT now(),
  resolved_at      timestamptz,
  resolved_by      uuid,
  resolution_note  text,
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (rule, entity_type, entity_id, status)
);
-- One open issue per (rule, entity, status='OPEN') — the no-duplicate guarantee
-- even if two scans race. Partial unique on OPEN: a RESOLVED row does not
-- block re-detection later (reopen creates a new OPEN row).
CREATE UNIQUE INDEX IF NOT EXISTS integrity_issues_open_uq
  ON public.integrity_issues (rule, entity_type, entity_id)
  WHERE status = 'OPEN';
CREATE INDEX IF NOT EXISTS integrity_issues_owner_idx
  ON public.integrity_issues (owner_role, owner_scope, status);
CREATE INDEX IF NOT EXISTS integrity_issues_severity_idx
  ON public.integrity_issues (severity, status);

CREATE TABLE IF NOT EXISTS public.integrity_issue_events (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id      uuid NOT NULL REFERENCES public.integrity_issues(id) ON DELETE CASCADE,
  event_type    text NOT NULL,   -- 'DETECTED' | 'ASSIGNED' | 'ACKNOWLEDGED' | 'CORRECTION_SUBMITTED' | 'VERIFIED' | 'REOPENED' | 'ESCALATED' | 'RESOLVED' | 'IGNORED'
  actor_id      uuid,
  actor_role    text,
  details       jsonb,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS integrity_issue_events_issue_idx
  ON public.integrity_issue_events (issue_id, created_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.integrity_issues TO gate_app;
GRANT SELECT, INSERT ON public.integrity_issue_events TO gate_app;
