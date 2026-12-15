-- Fix update_student_presence(): permissions branch referenced NEW.user_id,
-- but public.permissions has requester_user_id / student_user_id (no user_id).
-- Every INSERT/UPDATE setting status='APPROVED' on permissions failed with
-- ERROR 42703 "record new has no field user_id" — including gate-pass mirrors
-- and any direct-generated hostel pass. Approval path in permissions API
-- inserts PENDING then updates, so it hit the same trigger on approval.
--
-- Fix: use coalesce(NEW.student_user_id, NEW.requester_user_id) as the
-- student id in the permissions branch. movement_logs branch unchanged.

BEGIN;

CREATE OR REPLACE FUNCTION public.update_student_presence()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  new_state text;
  new_block text;
  gate_type text;
  v_student_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'movement_logs' THEN
    SELECT g.type INTO gate_type FROM public.gates g WHERE g.id = NEW.gate_id;
    IF (NEW.category = 'hostel' OR gate_type = 'hostel') AND NEW.direction = 'IN' THEN
      new_state := 'in_hostel';
      SELECT COALESCE(sd.hostel_block, g.location) INTO new_block
        FROM public.users u
        LEFT JOIN public.student_details sd ON sd.user_id = u.id
        LEFT JOIN public.gates g ON g.id = NEW.gate_id
       WHERE u.id = NEW.user_id;
    ELSIF (NEW.category = 'hostel' OR gate_type = 'hostel') AND NEW.direction = 'OUT' THEN
      new_state := 'on_campus';
    ELSIF (NEW.category = 'main' OR gate_type = 'main') AND NEW.direction = 'OUT' THEN
      new_state := 'out';
    ELSIF (NEW.category = 'main' OR gate_type = 'main') AND NEW.direction = 'IN' THEN
      new_state := 'on_campus';
    END IF;

    IF new_state IS NOT NULL THEN
      INSERT INTO public.student_presence
        (student_id, state, since, block_id, last_scan_id, last_scan_at, updated_at)
      VALUES
        (NEW.user_id, new_state, NEW.timestamp, new_block, NEW.id, NEW.timestamp, NOW())
      ON CONFLICT (student_id) DO UPDATE SET
        state        = EXCLUDED.state,
        since        = EXCLUDED.since,
        block_id     = COALESCE(EXCLUDED.block_id, public.student_presence.block_id),
        last_scan_id = EXCLUDED.last_scan_id,
        last_scan_at = EXCLUDED.last_scan_at,
        updated_at   = NOW();
    END IF;
  ELSIF TG_TABLE_NAME = 'permissions' AND NEW.status = 'APPROVED' THEN
    -- permissions carries requester_user_id/student_user_id, not user_id.
    v_student_id := COALESCE(NEW.student_user_id, NEW.requester_user_id);
    IF v_student_id IS NOT NULL THEN
      INSERT INTO public.student_presence
        (student_id, state, since, active_leave_id, updated_at)
      VALUES
        (v_student_id, 'on_leave', NOW(), NEW.id, NOW())
      ON CONFLICT (student_id) DO UPDATE SET
        state           = 'on_leave',
        since           = NOW(),
        active_leave_id = NEW.id,
        updated_at      = NOW();
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DO $$
DECLARE
  has_filename BOOLEAN;
  has_checksum BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'schema_migrations' AND column_name = 'filename'
  ) INTO has_filename;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'schema_migrations' AND column_name = 'checksum'
  ) INTO has_checksum;

  IF has_filename AND has_checksum THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at, checksum)
    VALUES ('20271230000009', '20271230000009_fix_presence_trigger_user_id.sql', NOW(),
            md5('20271230000009_fix_presence_trigger_user_id'))
    ON CONFLICT (version) DO NOTHING;
  ELSIF has_filename THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at)
    VALUES ('20271230000009', '20271230000009_fix_presence_trigger_user_id.sql', NOW())
    ON CONFLICT (version) DO NOTHING;
  ELSE
    INSERT INTO public.schema_migrations (version, applied_at)
    VALUES ('20271230000009', NOW())
    ON CONFLICT (version) DO NOTHING;
  END IF;
END
$$;

COMMIT;
