-- Guard post / location schedule: locations guarded by security staff
CREATE TABLE IF NOT EXISTS public.guard_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  location TEXT,
  hostel_id TEXT,
  gender_scope TEXT CHECK (gender_scope IN ('male', 'female', 'mixed', 'all')) DEFAULT 'all',
  gate_id UUID REFERENCES public.gates(id) ON DELETE SET NULL,
  is_temporary BOOLEAN NOT NULL DEFAULT false,
  assigned_guard_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_by UUID REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.guard_post_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID REFERENCES public.guard_posts(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.users(id),
  action TEXT NOT NULL,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_guard_posts_assigned ON public.guard_posts(assigned_guard_id);
