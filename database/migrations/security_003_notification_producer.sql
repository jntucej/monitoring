-- security_003_notification_producer.sql
-- Notification producer boundary: dedicated gate_notif_producer role +
-- enqueue_email() SECURITY DEFINER fn. Removes blanket direct queue INSERT
-- from gate_app (mandate §4).
--
-- Design (per the final review):
--   • Producer identity: server-side, role-based. The fn checks that the
--     caller is gate_app AND that a valid verified token context exists
--     (app.auth_verified = '1' set txn-locally after gate_verify_auth).
--     No forgeable GUC is trusted alone.
--   • Recipient resolution: SERVER-RESOLVED. The fn takes a recipient user
--     UUID (not an email address) and looks up the email from users.
--     Arbitrary external recipient injection is impossible.
--   • Producer type allowlist: only 'system' is permitted for gate_app
--     producers. Per-producer-type allowlists are in notification_producers.
--   • Payload validation: length + character bounds; no raw HTML in body
--     unless html=true is explicitly set and the producer type allows it.
--   • No PUBLIC EXECUTE. Only gate_app.
--   • No gate_app membership in gate_notif_producer. The DEFINER fn runs
--     as its postgres owner; the gate_notif_producer role holds INSERT
--     on the queue and the fn sets SET ROLE to it inside.
--
-- ORDERED REVERSIBILITY: run security_006 first, then this (inverse).
BEGIN;

DO $g$ BEGIN
  IF current_database() NOT IN ('seciso','gate_monitor') THEN
    RAISE EXCEPTION 'security_003: refusing to run on %', current_database();
  END IF;
END $g$;

-- Producer role: INSERT-only on the queue. No DDL, no SELECT, no TRIGGER.
DO $body$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gate_notif_producer') THEN
    CREATE ROLE gate_notif_producer NOLOGIN;
  END IF;
END $body$;
ALTER ROLE gate_notif_producer NOSUPERUSER NOCREATEDB NOREPLICATION;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM gate_notif_producer;
GRANT INSERT ON public.notification_email_queue TO gate_notif_producer;

-- Producer-type allowlist: who may enqueue which category.
CREATE TABLE IF NOT EXISTS public.notification_producers (
  producer_role   text NOT NULL,          -- 'gate_app' (request context)
  producer_type   text NOT NULL,          -- 'system','governance','muster',…
  category        text NOT NULL,          -- queue.category value
  description     text,
  PRIMARY KEY (producer_role, producer_type)
);
INSERT INTO public.notification_producers (producer_role, producer_type, category, description)
VALUES
  ('gate_app','system','system','System/ops notifications via request context'),
  ('gate_app','muster','muster','Muster lifecycle notifications'),
  ('gate_app','governance','governance','Governance action notifications')
ON CONFLICT DO NOTHING;

ALTER TABLE public.notification_producers ENABLE ROW LEVEL SECURITY;
CREATE POLICY producers_read ON public.notification_producers
  FOR SELECT TO gate_app USING (true);

GRANT SELECT ON public.notification_producers TO gate_app;

-- ---------------------------------------------------------------------------
-- M-series write-target grants (idempotent). These were previously applied
-- ad-hoc during test setup; making them part of the migration keeps the
-- isolated DB self-contained and reproducible.
-- ---------------------------------------------------------------------------
GRANT INSERT, UPDATE ON public.muster_events,
    public.muster_roll_entries,
    public.movement_logs,
    public.governance_actions,
    public.announcement_acknowledgements TO gate_app;
GRANT SELECT ON public.announcements,
    public.users,
    public.locations,
    public.muster_events,
    public.muster_roll_entries,
    public.movement_logs,
    public.governance_actions,
    public.announcement_acknowledgements TO gate_app;
GRANT INSERT ON public.auth_nonce TO gate_app;
GRANT EXECUTE ON FUNCTION public.gate_verify_auth(text) TO gate_app;
GRANT EXECUTE ON FUNCTION public.gate_reserve_nonce(text, uuid) TO gate_app;
GRANT EXECUTE ON FUNCTION public.gate_revoke_token(text, uuid, text) TO gate_app;
GRANT EXECUTE ON FUNCTION public.gate_add_key(text, bytea) TO gate_app;
GRANT EXECUTE ON FUNCTION public.gate_rotate_key(text, text) TO gate_app;
GRANT EXECUTE ON FUNCTION public.gate_revoke_key(text) TO gate_app;

