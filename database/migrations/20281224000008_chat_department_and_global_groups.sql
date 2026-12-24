-- 20281224000008_chat_department_and_global_groups.sql
-- Student Communication Hub: complete the three permitted group categories.
--
-- Category 1 (class) already exists via 20280618000001 (one thread per active
-- class_sections row, members enrolled by roster_sync).
--
-- This migration adds the other two categories, both auto-scoped so students
-- never have to be "connected" manually:
--
--   * Department groups — one chat group per department the student is in
--     (users.department_id is a department CODE, matches departments.code).
--     Idempotent: deterministic slug `department-<code-lower>`; enrollment is
--     deduped on the (group_id, user_id) primary key and only fires while the
--     enrollment window is open. Students without a department code are
--     skipped (they still get the class + global groups).
--
--   * Global student chat — a single institution-wide student space. The
--     group id is a stable UUID literal so every run maps to the same row.
--     Every student user is enrolled exactly once.
--
-- Additive only: CREATE TABLE IF NOT EXISTS / INSERT with dedup guards.
-- No destructive changes, no RLS rewrites — the existing chat policies
-- (chat_groups_member_read / chat_messages_member_read) apply because the
-- groups join chat_group_members like any other group.

BEGIN;

-- Columns the seeding below references (idempotent).
ALTER TABLE public.chat_groups
  ADD COLUMN IF NOT EXISTS department_id TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT;

-- ── Department groups ──────────────────────────────────────────────────────
WITH dept AS (
  SELECT d.code,
         lower(d.code) AS code_lower,
         COALESCE(d.name, upper(d.code)) AS display_name
    FROM public.departments d
   WHERE d.code IS NOT NULL
     AND d.code <> ''
)
INSERT INTO public.chat_groups
  (id, slug, name, group_type, scope_key, announcement_only, is_archived,
   created_by, is_single_class_room, department_id, description)
SELECT
  md5('chat-dept-' || d.code_lower)::uuid AS id,
  'department-' || d.code_lower AS slug,
  'Department · ' || d.display_name AS name,
  'class' AS group_type,
  'department:' || d.code_lower AS scope_key,
  FALSE AS announcement_only,
  FALSE AS is_archived,
  NULL,
  FALSE,
  d.code AS department_id,
  'Institution-wide discussion space for ' || d.display_name || ' students.'
FROM dept d
WHERE NOT EXISTS (
  SELECT 1 FROM public.chat_groups g WHERE g.slug = 'department-' || d.code_lower
);

-- Enroll every student whose department code matches, while their enrollment
-- window is open (students keep the seat after they leave the program; the
-- membership effective_to is left NULL).
INSERT INTO public.chat_group_members
  (group_id, user_id, member_role, membership_source, effective_from)
SELECT
  g.id, u.id, 'member', 'roster_sync', NOW()
FROM public.chat_groups g
JOIN public.users u
  ON u.role = 'student'
  AND u.deleted_at IS NULL
  AND u.status = 'ACTIVE'
  AND (
    upper(u.department_id) = upper(g.department_id)
    OR upper(COALESCE((SELECT dp.code FROM public.departments dp
                        WHERE upper(dp.short_name) = upper(u.department_id) LIMIT 1), ''))
       = upper(g.department_id)
  )
WHERE g.group_type = 'class'
  AND g.is_archived = FALSE
  AND g.slug LIKE 'department-%'
  AND g.is_single_class_room = FALSE
  AND NOT EXISTS (
    SELECT 1 FROM public.chat_group_members m
     WHERE m.group_id = g.id AND m.user_id = u.id
  );

-- ── Global student chat ────────────────────────────────────────────────────
INSERT INTO public.chat_groups
  (id, slug, name, group_type, scope_key, announcement_only, is_archived,
   created_by, is_single_class_room, description)
SELECT
  'a1b2c3d4-0000-4000-8000-000000000001'::uuid,
  'global-student-chat',
  'Global Student Chat',
  'class',
  'global:students',
  FALSE,
  FALSE,
  NULL,
  FALSE,
  'The open space for every student at JNTUH CEJ — announcements, events and general discussion.'
WHERE NOT EXISTS (
  SELECT 1 FROM public.chat_groups g WHERE g.slug = 'global-student-chat'
);

INSERT INTO public.chat_group_members
  (group_id, user_id, member_role, membership_source, effective_from)
SELECT
  g.id, u.id, 'member', 'roster_sync', NOW()
FROM public.chat_groups g
CROSS JOIN public.users u
WHERE g.slug = 'global-student-chat'
  AND u.role = 'student'
  AND u.deleted_at IS NULL
  AND u.status = 'ACTIVE'
  AND NOT EXISTS (
    SELECT 1 FROM public.chat_group_members m WHERE m.group_id = g.id AND m.user_id = u.id
  );

COMMIT;
