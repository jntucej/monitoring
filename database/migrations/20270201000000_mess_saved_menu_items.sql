-- 20270201000000_mess_saved_menu_items.sql
--
-- Personal saved menu library for the mess in-charge.
--
-- A mess in-charge frequently repeats the same dishes across days. Instead of
-- re-typing code + label every time they build today's menu, they can save a
-- personal shortlist here and pick from it when setting the daily menu.
-- Saved items are per-user (user isolation) and reference the global catalog
-- code (mess_menu_items.code) so the daily menu editor can resolve the label.

BEGIN;

CREATE TABLE IF NOT EXISTS public.mess_saved_menu_items (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  code        text NOT NULL,
  label       text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, code)
);

CREATE INDEX IF NOT EXISTS idx_mess_saved_menu_items_user_id
  ON public.mess_saved_menu_items(user_id, created_at DESC);

COMMENT ON TABLE public.mess_saved_menu_items IS
  'Per-mess-in-charge saved menu items reused when building the daily menu.';

COMMENT ON COLUMN public.mess_saved_menu_items.code IS
  'Catalog code (mess_menu_items.code) of the saved dish.';
COMMENT ON COLUMN public.mess_saved_menu_items.label IS
  'Human-friendly label for the saved dish.';
