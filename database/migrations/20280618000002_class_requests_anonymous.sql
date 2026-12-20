-- 20280618000002_class_requests_anonymous.sql
-- Anonymous class requests: a student can raise a request without the routed
-- owner (faculty/HOD) being able to identify the student.
--
--   * is_anonymous BOOLEAN NOT NULL DEFAULT FALSE
--   * When is_anonymous = TRUE the kernel skips the student-lookup audit trail
--     for the owner, and the student's own notification on resolution uses a
--     scoped (non-PII) message.

ALTER TABLE public.class_requests
  ADD COLUMN IF NOT EXISTS is_anonymous BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.class_requests.is_anonymous
  IS 'When TRUE the request was raised anonymously: the routed owner sees only the content, not the raising student. Resolution notifications to the student are scoped.';
