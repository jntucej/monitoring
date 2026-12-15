-- Additive, reversible provisioning index for architecture B (Keycloak).
--
-- keycloak_user_index maps the authoritative institutional account
-- (users.unique_id) to the Keycloak principal, so the 1,588-user directory can
-- be provisioned idempotently and queried without duplicating academic data.
--
--   user_id     -> users.id  (CASCADE: removing the account removes the mapping)
--   kc_username -> users.unique_id (stable institutional identifier, UNIQUE)
--   kc_user_id  -> Keycloak internal user id (set during sync)
--
-- No existing table is altered. RLS ON, gate_app policy. Rollback = DROP TABLE.
DO $$
BEGIN
  IF (SELECT count(*) FROM pg_class WHERE relname = 'keycloak_user_index') = 0 THEN
    CREATE TABLE keycloak_user_index (
      user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kc_username text NOT NULL,
      kc_user_id  text,
      synced_at   timestamptz NOT NULL DEFAULT now(),
      updated_at  timestamptz,
      PRIMARY KEY (user_id),
      CONSTRAINT kc_username_stable UNIQUE (kc_username)
    );

    CREATE INDEX kc_ui_username_idx ON keycloak_user_index (kc_username);
    CREATE INDEX kc_ui_kcid_idx     ON keycloak_user_index (kc_user_id) WHERE kc_user_id IS NOT NULL;

    ALTER TABLE keycloak_user_index ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS keycloak_user_index_gate_app ON keycloak_user_index;
    CREATE POLICY keycloak_user_index_gate_app ON keycloak_user_index
      FOR ALL TO gate_app USING (true) WITH CHECK (true);
  END IF;
END
$$;
