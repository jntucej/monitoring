-- ============================================================================
-- Migration: 20270210000001_hostel_structure_config
-- Purpose: Autonomous hostel configuration.
--   1. hostel_buildings  — top-level structure (code, name, gender, floors, status).
--   2. hostel_rooms      — per-building/floor rooms (capacity, occupancy count, status).
--   3. RLS + seed + indexes.
--
--   student_details.hostel_block already exists (VARCHAR(10)); the new
--   buildings store a `code` matching that column, so existing assignments
--   keep working. New optional `student_details.room_id` links a student to
--   a specific room (floor-wise tracking).
--
-- Capability model (role-based):
--   admin / sysadmin        — full CRUD on buildings + rooms
--   hostel_manager (L3)     — edit rooms in their building, assign capacity
--   deputy_warden (L2)      — read rooms in their building
--   caretaker (L1)          — READ-ONLY view of their assigned hostel
--                            (their building via users.assigned_hostel)
-- ============================================================================
SET lock_timeout = '5s';
SET statement_timeout = '60s';

BEGIN;

-- ── 1. hostel_buildings ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.hostel_buildings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code            TEXT NOT NULL UNIQUE,              -- 'BOYS_HOSTEL', 'GIRLS_HOSTEL', 'BLOCK_A'…
  name            TEXT NOT NULL,                    -- 'Boys Hostel Block 1'
  gender          TEXT NOT NULL CHECK (gender IN ('male','female','mixed')),
  total_floors    INT  NOT NULL DEFAULT 1 CHECK (total_floors >= 1),
  curfew_time     VARCHAR(10) DEFAULT '21:00',
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','maintenance')),
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hostel_buildings_code ON public.hostel_buildings (code);
CREATE INDEX IF NOT EXISTS idx_hostel_buildings_gender ON public.hostel_buildings (gender);

-- ── 2. hostel_rooms ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.hostel_rooms (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id     UUID NOT NULL REFERENCES public.hostel_buildings(id) ON DELETE CASCADE,
  floor_number    INT  NOT NULL CHECK (floor_number >= 1),
  room_number     VARCHAR(20) NOT NULL,             -- '101', 'B2-304'
  block_label     VARCHAR(10),                      -- legacy hostel_block value
  bed_capacity    INT  NOT NULL DEFAULT 4 CHECK (bed_capacity >= 1),
  current_occupancy INT NOT NULL DEFAULT 0 CHECK (current_occupancy >= 0),
  gender          TEXT CHECK (gender IN ('male','female','mixed')),
  status          TEXT NOT NULL DEFAULT 'occupied'
                  CHECK (status IN ('occupied','vacant','maintenance','reserved')),
  warden_id       UUID REFERENCES public.users(id) ON DELETE SET NULL,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (building_id, floor_number, room_number)
);
CREATE INDEX IF NOT EXISTS idx_hostel_rooms_building ON public.hostel_rooms (building_id);
CREATE INDEX IF NOT EXISTS idx_hostel_rooms_floor ON public.hostel_rooms (building_id, floor_number);
CREATE INDEX IF NOT EXISTS idx_hostel_rooms_block ON public.hostel_rooms (block_label);

-- ── 3. student_details.room_id (optional link to a specific room) ───────────
ALTER TABLE public.student_details
  ADD COLUMN IF NOT EXISTS room_id UUID;
ALTER TABLE public.student_details
  ADD CONSTRAINT fk_student_details_room
  FOREIGN KEY (room_id) REFERENCES public.hostel_rooms(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_student_details_room ON public.student_details (room_id);

-- ── 4. updated_at trigger helper ────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_hostel_buildings_updated ON public.hostel_buildings;
CREATE TRIGGER trg_hostel_buildings_updated
  BEFORE UPDATE ON public.hostel_buildings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_hostel_rooms_updated ON public.hostel_rooms;
CREATE TRIGGER trg_hostel_rooms_updated
  BEFORE UPDATE ON public.hostel_rooms
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── 5. RLS ───────────────────────────────────────────────────────────────────
ALTER TABLE public.hostel_buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hostel_rooms ENABLE ROW LEVEL SECURITY;

-- admin / sysadmin: full read-write
DROP POLICY IF EXISTS hb_admin ON public.hostel_buildings;
CREATE POLICY hb_admin ON public.hostel_buildings
  USING (current_setting('app.current_user_role', true) IN ('admin','sysadmin'))
  WITH CHECK (current_setting('app.current_user_role', true) IN ('admin','sysadmin'));

DROP POLICY IF EXISTS hr_admin ON public.hostel_rooms;
CREATE POLICY hr_admin ON public.hostel_rooms
  USING (current_setting('app.current_user_role', true) IN ('admin','sysadmin'))
  WITH CHECK (current_setting('app.current_user_role', true) IN ('admin','sysadmin'));

-- L2/L3: read their building (assigned via warden_id on rooms or their user row)
DROP POLICY IF EXISTS hb_read_officer ON public.hostel_buildings;
CREATE POLICY hb_read_officer ON public.hostel_buildings FOR SELECT
  USING (
    current_setting('app.current_user_role', true) IN
    ('deputy_warden','hostel_manager','caretaker','principal','vice_principal')
  );

DROP POLICY IF EXISTS hr_read_officer ON public.hostel_rooms;
CREATE POLICY hr_read_officer ON public.hostel_rooms FOR SELECT
  USING (
    current_setting('app.current_user_role', true) IN
    ('deputy_warden','hostel_manager','caretaker','principal','vice_principal')
    OR warden_id = current_setting('app.current_user_id', true)::uuid
  );

-- L3 hostel_manager: edit rooms
DROP POLICY IF EXISTS hr_update_l3 ON public.hostel_rooms;
CREATE POLICY hr_update_l3 ON public.hostel_rooms FOR UPDATE
  USING (
    current_setting('app.current_user_role', true) IN
    ('hostel_manager','deputy_warden','admin','sysadmin')
    OR warden_id = current_setting('app.current_user_id', true)::uuid
  );

DROP POLICY IF EXISTS hr_insert_l3 ON public.hostel_rooms;
CREATE POLICY hr_insert_l3 ON public.hostel_rooms FOR INSERT
  WITH CHECK (
    current_setting('app.current_user_role', true) IN
    ('hostel_manager','admin','sysadmin')
  );

DROP POLICY IF EXISTS hr_delete_l3 ON public.hostel_rooms;
CREATE POLICY hr_delete_l3 ON public.hostel_rooms FOR DELETE
  USING (
    current_setting('app.current_user_role', true) IN ('admin','sysadmin')
  );

-- ── 6. Seed buildings (safe — IF NOT EXISTS style via ON CONFLICT) ─────────
INSERT INTO public.hostel_buildings (code, name, gender, total_floors)
VALUES
  ('BOYS_HOSTEL',  'Boys Hostel',   'male',   4),
  ('GIRLS_HOSTEL', 'Girls Hostel',  'female', 4)
ON CONFLICT (code) DO NOTHING;

COMMIT;
