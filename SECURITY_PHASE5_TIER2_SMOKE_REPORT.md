# SECURITY PHASE 5 — TIER-2 READ-PATH SMOKE TEST REPORT

## Method
- Seeded **exactly one deterministic row per Tier-2 table** on `seciso`
  (`confirmed_knowledge`, `roll_format_rules`, `class_doubt_escalations`,
  `branch_regulation_bindings`; `agent_manifests` left at its pre-existing
  0-row state since it is the app-side producer manifest).
- All probes run as the **`gate_app` pool role** — the same role the
  production app pool connects as — using the exact GUC set the app's
  `query()` / `withTransaction()` helpers establish
  (`src/lib/postgres.ts:217-227, 280-303`).
- Every probe is `BEGIN … ROLLBACK` (txn-local GUCs, zero data mutation).

## Results

| # | Requirement | Probe | Result |
|---|-------------|-------|--------|
| 1 | 5 tables carry verified-read policies | `pg_policies` on all 5 | **PASS** — 5/5 `*_gate_app_verified_read` present, `gate_app`-scoped, `auth_verified='1'`-gated |
| 2 | Read paths establish verified identity context | code audit of `query()` options | **FINDING A** (see below) |
| 3 | Authorized user receives expected records | verified read (`auth_verified=1`) | **PASS** — all 4 seeded tables: 1 row each visible |
| 4 | Unauthenticated user receives no protected records | empty GUC context | **PASS** — 0 rows on all 4 |
| 5 | Cross-user / cross-department access denied | owner vs other-user; role mismatch | **FINDING B** (see below) |
| 6 | Missing/invalid auth context fails closed | `auth_verified=''` | **PASS** — 0 rows (except Finding B) |
| 7 | No route silently treats authz failure as empty result | code audit | **FINDING C** (see below) |

### PASS evidence (exact probe outputs)
```
unverified (auth_verified='') : confirmed=0 roll_format=0 bindings=0 agent_manifests=0
verified   (auth_verified='1') : confirmed=1 roll_format=1 class_doubt=1 bindings=1
anon (all GUCs empty)          : confirmed=0 roll_format=0 bindings=0 agent_manifests=0
```

---

## FINDING A — `class_doubt_member_or_target_read` is forgery-vulnerable (HIGH)

**The live policy (prod + seciso, byte-identical):**
```sql
SELECT ... TO {public}
USING (asked_by = (NULLIF(current_setting('app.user_id', true),''))::uuid
      OR publish_to_class = true
      OR target_role = NULLIF(current_setting('app.role', true),''))
```

It anchors authorization on `app.user_id` and `app.role` — **GUCs that the
application itself sets on every request** (`postgres.ts:217-223` sets
`app.current_user_id`/`app.user_id`/`app.role` from the caller-supplied
`currentUserId`/`currentRole` options). Combined with `pg_hba` trust on
loopback (lines 117/119/121: `all all trust`) and the app pool's broad
`gate_app` base ACL (by design, Phase 5 note), any process that can obtain a
`gate_app` connection — or forge the caller-supplied options upstream — can
read **any** class-doubt row by claiming `app.role = '<target_role>'` or
`app.user_id = '<owner>'`, with **no verified-token requirement**.

**Live proof (seciso, gate_app):**
```
other-user-unverified  (user_id=3333..., role=student, target=faculty): 1 row  ← LEAK
cross-dept-unverified  (role=hosteller, target=faculty):                 1 row  ← LEAK
owner-unverified       (user_id=2222... = asked_by):                      1 row
```
Owner-read is legitimate; the other two are **not** — they succeed purely
because the policy trusts the forgable GUCs.

**Why it matters now:** my Tier-2 blanket retirement was designed to make
these 5 tables fail-closed. For 4 of 5 it did (`confirmed_knowledge`,
`roll_format_rules`, `branch_regulation_bindings`, `agent_manifests` =
0 rows unverified). `class_doubt_escalations` still leaks through this
*member-scoped* (not blanket) policy because its predicate reads the same
forgeable GUCs the app writes. **The retirement is therefore incomplete
for that table.**

