-- 20271231000001_attendance_leave_enhancements.sql
--
-- Extends leave_requests with reason_type so the student dashboard can
-- aggregate sick/medical/home/personal/institutional days separately.
-- Also adds an index for the attendance overview's leave count query.
--
-- Idempotent: guarded with IF NOT EXISTS / DO NOTHING.

BEGIN;

-- 1. Add reason_type to leave_requests (NULL = legacy free-text reason only).
ALTER TABLE public.leave_requests
  ADD COLUMN IF NOT EXISTS reason_type TEXT
    CHECK (reason_type IN ('MEDICAL','HOME','PERSONAL','INSTITUTIONAL','EMERGENCY','OTHER')
         OR reason_type IS NULL);

-- Backfill existing rows: map common free-text reasons to a structured type.
UPDATE public.leave_requests lr
   SET reason_type = CASE
         WHEN lower(lr.reason) LIKE '%sick%'   OR lower(lr.reason) LIKE '%illness%'
          OR lower(lr.reason) LIKE '%medical%'  OR lower(lr.reason) LIKE '%hospital%'
          THEN 'MEDICAL'
         WHEN lower(lr.reason) LIKE '%home%'   OR lower(lr.reason) LIKE '%family%'
          THEN 'HOME'
         WHEN lower(lr.reason) LIKE '%deputation%' OR lower(lr.reason) LIKE '%institute%'
          THEN 'INSTITUTIONAL'
         WHEN lower(lr.reason) LIKE '%emergency%'
          THEN 'EMERGENCY'
         ELSE 'PERSONAL'
       END
  WHERE lr.reason_type IS NULL;

-- 2. Index for the attendance-overview leave count query (student + date range).
CREATE INDEX IF NOT EXISTS idx_leave_requests_student_range
  ON public.leave_requests (student_id, from_ts DESC, to_ts DESC);

COMMIT;
