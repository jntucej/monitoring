-- Migration: positions, person_positions, and hierarchy_relationships
--
-- Part of U4 (Position & Hierarchy Engine). These tables store the
-- canonical institutional position registry and multi-type relationship
-- graph. They are new — no existing `positions`, `person_positions`, or
-- `hierarchy_relationships` tables were found in the codebase or prior
-- migrations.
--
-- Design notes:
--   positions           — institutional offices (e.g. "Principal", "Controller of Examinations").
--                         Stable IDs; a position can be vacant (no occupant).
--   person_positions    — many-to-many: a person can hold multiple positions;
--                         a position can have multiple occupants if the
--                         institution explicitly supports co-occupancy.
--   hierarchy_relationships — typed, scoped, time-bound relationships between
--                         two entities (person or position). Each row is one
--                         relationship type; a pair can have multiple rows
--                         (reports-to, supervises, delegates-to, escalates-to, …).
--
-- No RLS changes; access is enforced by the API layer via withAuthorization.

CREATE TABLE IF NOT EXISTS positions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  position_key    TEXT NOT NULL UNIQUE,         -- e.g. 'principal', 'controller_examinations'
  display_title   TEXT NOT NULL,                -- human label
  description     TEXT,
  scope_type      TEXT NOT NULL DEFAULT 'institutional',  -- 'institutional' | 'department' | 'hostel' | 'exam' | 'security'
  scope_id        TEXT,                         -- optional scope (dept id, hostel block id, exam branch id)
  associated_roles TEXT[] NOT NULL DEFAULT '{}',-- role keys this position maps to
  occupancy_policy TEXT NOT NULL DEFAULT 'single', -- 'single' | 'co_occupancy'
  is_active       BOOLEAN NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_positions_scope ON positions (scope_type, scope_id);
CREATE INDEX IF NOT EXISTS idx_positions_role  ON positions USING GIN (associated_roles);

-- person_positions: who currently holds which position
CREATE TABLE IF NOT EXISTS person_positions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  position_id   UUID NOT NULL REFERENCES positions(id) ON DELETE CASCADE,
  is_occupant   BOOLEAN NOT NULL DEFAULT true,   -- true = currently in the role, false = acting/historical
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to   DATE,                            -- null = indefinite / still active
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, position_id, effective_from)
);

CREATE INDEX IF NOT EXISTS idx_person_positions_user ON person_positions (user_id);
CREATE INDEX IF NOT EXISTS idx_person_positions_pos  ON person_positions (position_id);

-- hierarchy_relationships: typed relationship rows
-- entity_type is 'user' or 'position'; entity_id is the corresponding stable ID.
CREATE TABLE IF NOT EXISTS hierarchy_relationships (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type     TEXT NOT NULL CHECK (source_type IN ('user', 'position')),
  source_id       UUID NOT NULL,
  target_type     TEXT NOT NULL CHECK (target_type IN ('user', 'position')),
  target_id       UUID NOT NULL,
  relationship    TEXT NOT NULL CHECK (relationship IN (
                      'reports_to',
                      'supervises',
                      'delegates_to',
                      'escalates_to',
                      'coordinates_with',
                      'collaborates_with',
                      'acts_on_behalf_of',
                      'associated_with'
                  )),
  scope_type      TEXT NOT NULL DEFAULT 'institutional',
  scope_id        TEXT,
  effective_from  DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to    DATE,
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'expired', 'revoked')),
  description     TEXT,
  created_by      UUID NOT NULL,
  approved_by     UUID,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hier_src ON hierarchy_relationships (source_type, source_id, relationship);
CREATE INDEX IF NOT EXISTS idx_hier_tgt ON hierarchy_relationships (target_type, target_id, relationship);
CREATE INDEX IF NOT EXISTS idx_hier_scope ON hierarchy_relationships (scope_type, scope_id);

-- Prevent self-referencing relationship rows at the DB level
ALTER TABLE hierarchy_relationships
  ADD CONSTRAINT chk_no_self_ref
  CHECK (NOT (source_type = target_type AND source_id = target_id));

-- updated_at trigger
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'set_updated_at') THEN
    CREATE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
    BEGIN NEW.updated_at := now(); RETURN NEW; END;
    $$ LANGUAGE plpgsql;
  END IF;
END
$$;

DROP TRIGGER IF EXISTS trg_positions_updated ON positions;
CREATE TRIGGER trg_positions_updated
  BEFORE UPDATE ON positions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_hier_updated ON hierarchy_relationships;
CREATE TRIGGER trg_hier_updated
  BEFORE UPDATE ON hierarchy_relationships
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── Canonical institutional position seeds (idempotent) ────────────────────
-- These are the authoritative positions for the 29-role institutional model.
-- Occupants are assigned via /api/positions/:id/occupants (never here),
-- because the user_id of a position's occupant varies per institution and
-- must be managed by an administrator, not baked into a migration.
--
-- created_by / approved_by reference the seeded admin so the audit columns
-- (NOT NULL) have valid values. The admin user id is looked up by role.
DO $$
DECLARE
  admin_id UUID;
BEGIN
  SELECT id INTO admin_id FROM users WHERE role = 'admin' AND status = 'ACTIVE' LIMIT 1;
  IF admin_id IS NULL THEN
    -- No admin user yet; skip relationship seeds (positions alone are safe).
    RETURN;
  END IF;

  INSERT INTO positions (position_key, display_title, description, scope_type, associated_roles) VALUES
    ('principal',                'Principal',                    'Institutional academic and administrative head.',                  'institutional', ARRAY['principal']),
    ('vice_principal',           'Vice Principal',               'Delegated academic and administrative responsibilities.',           'institutional', ARRAY['vice_principal']),
    ('dean',                     'Dean (Academic)',              'Academic leadership across departments and schools.',               'institutional', ARRAY['dean']),
    ('hod_cse',                  'Head of Department (CSE)',     'Departmental academic leadership for Computer Science & Engineering.','department',   ARRAY['hod']),
    ('controller_examinations',  'Controller of Examinations',   'Examination leadership and oversight.',                           'exam',         ARRAY['controller_examinations']),
    ('addl_controller_results',  'Additional Controller (Results)','Results administration, processing and publication.',            'exam',         ARRAY['addl_controller_results']),
    ('chief_warden',             'Chief Warden',                 'Hostel leadership and oversight.',                                'hostel',       ARRAY['chief_warden']),
    ('hostel_manager',           'Hostel Manager',               'Day-to-day hostel operations and facilities.',                    'hostel',       ARRAY['hostel_manager']),
    ('mess_incharge',            'Mess In-Charge',               'Mess and dining facility operations.',                            'hostel',       ARRAY['mess_incharge'])
  ON CONFLICT (position_key) DO UPDATE
    SET display_title   = EXCLUDED.display_title,
        description     = EXCLUDED.description,
        associated_roles = EXCLUDED.associated_roles;
END
$$;

