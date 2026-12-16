-- 20271230000019_hod_alert_prefs_rls.sql
--
-- RLS + grants for hod_alert_prefs so it matches the project's write
-- discipline (gate_app-managed backend write; self-scoped read/update for
-- the owning HOD). Idempotent.
--
-- Access model:
--   * service_role / gate_app — full (the /api/hod/preferences POST path
--     writes through the backend, which sets app.current_user_id but the
--     table is a low-cardinality pref store, so a backend FULL policy is the
--     correct posture, mirroring the established *_all_* pattern).
--   * authenticated (HOD/admin/sysadmin) — SELECT/UPDATE/INSERT only their
--     own row (user_id = app.current_user_id), so a HOD cannot read or write
--     another HOD's pref.
--
-- FORCE is intentionally NOT set on this table: the app writes its own
-- HOD's pref through the service path, and FORCE would only matter if the
-- table owner itself (postgres) needed to be locked out — the established
-- high-value-table FORCE migration (20270106000003) does not cover pref
-- stores. RLS is enabled (not forced) so the owner can still operate if
-- needed; the policies above are the real gate.

BEGIN;

ALTER TABLE public.hod_alert_prefs ENABLE ROW LEVEL SECURITY;

-- Backend (service/gate_app) — full, mirrors the existing *_all_* policies.
DROP POLICY IF EXISTS "service_role_all_hod_alert_prefs" ON public.hod_alert_prefs;
CREATE POLICY "service_role_all_hod_alert_prefs"
  ON public.hod_alert_prefs
  FOR ALL
  TO service_role, gate_app
  USING (true)
  WITH CHECK (true);

-- The app role reads/updates/inserts only its own pref row.
DROP POLICY IF EXISTS "user_own_hod_alert_prefs" ON public.hod_alert_prefs;
CREATE POLICY "user_own_hod_alert_prefs"
  ON public.hod_alert_prefs
  FOR SELECT, UPDATE, INSERT
  TO authenticated
  USING (user_id = current_setting('app.current_user_id', true)::uuid)
  WITH CHECK (user_id = current_setting('app.current_user_id', true)::uuid);

-- Grants: backend write + self-scoped DML for authenticated.
GRANT SELECT, INSERT, UPDATE ON public.hod_alert_prefs TO gate_app, service_role, authenticated;

COMMIT;
