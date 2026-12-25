// worker/jobs/chat_group_sync.js
/**
 * Keeps the three Student Communication Hub group categories wired to
 * students continuously, so groups can never "disconnect" from their
 * audience again (the class-room seed in migration 20280618000001 ran once;
 * students added afterwards or students whose department/section changed
 * were never enrolled — that was the reported bug).
 *
 * What it maintains (all idempotent, deduped on PKs, membership_source
 * 'roster_sync' so manual/explicit memberships are never touched):
 *
 *   1. Class groups — one chat_groups row per ACTIVE class_sections row
 *      (deterministic id = section uuid), plus enrollment of every ACTIVE
 *      section member.
 *   2. Department groups — one row per students' department code
 *      (slug department-<code>), enrolled by users.department_id match.
 *   3. Global student chat — one fixed group (slug global-student-chat),
 *      every active student enrolled.
 *
 * It also re-opens expired roster_sync memberships (effective_to set by a
 * deactivation) when the source condition is true again, and closes
 * roster_sync memberships whose source condition went away (e.g. a
 * student left the program or their section was archived) — only
 * memberships it created; explicit owner/moderator memberships are never
 * expired or deleted.
 */
import { getWorkerDbPool } from "../db.js";

const CLASS_ROOM_TEMPLATE = `
  INSERT INTO public.chat_groups
    (id, slug, name, group_type, scope_key, announcement_only, is_archived,
     created_by, class_id, is_single_class_room, description)
  SELECT
    t.section_id,
    'class-room-' || lower(t.regulation_code) || '-' || lower(t.branch_code)
      || '-' || t.year_of_study || '-' || t.section_name,
    t.regulation_code || ' ' || t.branch_code || ' ' || t.year_of_study || '/' || t.section_name,
    'class', t.slug, FALSE, FALSE, NULL, t.section_id::text, TRUE,
    'Your class room — announcements and discussion for ' || t.name || '.'
    || COALESCE(' (' || t.regulation_code || ')', '')
  FROM (
    SELECT cs.section_id,
           'class-room-' || lower(cs.regulation_code) || '-' || lower(cs.branch_code)
             || '-' || cs.year_of_study || '-' || cs.section_name AS slug,
           cs.regulation_code || ' ' || cs.branch_code || ' ' || cs.year_of_study || '/' || cs.section_name AS name,
           cs.regulation_code
      FROM public.class_sections cs
     WHERE cs.is_active = TRUE
  ) t
  WHERE NOT EXISTS (
    SELECT 1 FROM public.chat_groups g WHERE g.id = t.section_id AND g.group_type = 'class'
  )
    AND NOT EXISTS (
    SELECT 1 FROM public.chat_groups g
     WHERE g.slug = 'class-room-' || lower(t.regulation_code) || '-' || lower(t.branch_code)
        || '-' || t.year_of_study || '-' || t.section_name
  )
`;

