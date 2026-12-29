-- database/migrations/20271229000001_faculty_nav_forwardfill.sql
--
-- Faculty console nav: forward-fill the rows for pages that shipped in code
-- but were never seeded into public.faculty_nav_items. The code registry
-- (src/config/roles/faculty.ts routes) is the fallback; these rows let the
-- catalog DB take over order + labels for the newly-exposed screens.
--
-- Idempotent: ON CONFLICT (item_key) DO NOTHING — existing seeded rows keep
-- their order and labels; new rows are appended after them.

INSERT INTO public.faculty_nav_items (item_key, label, icon, href, sort_order)
VALUES
  ('timetable',        'Timetable',            'calendar', '/faculty/timetable',              20),
  ('teaching-history', 'Teaching History',     'list',     '/faculty/teaching-history',       21),
  ('spatial-map',      'Spatial Map',          'map',      '/faculty/spatial-map',            22),
  ('attendance-import','Attendance Import',    'list',     '/faculty/attendance/import',      23),
  ('period-review',    'Period Review',        'list',     '/faculty/attendance/period-review',24),
  ('notifications',    'Notifications',        'list',     '/faculty/notifications',          25),
  ('imports',          'Import Wizard',        'list',     '/faculty/imports/wizard',         26),
  ('profile',          'Profile',              'user',     '/faculty/profile',                27)
ON CONFLICT (item_key) DO NOTHING;
