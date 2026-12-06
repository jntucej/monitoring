CREATE TABLE IF NOT EXISTS public.supervisor_department_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supervisor_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  department_id TEXT,
  ticket_number TEXT,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sdf_department ON public.supervisor_department_feedback(department_id);
CREATE INDEX IF NOT EXISTS idx_sdf_created ON public.supervisor_department_feedback(created_at DESC);
