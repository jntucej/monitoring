# AUTH_MODE Live-Flip Runbook — Keycloak SSO (Gate Monitor, cejtest)

> One-step handoff doc to take Keycloak SSO from `AUTH_MODE=*** the
> institutional owner. The **code is complete and hardened** (JWKS + issuer
> + audience + nonce + `email_verified` verification; PKCE S256; 102/102
> identity unit tests green). What remains is an **operational cutover**:
> the realm/group layout, user linking, and the moment someone is
> authorized to flip the gate. This runbook sequences it safely and
> reversibly. **Nothing in it was executed** — it is the decision +
> execution pack, per `docs/user-manuals/DECISIONS-REQUIRED.md` #1/#7.

## 0. What is already true (verified live 2026-12-18, read-only)
- `gate_keycloak` Up; realm `college` discovery reachable:
  `https://auth.ucej.in/realms/college/.well-known/openid-configuration` → **200**.
- `.env` (gitignored, live): `KEYCLOAK_REALM=college`,
  `KEYCLOAK_CLIENT_ID=college-monitoring`,
  `KEYCLOAK_ISSUER=https://auth.ucej.in/realms/college`,
  `KEYCLOAK_CLIENT_SECRET=<set>`, `AUTH_MODE=***
- `sso_providers.keycloak` row: `enabled=true`, `client_id=college-monitoring`,
  `issuer_url=https://auth.ucej.in/realms/college`,
  `redirect_uri=https://campus.ucej.in/api/v1/identity/auth/oidc/callback`,
  `pkce_method=S256`, `auth_mode=client_secret_post`.
- Link targets: `users`=1591, `user_roles`=1610; `keycloak_user_index`=0,
  `external_identities`=0 (no institutional users linked yet).
- Gate behaviour: while `AUTH_MODE=*** the initiate + callback routes
  short-circuit to a labelled mock descriptor — **no** live redirect, no
  verifier leak (keycloak route.ts line 97-107; oidc/callback route.ts
  234-236). Flipping to `live` is the only switch.

## 1. The institutional decisions that must land FIRST (owner: security + IT)
Do **not** flip AUTH_MODE until 1.1–1.3 are answered; the code fails
closed and will reject sign-ins that don't match.

1.1 **Realm/group → role-key mapping.** The app resolves roles from its own
DB (`users.role` + `user_roles`), **never** from IdP claims. Keycloak realm
roles/groups are for **authn only**; the mapping to the 40 app role keys is
in `config_sso_role_mapping` (table exists, empty, operator-editable;
migration `20280102000001`). Decide the exact mapping, e.g.
`college-monitoring/role/HOD → hod`. (No mapping rows = users authenticate
but keep whatever role the app already assigned — confirm that is intended.)

1.2 **User linkage basis.** First Keycloak login links by **verified email**
(`keycloak-resolver.ts`: `first_link` matches `users.email`). Confirm
institutional Keycloak user emails match the `users.email` column for the
1591 accounts; any mismatch → `unknown_subject_and_email` denial. (If you
need subject-based linkage instead, that's a code change — flag it.)

1.3 **Rollout scope + who authorizes the flip.** Start with a **pilot
cohort** (e.g. 2–3 named accounts incl. one privileged), verify, then
widen. Name the person(s) authorized to run Step 3 and observe Step 4.

## 2. Pre-flight (run before flipping; all read-only)
```bash
# Realm reachable + healthy
curl -s -o /dev/null -w '%{http_code}\n' \
  https://auth.ucej.in/realms/college/.well-known/openid-configuration   # expect 200

# Provider row correct + enabled
docker exec gate_postgres psql -U postgres -d gate_monitor -c \
  "SELECT kind,enabled,client_id,issuer_url,redirect_uri FROM sso_providers WHERE kind='keycloak';"

# Confirm pilot users exist + active + email matches a Keycloak user
docker exec gate_postgres psql -U postgres -d gate_monitor -c \
  "SELECT id,email,status,role FROM users WHERE email IN ('<pilot>@…','<pilot2>@…');"
