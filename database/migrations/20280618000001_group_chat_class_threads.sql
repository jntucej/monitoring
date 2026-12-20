-- 20280618000001_group_chat_class_threads.sql
-- Fix the "group chat is broken for students" symptom: every student
-- membership in chat_group_members points at `campus-announcements`
-- (announcement_only = true). The group-chat hub therefore has an empty
-- live feed and every post/@bot/@agent attempt 403s.
--
-- This seed creates one real, postable class-scoped thread per ACTIVE
-- class_sections row and enrolls every active section member into it.
--
--   * chat_groups.class_id is TEXT (the existing rows hold fixed UUID
--     literals such as c0ffee00-...-1); we store the section's UUID so the
--     bot's RAG / privacy redirect keying stays stable.
--   * Idempotent: groups keyed by deterministic slug
--     `class-room-<reg>-<branch>-<year>-<section>`; enrollments deduped
--     by the (group_id, user_id) primary key.
--
-- membership_source='roster_sync' (a legal value on the check constraint).

WITH target AS (
  SELECT cs.section_id,
         'class-room-' || lower(cs.regulation_code) || '-' || lower(cs.branch_code)
           || '-' || cs.year_of_study || '-' || cs.section_name AS slug,
         cs.regulation_code || ' ' || cs.branch_code || ' ' || cs.year_of_study || '/'
           || cs.section_name AS name
    FROM public.class_sections cs
   WHERE cs.is_active = TRUE
)
INSERT INTO public.chat_groups
  (id, slug, name, group_type, scope_key, announcement_only,
   is_archived, created_by, class_id, is_single_class_room)
SELECT
  t.section_id,          -- deterministic: section UUID (a valid uuid value)
  t.slug,
  t.name,
  'class',
  t.slug,
  FALSE,
  FALSE,
  NULL,
  t.section_id::text,
  TRUE
FROM target t
WHERE NOT EXISTS (SELECT 1 FROM public.chat_groups g WHERE g.slug = t.slug);

-- Enroll every active section member into their class room.
INSERT INTO public.chat_group_members
  (group_id, user_id, member_role, membership_source, effective_from)
SELECT g.id, sm.student_id, 'member', 'roster_sync', NOW()
  FROM public.chat_groups g
  JOIN public.section_memberships sm ON sm.section_id = g.class_id::uuid
 WHERE sm.membership_status = 'ACTIVE'
   AND g.group_type = 'class'
   AND g.is_archived = FALSE
   AND NOT EXISTS (
     SELECT 1 FROM public.chat_group_members m
      WHERE m.group_id = g.id AND m.user_id = sm.student_id
   );
