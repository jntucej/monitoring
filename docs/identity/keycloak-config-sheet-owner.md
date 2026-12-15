# Architecture B - server configuration sheet (OWNER fills later)

Status at issue: TESTING ONLY. AUTH_MODE=mock, sso_providers = 0 rows,
campus.ucej.in healthy (200), Keycloak running loopback-only.
NOTHING on this sheet is live until the owner fills it and separately
approves activation. Secrets are NEVER pasted in chat / git.

Server file to edit (on server only, keep chmod 600):
  /opt/monitoring/compose/.env

----------------------------------------------------------------------
A. GOOGLE CONSOLE (do this FIRST, in Google Cloud Console)
----------------------------------------------------------------------
GOOGLE_CLIENT_ID            = <existing server value, keep; do not change
                               unless you create a NEW OAuth client>
GOOGLE_CLIENT_SECRET        = <NEW secret you create there; delete the old
                               pasted one; paste ONLY into server .env>

Authorized redirect URI (Callback A) - needs public auth host first:
  https://AUTH_HOST/realms/college/broker/google/endpoint
  (AUTH_HOST = the public hostname YOU create, e.g. auth.ucej.in.
   Modern KC 26.x: NO /auth prefix. 127.0.0.1 is NOT registrable.)

What Google shows you to copy into server .env:
  Client ID      -> GOOGLE_CLIENT_ID
  Client secret  -> GOOGLE_CLIENT_SECRET   (server .env ONLY)

----------------------------------------------------------------------
B. SERVER .env  (/opt/monitoring/compose/.env) - KEY NAMES + VALUES
----------------------------------------------------------------------
AUTH_MODE                   = mock        (KEEP mock until testing passes;
                                           only owner may set live later)
KEYCLOAK_ISSUER             = http://keycloak:8080/realms/college
                              (internal, app->KC; KEEP as-is for testing.
                               Only change when AUTH_HOST exists, to
                               https://AUTH_HOST/realms/college)
KEYCLOAK_CLIENT_ID          = college-monitoring      (already set)
KEYCLOAK_CLIENT_SECRET      = <the KC client secret KC generated for
                               college-monitoring; already set server-side.
                               Read it in KC Admin > Clients >
                               college-monitoring > Credentials.
                               NEVER print/commit it. App uses THIS secret,
                               Google secret belongs inside Keycloak only>
KEYCLOAK_REALM              = college                 (already set if present)
GOOGLE_PROJECT_NAME         = <already set, keep>
GOOGLE_PROJECT_ID           = <already set, keep>
GOOGLE_CLIENT_ID            = <from Google Console section A>
GOOGLE_CLIENT_SECRET        = <NEW secret from section A, server .env ONLY>
KC_HOSTNAME                 = <BLANK for now. Later, with AUTH_HOST:
                               https://AUTH_HOST>
KC_HOSTNAME_STRICT          = false       (later with AUTH_HOST: true)

Exact variable names (copy-paste safe):
  AUTH_MODE
  KEYCLOAK_ISSUER
  KEYCLOAK_CLIENT_ID
  KEYCLOAK_CLIENT_SECRET
  KEYCLOAK_REALM
  GOOGLE_PROJECT_NAME
  GOOGLE_PROJECT_ID
  GOOGLE_CLIENT_ID
  GOOGLE_CLIENT_SECRET
  KC_HOSTNAME
  KC_HOSTNAME_STRICT

----------------------------------------------------------------------
C. KEYCLOAK ADMIN (realm college) - confirm after each change
----------------------------------------------------------------------
Realm:               college (enabled, registration OFF)
Client:              college-monitoring
  Redirect URI:      https://campus.ucej.in/api/v1/identity/auth/oidc/callback
                     (Callback B - already registered, do not duplicate)
  Web origins:       https://campus.ucej.in
  PKCE:              S256
Google IdP alias:    google (enabled, trustEmail ON,
                     scope: openid email profile)
  After editing .env: run ON SERVER:
    scripts/rotate-google-idp-secret.sh
  (reads secret from .env, updates KC, prints masked OK only)

----------------------------------------------------------------------
D. PUBLIC AUTH HOST (owner creates later) - names needed
----------------------------------------------------------------------
HOSTNAME you choose:  <e.g. auth.ucej.in - needs DNS + Cloudflare
                       tunnel ingress -> http://127.0.0.1:8081>
Then set:
  KC_HOSTNAME=https://<AUTH_HOST>  (+ restart KC only)
  Callback A in Google Console (section A above)
  KEYCLOAK_ISSUER=https://<AUTH_HOST>/realms/college (app env, later)

----------------------------------------------------------------------
E. CONFIRMED RIGHT NOW (testing period) - no action needed
----------------------------------------------------------------------
[x] campus.ucej.in / and /login = 200 (Cloudflare tunnel healthy)
[x] gate_web healthy; AUTH_MODE=mock; sso_providers empty (gate closed)
[x] gate_keycloak + gate_keycloak_postgres up, loopback only
    (127.0.0.1:8081 / 127.0.0.1:5433), own volumes, KC users = 0
[x] Realm college + client college-monitoring + Google IdP exist
[x] App code: PKCE/nonce/JWKS/callback/logout verified; tsc clean,
    60/60 identity tests pass
[x] Provisioning dry-run: 1583 users would-create, 0 dup/missing
[ ] Google secret rotation (section A/B) - OWNER, later
[ ] AUTH_HOST + DNS + tunnel ingress (section D) - OWNER, later
[ ] Tree reconcile /opt + web rebuild - separate approval, later
[ ] provisioning --apply, live test, AUTH_MODE=live - separate approval