**Fix (proposed, not yet applied):** re-anchor the policy on the
verified-identity GUC set:
```sql
ALTER POLICY class_doubt_member_or_target_read ON public.class_doubt_escalations
  USING (
    current_setting('app.auth_verified', true) = '1' AND (
      asked_by = (NULLIF(current_setting('app.current_user_id', true),''))::uuid
      OR publish_to_class = true
      OR target_role = NULLIF(current_setting('app.current_role', true),''))
  );
```
(i.e., require the verified-token flag AND read identity from
`app.current_user_id`/`app.current_role` *only within* that verified
context). Must be validated against the 17 app read sites before applying.

---

## FINDING B — 4 PUBLIC-executable read-helper DEFINER fns (MEDIUM, Phase 6)

`get_guardian_wards`, `get_supervised_locations`, `get_user_department`,
`get_warden_hostel` are `SECURITY DEFINER` and still PUBLIC-executable
(prod posture gate residual: pubexec=6 = pgaudit×2 by-design + these 4).
Each escalates to its owner's privileges on read. **Caller inventory not
yet done** — required before revoking PUBLIC, per your constraint. Tracked
as Phase 6.

---

## FINDING C — `class_doubt_write_all` is a write-authorization gap (HIGH)

**The live policy (prod + seciso, byte-identical):**
```sql
ALL ... TO {public}  USING (true) WITH CHECK (true)
```
`FOR ALL` = SELECT+INSERT+UPDATE+DELETE for the `public` pseudo-role.
Any role — including `gate_app` and any future unprivileged role — can
**INSERT / UPDATE / DELETE** `class_doubt_escalations` with no predicate.
This is the only remaining `USING(true)` write blanket in the whole Tier-2
set (the other 4 tables' write policies are role-gated:
`agent_manifests_write_sysadmin` → `app.role='sysadmin'`,
`roll_format_rules_admin_write` → `app.role IN (admin,sysadmin)`).

**Consumer audit (write sites):** 9 routes update/insert
`class_doubt_escalations` (oie/hostel/faculty/hod/harness/chat-bridge).
All are `withTransaction`/`query` calls that pass `currentRole` from the
**request's verified auth context** (`auth.role`), so the intended writer
identity is the authenticated user's role, not `public`.

**Fix (proposed, not yet applied):** replace the blanket with a
role-scoped write policy anchored on the verified context:
```sql
DROP POLICY class_doubt_write_all ON public.class_doubt_escalations;
CREATE POLICY class_doubt_write_verified ON public.class_doubt_escalations
  FOR ALL TO gate_app
  USING (current_setting('app.auth_verified', true) = '1')
  WITH CHECK (current_setting('app.auth_verified', true) = '1');
```
This preserves the app's write path (routes run under `gate_app` with a
verified token) while removing the public-wide write surface. Must confirm
no non-gate_app role currently relies on the blanket before applying.

---

## Finding 2 from your list (the 4 PUBLIC-exec helpers) — disposition
Held at Phase 6 pending caller inventory (FINDING B). Not remediated in
this pass; the posture gate tracks them as a residual warning (pubexec=6).

## What this means for "do not trade functionality for security"
- Findings A and C are **security holes in the current catalog**, not
  over-restrictions: the app's own code never *relies* on `public`-wide
  access to these tables — it writes/reads under `gate_app` + verified
  context. Retiring/renarrowing A and C removes unused public surface
  without touching the app path.
- The app-path risk you flagged (legitimate reads silently returning 0)
  is **real for Finding A's fix**: every one of the 17 class-doubt read
  sites must establish `app.auth_verified=1` + `app.current_user_id` /
  `app.current_role` for the read to return rows. Today most of those
  sites pass only `currentUserId`/`currentRole` (not `authVerified:true`),
  so **applying the A-fix without threading verified context through those
  routes WILL break them** (fail-closed to 0 rows). That is the
  functionality/security tradeoff to manage: the DB fix is safe; the app
  re-point is the work.

## Not committed
No migration has been applied for Findings A/C yet — both are staged as
proposals above. The already-applied `SECURITY_PHASE5_BLANKET_RETIREMENT`
left the 5 verified-read policies intact (5/5 confirmed).

## Next step (your call)
1. Author `SECURITY_PHASE5_CLASS_DOUBT_POLICY_FIX.sql` (A + C in one
   migration, gated, with rollback).
2. Thread `authVerified: true` + verified identity into the 17
   class-doubt read sites and 9 write sites (app re-point).
3. Re-run smoke + 68-test suite; only then commit.