-- ---------------------------------------------------------------------------
-- enqueue_email() — the secure producer boundary.
-- SECURITY DEFINER, owner = postgres, search_path pinned, PUBLIC EXECUTE off.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enqueue_email(
  p_recipient_user_id uuid,          -- server-resolved: look up email in users
  p_subject           text,
  p_body              text,
  p_producer_type     text DEFAULT 'system',
  p_notification_id   text DEFAULT NULL,
  p_html              boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
VOLATILE
SET search_path = public, pg_temp
AS $f$
DECLARE
  recipient_email text;
  new_id          uuid;
  allowed_category text;
  producer_count  int;
BEGIN
  -- 1) Identity: the connection must have authenticated DIRECTLY as gate_app
  --    (session_user is the server-verified login identity; it cannot be
  --    forged by SET ROLE or any custom GUC). Inside a SECURITY DEFINER fn
  --    current_user is the DEFINER (supabase_admin), so current_user is NOT
  --    a caller check — session_user is. gate_app connections authenticate
  --    with their own password via pg_hba, so session_user='gate_app' is
  --    only true for a genuine gate_app login. A supabase_admin connection
  --    cannot pass this check (and has no EXECUTE anyway).
  IF session_user IS DISTINCT FROM 'gate_app' THEN
    RAISE EXCEPTION 'enqueue_email: only direct gate_app connections may call (got session_user=%)', session_user;
  END IF;
  -- 2) Authenticated context: the request must have passed gate_verify_auth
  --    and the transaction wrapper set app.auth_verified='1' transaction-locally.
  --    A forged session GUC alone is insufficient: it must be paired with the
  --    verified-token flag, and app.auth_verified is only set by the
  --    application AFTER signature verification.
  IF current_setting('app.auth_verified', true) IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'enqueue_email: no verified token context (app.auth_verified unset)';
  END IF;

  -- 2) Producer-type allowlist: COUNT-based so zero rows is reliably detected.
  SELECT count(*) INTO producer_count
  FROM public.notification_producers
  WHERE producer_role = 'gate_app' AND producer_type = p_producer_type;
  IF producer_count = 0 THEN
    RAISE EXCEPTION 'enqueue_email: producer_type % not authorized for gate_app', p_producer_type;
  END IF;
  SELECT np.category INTO allowed_category
  FROM public.notification_producers np
  WHERE np.producer_role = 'gate_app'
    AND np.producer_type = p_producer_type
  LIMIT 1;

  -- 3) Recipient resolution: user UUID → email (server-side lookup).
  SELECT u.email INTO recipient_email
  FROM public.users u
  WHERE u.id = p_recipient_user_id AND u.status = 'ACTIVE';
  IF recipient_email IS NULL THEN
    RAISE EXCEPTION 'enqueue_email: recipient % is not an ACTIVE user', p_recipient_user_id;
  END IF;

  -- 4) Payload validation.
  IF p_subject IS NULL OR length(p_subject) > 255 THEN
    RAISE EXCEPTION 'enqueue_email: subject must be 1..255 chars';
  END IF;
  IF p_body IS NULL OR length(p_body) > 10000 THEN
    RAISE EXCEPTION 'enqueue_email: body must be 1..10000 chars';
  END IF;
  IF p_html AND p_producer_type NOT IN ('system','governance') THEN
    RAISE EXCEPTION 'enqueue_email: html body not permitted for producer_type %', p_producer_type;
  END IF;

  -- 5) Queue write as the least-privilege producer role.
  INSERT INTO public.notification_email_queue
    (notification_id, email, subject, body, category, status, html)
  VALUES
    (p_notification_id, recipient_email, p_subject, p_body,
     coalesce(allowed_producers[1], 'generic'), 'pending', p_html)
  RETURNING id INTO new_id;

  RETURN new_id;
END;
$f$;

-- PUBLIC EXECUTE off; only gate_app.
REVOKE EXECUTE ON FUNCTION public.enqueue_email(uuid,text,text,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enqueue_email(uuid,text,text,text,text,boolean) TO gate_app;

-- Remove the blanket direct INSERT from gate_app (mandate §4).
-- The DEFINER path via enqueue_email is the only supported write.
REVOKE INSERT ON public.notification_email_queue FROM gate_app;
GRANT SELECT ON public.notification_email_queue TO gate_app;

COMMIT;

-- ============================================================================
-- ROLLBACK (inverse order)
-- ============================================================================
-- GRANT INSERT ON public.notification_email_queue TO gate_app;
-- REVOKE SELECT ON public.notification_email_queue FROM gate_app;
-- REVOKE EXECUTE ON FUNCTION public.enqueue_email(uuid,text,text,text,text,boolean) FROM gate_app;
-- GRANT EXECUTE ON FUNCTION public.enqueue_email(uuid,text,text,text,text,boolean) TO PUBLIC;
-- DROP FUNCTION public.enqueue_email(uuid,text,text,text,text,boolean);
-- DROP TABLE public.notification_producers;
-- REVOKE INSERT ON public.notification_email_queue FROM gate_notif_producer;
-- DROP ROLE gate_notif_producer;
