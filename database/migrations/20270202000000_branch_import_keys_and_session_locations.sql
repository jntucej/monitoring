-- 20270202000000_branch_import_keys_and_session_locations.sql
--
-- Two related operator gaps:
--   1. Bulk-imported students only carried student_details.department, so the
--      Departments console (which joins users.department_id) showed 0 members
--      for a branch. Normalise department references to departments.code and
--      backfill users.department_id for existing imported students.
--   2. Sessions never persisted the request IP / user-agent, so the sysadmin
--      "Active Sessions" console could not show where a login came from.
--      Add a nullable location cache (filled lazily by the geo endpoint) and
--      indexes used by the session/location lookups.

BEGIN;

-- ── 1. Department reference normalisation ────────────────────────────────
-- users.department_id is a free-text column that has historically held the
-- departments.id UUID, the department code, the short name, the numeric code
-- (e.g. "05" or "5"), or the full department name. Keep the code as the
-- canonical value (that is what the importer now writes).
--
-- Each value resolves through a scalar subquery with an explicit ORDER BY so
-- duplicate short names / numeric codes in legacy data cannot make the
-- backfill pick a different branch on a re-run. Exact UUID/code matches win,
-- then the lexicographically smallest code.
WITH resolved AS (
  SELECT u.id,
         (SELECT d.code
            FROM public.departments d
           WHERE lower(d.id::text) = lower(u.department_id)
              OR upper(d.code) = upper(u.department_id)
              OR upper(d.short_name) = upper(u.department_id)
              OR upper(d.numeric_code) = upper(u.department_id)
              OR upper(d.name) = upper(u.department_id)
           ORDER BY (lower(d.id::text) = lower(u.department_id)) DESC,
                    (upper(d.code) = upper(u.department_id)) DESC,
                    d.code
           LIMIT 1) AS code
    FROM public.users u
   WHERE u.department_id IS NOT NULL
)
UPDATE public.users u
   SET department_id = resolved.code,
       updated_at    = NOW()
  FROM resolved
 WHERE u.id = resolved.id
   AND resolved.code IS NOT NULL
   AND u.department_id IS DISTINCT FROM resolved.code;

-- student_details.department should hold the department code too. Normalise
-- legacy rows that stored the full name, short name, numeric code, or UUID.
WITH resolved AS (
  SELECT sd.user_id,
         (SELECT d.code
            FROM public.departments d
           WHERE lower(d.id::text) = lower(sd.department)
              OR upper(d.code) = upper(sd.department)
              OR upper(d.short_name) = upper(sd.department)
              OR upper(d.numeric_code) = upper(sd.department)
              OR upper(d.name) = upper(sd.department)
           ORDER BY (lower(d.id::text) = lower(sd.department)) DESC,
                    (upper(d.code) = upper(sd.department)) DESC,
                    d.code
           LIMIT 1) AS code
    FROM public.student_details sd
   WHERE sd.department IS NOT NULL
)
UPDATE public.student_details sd
   SET department = resolved.code
  FROM resolved
 WHERE sd.user_id = resolved.user_id
   AND resolved.code IS NOT NULL
   AND sd.department IS DISTINCT FROM resolved.code;

-- employee_details.department_id drives the HOD badge on the Departments
-- console. It predates the importer and may hold a short name or numeric code;
-- normalise it to the same canonical code (the column is VARCHAR(20), so a
-- department UUID cannot have been stored there).
WITH resolved AS (
  SELECT ed.user_id,
         (SELECT d.code
            FROM public.departments d
           WHERE upper(d.code) = upper(ed.department_id)
              OR upper(d.short_name) = upper(ed.department_id)
              OR upper(d.numeric_code) = upper(ed.department_id)
              OR upper(d.name) = upper(ed.department_id)
           ORDER BY (upper(d.code) = upper(ed.department_id)) DESC,
                    d.code
           LIMIT 1) AS code
    FROM public.employee_details ed
   WHERE ed.department_id IS NOT NULL
)
UPDATE public.employee_details ed
   SET department_id = resolved.code
  FROM resolved
 WHERE ed.user_id = resolved.user_id
   AND resolved.code IS NOT NULL
   AND ed.department_id IS DISTINCT FROM resolved.code;

-- Backfill users.department_id for students imported before the importer
-- wrote it. Prefer an explicit student_details.department, then the branch
-- decoded from the roll (code / short name / numeric code).
WITH resolved AS (
  -- student_details.user_id is the primary key, so this yields one row per user.
  SELECT sd.user_id,
         COALESCE(
           (SELECT d.code
              FROM public.departments d
             WHERE upper(d.code) = upper(sd.department)
                OR upper(d.short_name) = upper(sd.department)
                OR upper(d.numeric_code) = upper(sd.department)
                OR upper(d.name) = upper(sd.department)
             ORDER BY (upper(d.code) = upper(sd.department)) DESC,
                      d.code
             LIMIT 1),
           (SELECT d.code
              FROM public.departments d
             WHERE upper(d.code) = upper(sd.branch)
                OR upper(d.short_name) = upper(sd.branch)
                OR upper(d.numeric_code) = upper(sd.branch)
             ORDER BY (upper(d.code) = upper(sd.branch)) DESC,
                      d.code
             LIMIT 1)
         ) AS code
    FROM public.student_details sd
   WHERE sd.department IS NOT NULL OR sd.branch IS NOT NULL
)
UPDATE public.users u
   SET department_id = resolved.code,
       updated_at    = NOW()
  FROM resolved
 WHERE u.id = resolved.user_id
   AND u.department_id IS NULL
   AND resolved.code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_users_department_code
  ON public.users (department_id);

CREATE INDEX IF NOT EXISTS idx_student_details_department
  ON public.student_details (department);

-- ── 2. Session location cache ─────────────────────────────────────────────
-- Populated lazily by /api/admin/sessions/geo after an operator clicks
-- "Locate". ip_address / user_agent already exist on sessions; these columns
-- only cache the resolved geolocation so repeat views are free.
ALTER TABLE public.sessions
  ADD COLUMN IF NOT EXISTS location jsonb;

COMMENT ON COLUMN public.sessions.location IS
  'Cached reverse-geo result for ip_address: { city, region, country, countryCode, lat, lng, isp, resolvedAt }';

CREATE INDEX IF NOT EXISTS idx_sessions_last_seen
  ON public.sessions (last_seen_at DESC)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_sessions_ip_address
  ON public.sessions (ip_address)
  WHERE revoked_at IS NULL;

COMMIT;
