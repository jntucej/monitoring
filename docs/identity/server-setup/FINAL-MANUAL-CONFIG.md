# Identity Operations Center — Final Manual Configuration Report

This is the addendum-H deliverable: exactly what an administrator must configure
**by hand** in Google Cloud Console and Keycloak. Everything else is completed in
the guided UI. The app does **not** invent credentials, domains, or callbacks — it
reads the values you put here and validates them live.

> Current mode: the identity layer runs in-memory (`AUTH_MODE=*** Provider
> records and the "Sign in with Google" flow are therefore **simulated** until a
> real Keycloak + Google provider record is stored via the wizard. Diagnostics
> label simulated vs live so nothing looks "connected" when it is not.

---

## 1. Google Cloud Console (you do this)

Open https://console.cloud.google.com (a project with the Google Identity
Toolkit / OAuth consent enabled).

1. **Project** — create or select a GCP project.
   - Note: **Project ID** (Settings → project info). This fills wizard Step 2.

2. **OAuth consent screen** (APIs & Services → OAuth consent screen):
   - Set Application name = your college name (wizard Step 1 branding).
   - Support email + authorised domain (if you have a verified college domain).
   - Scopes: `openid`, `email`, `profile`.
   - **Publish** out of testing so non-whitelisted Google users can sign in.
   - Note: **Client ID** and **Client Secret** from the created OAuth client
     (Credentials → Create OAuth client → Web application). Wizard Steps 3–4.

3. **OAuth client** (Credentials):
   - Authorized JavaScript origins: `https://campus.ucej.in` (wizard Step 6).
   - Authorized redirect URI: `https://campus.ucej.in/identity/oidc/callback`.

4. **Do NOT invent** the client id/secret — copy the real values from the console.

## 2. Keycloak (you do this)

Keycloak is **not deployed on this host** (the wizard labels Steps 7–8 as such).
If you run Keycloak separately:

1. **Realm** `college` (or your realm). Note the **OIDC issuer**:
   `https://<host>/auth/realms/<realm>`.
2. **Google identity provider** (Realm → Identity providers → Google):
   - Alias `google`, Client ID + Secret from §1, default scopes
     `openid profile email`, Trust Email = ON (you verify `email_verified`),
     Store Tokens = OFF.
   - Copy the generated **Google callback URL** (wizard Step 7) into Google.
3. **Client** `campus-monitoring` (confidential):
   - Valid redirect URIs: `https://campus.ucej.in/identity/oidc/callback`.
   - Valid post-logout: `https://campus.ucej.in`.
   - Standard flow + PKCE ON. Note the **client secret** (server-side only).
4. Enter the issuer + client id/secret in **Identity → Keycloak / OIDC** and click
   **Fetch discovery document** — all six endpoints must resolve before the
   provider is "live".

## 3. What the guided UI handles for you (no manual step)

- **Google SSO Setup Wizard** (`/identity/providers/google/setup`, 12 steps) —
  collects the values from §1–2, shows *where each value comes from* + official
  links, and saves via `PATCH /api/v1/identity/providers/[id]` (secrets
  server-side only; never rendered).
- **OIDC Discovery** (`/identity/oidc`, `/identity/keycloak`) — live-fetches the
  discovery document when a real issuer is set.
- **Redirect URI validation** (`/identity/redirects`) — checks HTTPS + form.
- **Diagnostics** (`/identity/diagnostics`) — live app/provider/DB/session
  checks, labelled simulated vs real.
- **Lifecycle** — identity links, conflicts, access requests, onboarding,
  recovery (server-verified; no unverified email auto-linking).

## 4. Verification (Step 12)

- `GET /api/v1/identity/auth/sso/google` returns `{ success:true, authorizeUrl }`
  (not 503) once the provider is configured + enabled.
- A provisioned Google account signs in via **Sign in with Google** on `/login`.
- Discovery + audit show the link + `identity.external_identity.linked`.

## 5. Blocked / external

- `campus.ucej.in` public URL depends on the **Cloudflare tunnel ingress** being
  wired (Networks → Tunnels → `campus.ucej.in` → `http://localhost:80`) +
  "Always Use HTTPS". This is a dashboard action, not a code action.
- 4 drifted demo credentials (OPERATOR/WORKER/VISITOR/SYSADMIN) are left to the
  owner per instruction.
