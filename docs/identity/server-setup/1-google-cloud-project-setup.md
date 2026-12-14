# Google Cloud Project Setup

**Step 1 of 14** · Part of the Identity Operations Center SSO deployment.

---

## What you need

- A Google account with billing enabled (or a trial account — SSO itself is free; only the domain/hostname costs money).
- A college email address that can receive Google Cloud notifications.

## Steps

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project named **`College-Monitoring-SSO`**.
   - Project ID: `college-monitoring-sso` (or auto-generated; note it).
   - No billing account required for the OAuth client itself.
3. In the project, navigate to **APIs & Services → OAuth consent screen**.
   - User type: **External** (personal Gmail users and any Google accounts).
   - Authorised domains: add your college domain if you have one (e.g. `jntuhcej.edu.in`). For testing, you can leave this empty.
   - Application name: `JNTUH UCEJ Campus Portal` (or your college's name).
   - Support email: the college admin email that will receive Google's production readiness notifications.
   - Privacy policy URL: any public URL with the college's privacy policy.
   - Scopes:
     - `openid` (default, always granted)
     - `email` — mark as **required**
     - `profile` — mark as **required**
     - `address` / `phone` / `calendar` etc. — mark as **optional** only if actually used.
4. Click **Save**.
5. Navigate to **APIs & Services → OAuth Clients**.
6. Click **Create Client ID**.
7. Client type: **Web application**.
8. Name: `JNTUH UCEJ Monitoring SSO`.
9. **Authorised redirect URIs** — add the Keycloak Google broker callback URL. You will not know this until after Step 5 (Keycloak realm setup). For now, create the client and add the callback later via **Edit → Authorised redirect URIs**.
10. **Authorised JavaScript origins** — add the application origin, e.g. `https://monitor.jntuhcej.edu.in` (only needed if the app loads Google Identity Services SDK in the browser; for Keycloak broker flow this is optional).
11. **Client secret** — click **Generate** under the client. Copy it immediately. This secret will be entered into Keycloak, **not** the monitoring application.

## Values to record

| Value | Where it goes |
|---|---|
| Project ID | `docs/identity/server-setup/` — Google Cloud tab in wizard Step 2 |
| OAuth Client ID | Keycloak → Identity Providers → Google → Client ID |
| OAuth Client Secret | Keycloak → Identity Providers → Google → Client Secret |
| Support email | Google Cloud consent screen (already saved) |
| College domain | Google Cloud consent screen → Authorised domains (if applicable) |

## Verification

- The OAuth client appears in **OAuth Clients** list with a **Status: Active**.
- The consent screen shows **Publishing status: In testing**. For production, publish and verify the college domain (see `production-verification.md`).
- The Client ID starts with `xxxx.apps.googleusercontent.com`.

## Common mistakes

- Adding the monitoring app's callback URL (`https://monitor.jntuhcej.edu.in/auth/callback`) as an Authorised redirect URI instead of the **Keycloak** broker callback. The two are different: Google redirects to Keycloak; Keycloak redirects to the monitoring app.
- Leaving the consent screen in **In testing** for production. Users outside the test email list will get an error.
