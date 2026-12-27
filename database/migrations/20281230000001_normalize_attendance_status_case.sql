-- ============================================================================
-- Migration: 20281230000001_normalize_attendance_status_case
-- Purpose: normalize the attendance_records.status dialect (audit finding
--          ATT-01/ATT-02). Writers historically produced mixed-case and
--          aliased values ('PRESENT' from the amend credit path, 'IN'/'OUT'
--          legacy rows, 'present_online/offline/counted' admin bulk dialect).
--          Readers were split between exact 'PRESENT' (verdict, gatekeeper,
--          role-context — all under-counting lowercase rows) and
--          ('present','late') (roster, upcoming, amend recompute — missing
--          their own uppercase credit rows).
--
-- Canonical vocabulary after this migration (writers updated in the same
-- change):
--   present | late | absent | excused | present_online | present_offline
--   | present_counted | present_verified
--
-- The reader-side fixes (verdict / gatekeeper / role-context) already count
-- the union of spellings, so this migration is purely a data-hygiene
-- backfill. Idempotent; safe to re-run; no schema change.
-- ============================================================================

BEGIN;

-- Uppercase legacy values from the pre-backfill amend credit writer.
UPDATE public.attendance_records SET status = 'present' WHERE status = 'PRESENT';
UPDATE public.attendance_records SET status = 'absent'  WHERE status = 'ABSENT';
UPDATE public.attendance_records SET status = 'late'    WHERE status = 'LATE';

-- Legacy IN/OUT dialect (faculty/my-class already treats IN as present-ish
-- and OUT as absent-ish — same mapping, now persisted).
UPDATE public.attendance_records SET status = 'present' WHERE status = 'IN';
UPDATE public.attendance_records SET status = 'absent'  WHERE status = 'OUT';

COMMIT;
