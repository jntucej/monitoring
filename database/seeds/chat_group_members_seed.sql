-- Seed chat_group_members for all 7 groups so /chat threads have real members.
-- Idempotent: ON CONFLICT (group_id, user_id) DO NOTHING.
-- Run as postgres (bypasses RLS on member_read check); data is live-verified after.

DO $$
DECLARE
  v_group UUID;
  v_user UUID;
  v_role TEXT;
BEGIN
  -- NOTE: users.status is stored UPPERCASE ('ACTIVE'/'DISABLED') in this DB.
  -- 1. campus-announcements: ALL active users, member role
  FOR v_group IN SELECT g.id FROM public.chat_groups g WHERE g.slug = 'campus-announcements' LOOP
    FOR v_user IN SELECT u.id FROM public.users u WHERE upper(u.status) = 'ACTIVE' LOOP
      INSERT INTO public.chat_group_members (group_id, user_id, member_role, membership_source)
      VALUES (v_group, v_user, 'member', 'explicit')
      ON CONFLICT (group_id, user_id) DO NOTHING;
    END LOOP;
  END LOOP;

  -- 2. hierarchy-hods: leadership + faculty
  FOR v_group IN SELECT g.id FROM public.chat_groups g WHERE g.slug = 'hierarchy-hods' LOOP
    FOR v_user IN SELECT u.id, u.role FROM public.users u WHERE upper(u.status) = 'ACTIVE' AND u.role IN ('principal','vice_principal','hod','faculty','admin','sysadmin') LOOP
      SELECT u2.role INTO v_role FROM public.users u2 WHERE u2.id = v_user;
      INSERT INTO public.chat_group_members (group_id, user_id, member_role, membership_source)
      VALUES (v_group, v_user, CASE WHEN v_role = 'principal' THEN 'owner' WHEN v_role IN ('admin','sysadmin') THEN 'moderator' ELSE 'member' END, 'explicit')
      ON CONFLICT (group_id, user_id) DO NOTHING;
    END LOOP;
  END LOOP;

  -- 3. hierarchy-hostel: hostel/warden ops
  FOR v_group IN SELECT g.id FROM public.chat_groups g WHERE g.slug = 'hierarchy-hostel' LOOP
    FOR v_user IN SELECT u.id, u.role FROM public.users u WHERE upper(u.status) = 'ACTIVE' AND u.role IN ('principal','hostel_manager','deputy_warden','caretaker','admin','sysadmin') LOOP
      SELECT u2.role INTO v_role FROM public.users u2 WHERE u2.id = v_user;
      INSERT INTO public.chat_group_members (group_id, user_id, member_role, membership_source)
      VALUES (v_group, v_user, CASE WHEN v_role = 'principal' THEN 'owner' WHEN v_role IN ('admin','sysadmin') THEN 'moderator' ELSE 'member' END, 'explicit')
      ON CONFLICT (group_id, user_id) DO NOTHING;
    END LOOP;
  END LOOP;

  -- 4. shift-gate-ops
  FOR v_group IN SELECT g.id FROM public.chat_groups g WHERE g.slug = 'shift-gate-ops' LOOP
    FOR v_user IN SELECT u.id, u.role FROM public.users u WHERE upper(u.status) = 'ACTIVE' AND u.role IN ('operator','supervisor','admin','sysadmin') LOOP
      SELECT u2.role INTO v_role FROM public.users u2 WHERE u2.id = v_user;
      INSERT INTO public.chat_group_members (group_id, user_id, member_role, membership_source)
      VALUES (v_group, v_user, CASE WHEN v_role IN ('supervisor','admin','sysadmin') THEN 'moderator' ELSE 'member' END, 'explicit')
      ON CONFLICT (group_id, user_id) DO NOTHING;
    END LOOP;
  END LOOP;

  -- 5. incident-campus-safety
  FOR v_group IN SELECT g.id FROM public.chat_groups g WHERE g.slug = 'incident-campus-safety' LOOP
    FOR v_user IN SELECT u.id, u.role FROM public.users u WHERE upper(u.status) = 'ACTIVE' AND u.role IN ('principal','vice_principal','supervisor','admin','sysadmin') LOOP
      SELECT u2.role INTO v_role FROM public.users u2 WHERE u2.id = v_user;
      INSERT INTO public.chat_group_members (group_id, user_id, member_role, membership_source)
      VALUES (v_group, v_user, CASE WHEN v_role = 'principal' THEN 'owner' WHEN v_role IN ('admin','sysadmin') THEN 'moderator' ELSE 'member' END, 'explicit')
      ON CONFLICT (group_id, user_id) DO NOTHING;
    END LOOP;
  END LOOP;

  -- 6/7. class groups: students enrolled in that class.
  -- students carry no class_id FK; chat_groups.class_id holds a classes UUID as text.
  INSERT INTO public.chat_group_members (group_id, user_id, member_role, membership_source)
  SELECT g.id, u.id, 'member', 'explicit'
  FROM public.chat_groups g
  JOIN public.classes c ON c.id = g.class_id::uuid
  JOIN public.students s ON s.year = c.year AND s.section = c.section
  JOIN public.users u ON u.id = s.id
  WHERE g.group_type = 'class' AND NOT g.is_archived
    AND upper(s.status) = 'ACTIVE' AND upper(u.status) = 'ACTIVE'
  ON CONFLICT (group_id, user_id) DO NOTHING;

  RAISE NOTICE 'chat group member seeding complete';
END $$;
