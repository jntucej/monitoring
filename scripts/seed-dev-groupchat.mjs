// Dev-only: seed a student group chat so /chat + @bot + stickers are reachable
// in the dev console. Idempotent (ON CONFLICT DO NOTHING). Refuses prod URLs.
// Usage: DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/gate_monitor node scripts/seed-dev-groupchat.mjs
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("FATAL: DATABASE_URL not set.");
  process.exit(1);
}
if (/prod|production|live/i.test(url)) {
  console.error("FATAL: DATABASE_URL looks production; refusing to seed dev data.");
  process.exit(1);
}

const GROUP_SLUG = "cse-3a-dev";
const GROUP_NAME = "CSE 3rd Year A — Dev Group";

const c = new pg.Client({ connectionString: url });
await c.connect();
try {
  await c.query("BEGIN");
  // 1) A faculty group owner (idempotent, deterministic id)
  const fac = "c0000003-0000-0000-0000-000000000001";
  await c.query(
    `INSERT INTO public.users (id, handle, name, email, role, password_hash, unique_id, status)
     VALUES ($1,'cseprof01','Prof. CSE Dev','cseprof01@cej.example','faculty','$2a$10$devseed','FAC-CSE-3A','ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [fac],
  );

  // 2) The class group (idempotent by slug)
  const gid = "c0000004-0000-0000-0000-000000000001";
  await c.query(
    `INSERT INTO public.chat_groups (id, slug, name, group_type, scope_key, created_by)
     VALUES ($1,$2,$3,'class','cse:3a',$4)
     ON CONFLICT (slug) DO NOTHING`,
    [gid, GROUP_SLUG, GROUP_NAME, fac],
  );

  // 3) Memberships: all seeded students + faculty owner.
  await c.query(
    `INSERT INTO public.chat_group_members (group_id, user_id, member_role, membership_source)
     SELECT $1, u.id, 'member', 'roster_sync'
       FROM public.users u
      WHERE u.role = 'student' AND u.status = 'ACTIVE'
     ON CONFLICT (group_id, user_id) DO NOTHING`,
    [gid],
  );
  await c.query(
    `INSERT INTO public.chat_group_members (group_id, user_id, member_role, membership_source)
     VALUES ($1, $2, 'owner', 'explicit')
     ON CONFLICT (group_id, user_id) DO NOTHING`,
    [gid, fac],
  );

  await c.query("COMMIT");
  const s = await c.query(
    `SELECT
       (SELECT count(*)::int FROM public.chat_groups WHERE slug=$1) AS groups,
       (SELECT count(*)::int FROM public.chat_group_members WHERE group_id=(SELECT id FROM public.chat_groups WHERE slug=$1)) AS members`,
    [GROUP_SLUG],
  );
  console.log("seeded dev group chat:", s.rows[0].groups, "group(s),", s.rows[0].members, "member(s)");
} catch (e) {
  await c.query("ROLLBACK");
  console.error("FATAL: group chat seed failed, rolled back:", e.message);
  process.exit(1);
} finally {
  await c.end();
}