export async function runChatGroupSync() {
  const pool = getWorkerDbPool();
  let createdGroups = 0;
  let enrolled = 0;
  let reopened = 0;
  let closed = 0;

  // 1. Class rooms for active sections.
  {
    const r = await pool.query(CLASS_ROOM_TEMPLATE);
    createdGroups += r.rowCount ?? 0;
  }

  // 2. Department groups for every department code active students carry.
  {
    const r = await pool.query(`
      INSERT INTO public.chat_groups
        (id, slug, name, group_type, scope_key, announcement_only, is_archived,
         created_by, is_single_class_room, department_id, description)
      SELECT
        md5('chat-dept-' || lower(u.department_id))::uuid,
        'department-' || lower(u.department_id),
        'Department · ' || COALESCE(d.name, upper(u.department_id)),
        'class',
        'department:' || lower(u.department_id),
        FALSE, FALSE, NULL, FALSE,
        COALESCE(d.code, upper(u.department_id)),
        'Institution-wide discussion space for '
          || COALESCE(d.name, upper(u.department_id)) || ' students.'
      FROM (
        SELECT DISTINCT ON (u.department_id) u.department_id, u.role
          FROM public.users u
         WHERE u.role = 'student' AND u.deleted_at IS NULL
           AND u.status = 'ACTIVE' AND u.department_id IS NOT NULL
         ORDER BY u.department_id
      ) u
      LEFT JOIN public.departments d ON upper(d.code) = upper(u.department_id)
      WHERE lower(u.department_id) <> ''
        AND NOT EXISTS (
          SELECT 1 FROM public.chat_groups g WHERE g.slug = 'department-' || lower(u.department_id)
        )
    `);
    createdGroups += r.rowCount ?? 0;
  }

  // 3. Global student chat.
  {
    const r = await pool.query(`
      INSERT INTO public.chat_groups
        (id, slug, name, group_type, scope_key, announcement_only, is_archived,
         created_by, is_single_class_room, description)
      SELECT
        'a1b2c3d4-0000-4000-8000-000000000001'::uuid,
        'global-student-chat',
        'Global Student Chat',
        'class',
        'global:students',
        FALSE, FALSE, NULL, FALSE,
        'The open space for every student at JNTUH CEJ — announcements, events and general discussion.'
      WHERE NOT EXISTS (SELECT 1 FROM public.chat_groups g WHERE g.slug = 'global-student-chat')
    `);
    createdGroups += r.rowCount ?? 0;
  }

  // 4. Enrollment: class rooms (ACTIVE section members).
  {
    const r = await pool.query(`
      INSERT INTO public.chat_group_members (group_id, user_id, member_role, membership_source, effective_from)
      SELECT g.id, sm.student_id, 'member', 'roster_sync', NOW()
        FROM public.chat_groups g
        JOIN public.section_memberships sm ON sm.section_id = g.class_id::uuid
       WHERE sm.membership_status = 'ACTIVE'
         AND g.group_type = 'class' AND g.is_archived = FALSE AND g.class_id IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM public.chat_group_members m WHERE m.group_id = g.id AND m.user_id = sm.student_id)
      ON CONFLICT (group_id, user_id) DO NOTHING
    `);
    enrolled += r.rowCount ?? 0;
  }

  // 5. Enrollment: department groups + global chat (active students only).
  {
    const r = await pool.query(`
      INSERT INTO public.chat_group_members (group_id, user_id, member_role, membership_source, effective_from)
      SELECT g.id, u.id, 'member', 'roster_sync', NOW()
        FROM public.chat_groups g
        JOIN public.users u
          ON u.role = 'student' AND u.deleted_at IS NULL AND u.status = 'ACTIVE'
         AND (
           (g.slug LIKE 'department-%' AND g.is_single_class_room = FALSE
             AND COALESCE(upper(g.department_id), '') = COALESCE(upper(u.department_id), ''))
           OR g.slug = 'global-student-chat'
         )
       WHERE g.group_type = 'class' AND g.is_archived = FALSE
      ON CONFLICT (group_id, user_id) DO NOTHING
    `);
    enrolled += r.rowCount ?? 0;
  }

  // 6. Reopen roster_sync memberships whose source condition holds again
  //    (previously closed when the student was deactivated / left).
  {
    const r = await pool.query(`
      UPDATE public.chat_group_members
         SET effective_to = NULL
       WHERE membership_source = 'roster_sync'
         AND effective_to IS NOT NULL
         AND EXISTS (
           SELECT 1 FROM public.users u
            WHERE u.id = chat_group_members.user_id
              AND u.role = 'student' AND u.deleted_at IS NULL AND u.status = 'ACTIVE'
         )
    `);
    reopened += r.rowCount ?? 0;
  }

  // 7. Close roster_sync memberships whose source condition no longer holds
  //    (student deactivated / deleted, or left the program).
  {
    const r = await pool.query(`
      UPDATE public.chat_group_members
         SET effective_to = NOW()
       WHERE membership_source = 'roster_sync'
         AND effective_to IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM public.users u
            WHERE u.id = chat_group_members.user_id
              AND u.role = 'student' AND u.deleted_at IS NULL AND u.status = 'ACTIVE'
         )
    `);
    closed += r.rowCount ?? 0;
  }

  return { createdGroups, enrolled, reopened, closed };
}

// Cron-style entry (registered in worker/index.mjs).
export default async function chatGroupSync() {
  const pool = getWorkerDbPool();
  const res = await runChatGroupSync();
  await pool.query(
    `INSERT INTO public.audit_logs (action, details) VALUES ('CHAT_GROUP_SYNC', $1::jsonb)`,
    [JSON.stringify({ ...res, at: new Date().toISOString() })],
  ).catch(() => {});
  return res;
}