```

## 3. THE FLIP (the one-step cutover)
```bash
cd /opt/monitoring/compose
cp .env .env.bak-$(date +%Y%m%d%H%M)-authmode
sed -i 's/^AUTH_MODE=*** AUTH_MODE=live/' .env
grep -n '^AUTH_MODE=' .env          # confirm → live

# Recreate web only (env is read at container create; worker unchanged)
docker compose -f docker-compose.yml up -d --no-deps web
# wait until healthy (≤150s)
for i in $(seq 1 30); do
  docker inspect --format='{{.State.Health.Status}}' gate_web 2>/dev/null | grep -q healthy && break; sleep 5
done
```
> If the realm/group mapping (1.1) requires `config_sso_role_mapping` rows,
> insert them **before** the flip so the first live login resolves correctly.
> The flip itself is a one-line `.env` change — reversible in seconds (Step 5).

## 4. Verify the pilot (controlled, no production PII in logs)
1. Open `https://campus.ucej.in/login`, click **Keycloak SSO**.
2. Confirm you are redirected to `auth.ucej.in/realms/college` authorize URL,
   sign in, and are returned to the app → lands on the role default route
   with valid `access_token`/`refresh_token` cookies.
3. In the DB:
   ```bash
   docker exec gate_postgres psql -U postgres -d gate_monitor -c \
     "SELECT provider,provider_subject,status,linked_at FROM external_identities
      WHERE provider='keycloak' ORDER BY linked_at DESC LIMIT 5;"
   ```
   Expect a `status='linked'` row for the pilot (`first_link`).
4. Negative checks (must deny, no data leak):
   - a Keycloak user whose email has **no** `users` row → `account_not_found`.
   - a `users` row that is not `ACTIVE` → `account_inactive`.
   - captured/replayed authorize token → nonce mismatch → `invalid_state`.
   Denials redirect to `/login?ssoError=<code>` (no enumeration detail).
5. Confirm audit: `SELECT … FROM audit_log WHERE …` records the SSO sign-in
   with provider + effective role.

## 5. Rollback (seconds; no data loss)
```bash
cd /opt/monitoring/compose
sed -i 's/^AUTH_MODE=*** AUTH_MODE=***' .env
docker compose -f docker-compose.yml up -d --no-deps web
```
Flipping back to `mock` restores the fail-closed mock descriptor
immediately. Any `external_identities` rows created during the pilot are
harmless to keep (idempotent re-link) or can be purged:
`DELETE FROM external_identities WHERE provider='keycloak';`
(reversible re-link; only run if you want a clean slate).

## 6. Who does what (RACI)
| Step | Owner |
|---|---|
| 1.1–1.3 decisions (mapping, linkage, scope + sign-off) | Security + IT lead |
| 2 pre-flight | Ops (this runbook author / on-call) |
| 3 flip | Authorized person named in 1.3 |
| 4 pilot verify + negative checks | Security |
| 5 rollback | Same authorized person |
| Widen rollout + monitor | IT |

## 7. Do NOT
- Do not flip `AUTH_MODE=*** until 1.1–1.3 are closed.
- Do not hand the `KEYCLOAK_CLIENT_SECRET` / `GOOGLE_CLIENT_SECRET` values in
  any commit, log, or chat (they live only in the gitignored `.env`).
- Do not treat the mock descriptor as a successful sign-in — it is
  shape-only and explicitly non-authenticating.
- Do not link by Keycloak realm-role claim; roles come from the app DB
  (see 1.1).

## 8. Open until answered (→ DECISIONS-REQUIRED #1/#7)
- Exact realm/group → role-key mapping (1.1).
- Email-match coverage of the 1591 accounts (1.2).
- Named authorized flipper + pilot cohort (1.3).
- WebAuthn RP cutover is already done (`WEBAUTHN_RP_ID=campus.ucej.in`,
  2026-12-18) — no further action for that CONFLICT.
