CREATE TABLE IF NOT EXISTS public.public_portal_config (
  config_key        TEXT PRIMARY KEY DEFAULT 'HOMEPAGE_MAIN',
  hero_word         TEXT NOT NULL DEFAULT 'ORCHESTRATED.',
  hero_thesis       TEXT NOT NULL DEFAULT 'One living institutional engine. Zero hardcoded rules. Every gate, classroom, hostel, and circular in sync.',
  show_simulator    BOOLEAN NOT NULL DEFAULT TRUE,
  show_public_notices BOOLEAN NOT NULL DEFAULT TRUE,
  cta_primary_label TEXT NOT NULL DEFAULT 'Enter Campus Portal',
  cta_primary_href  TEXT NOT NULL DEFAULT '/login',
  updated_by        UUID REFERENCES public.users(id),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.public_portal_config (config_key)
VALUES ('HOMEPAGE_MAIN')
ON CONFLICT (config_key) DO NOTHING;