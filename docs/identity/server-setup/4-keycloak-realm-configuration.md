# Keycloak Realm Configuration

**Step 4 of 14** · Prerequisite: `3-keycloak-deployment.md` complete, Keycloak admin console accessible.

---

## A. Create the college realm

1. Open the Keycloak admin console: `https://monitor.jntuhcej.edu.in/auth` (or `https://auth.jntuhcej.edu.in`).
2. Log in with `admin` / `KEYCLOAK_ADMIN_PASSWORD`.
3. Click the realm selector (top-left, default is `master`).
4. Click **Create realm**.
5. Realm name: **`college`**.
6. Click **Create**.

## B. Configure realm settings

Navigate to **Realm settings** (left sidebar) and set:

| Setting | Value | Notes |
|---|---|---|
| **Enabled** | ON | — |
| **Login → Registration** | OFF | No public self-registration |
| **Login → Login with email** | ON | Allows login with email instead of username |
| **Login → Duplicate emails** | OFF | Enforces unique email per user |
| **Login → Edit username** | OFF | Prevents identity confusion |
| **Actions → Default actions** | — | Leave defaults |
| **Security Defenses → Brute force protection** | ON | Recommended |
| **Sessions → SSO Session Idle** | `30m` | Adjustable per policy |
| **Sessions → SSO Session Max** | `8h` | Adjustable per policy |
| **Sessions → Remember me** | OFF (or ON) | Policy decision |
| **Themes → Login theme** | `keycloak` | Default; customise later if needed |

## C. Create the monitoring application client

1. Navigate to **Clients → Create client**.
2. Client type: **OpenID Connect**.
3. Client ID: **`college-monitoring`**.
4. Click **Save**.

### Client configuration

| Setting | Value |
|---|---|
| **Client authentication** | **ON** (confidential client — the monitoring app's backend is the client, not the browser) |
| **Standard flow** | **ON** (Authorization Code Flow) |
| **Direct access grants** | **OFF** (no password grant from the app) |
| **Implicit flow** | **OFF** |
| **Service accounts enabled** | **OFF** |

### Client → Redirect URIs

Add the monitoring app's callback:

```
https://monitor.jntuhcej.edu.in/auth/callback
```

(Adjust to your actual app domain.)

### Client → Web Origins

```
https://monitor.jntuhcej.edu.in
```

### Client → Authentication

Navigate to the **Authentication** tab and enable:

- **Require proof key for code exchange (PKCE)**: **ON** (for browser-based flows; harmless for confidential clients)

### Client → Client secret

Navigate to the **Credentials** tab. Copy the **Client secret**. This is a server-side secret — store it in the monitoring app's `.env` as `KEYCLOAK_CLIENT_SECRET`. Never commit it to git.

## D. OIDC endpoints (record these)

Navigate to **Clients → college-monitoring → Config → Endpoints** (or use the realm's `.well-known`):

```
Issuer:          https://monitor.jntuhcej.edu.in/auth/realms/college
Authorization:   https://monitor.jntuhcej.edu.in/auth/realms/college/protocol/openid-connect/auth
Token:           https://monitor.jntuhcej.edu.in/auth/realms/college/protocol/openid-connect/token
User Info:       https://monitor.jntuhcej.edu.in/auth/realms/college/protocol/openid-connect/userinfo
Logout:          https://monitor.jntuhcej.edu.in/auth/realms/college/protocol/openid-connect/logout
JWKS:            https://monitor.jntuhcej.edu.in/auth/realms/college/protocol/openid-connect/certs
```

The admin wizard will fetch and validate these automatically when a real Keycloak server is configured.

## E. Realm roles

Create the base roles that will map to institutional roles:

1. **Realm roles → Create role** — create each:
   - `student`
   - `faculty`
   - `staff`
   - `admin`
   - `sysadmin`
   - `principal`

These are Keycloak realm-level roles. Application-level permissions (which pages a role can access) are enforced by the monitoring application's RBAC layer, not by Keycloak.

## F. First-login flow (critical)

Navigate to **Authentication → Flows**.

1. Click **Actions → Copy** on `browser` and create a flow named **`first-login`**.
2. In the `first-login` flow:
   - **Remove** the `first-broker-login` action.
   - Add an **Existing User Only** authenticator (or a custom one) that:
     - Checks if the user exists in the institutional directory.
     - If not found → reject with `UNKNOWN_INSTITUTIONAL_USER`.
     - If found and active → proceed to identity linking.
     - If found and suspended → reject with `ACCOUNT_SUSPENDED`.
     - If found and inactive → reject with `ACCOUNT_INACTIVE`.
   - Add a **Verification** step (e.g. OTP sent to institutional email) before the external identity mapping is created.
3. Set the realm's **First broker login** flow to **`first-login`**.

> **Do not** use Keycloak's default `first-broker-login` flow. It creates a new user on first broker login if no match is found, which violates the **no public registration** invariant.

Details in `7-first-login-flow.md`.

## Values to record

| Value | Where it goes |
|---|---|
| Keycloak base URL | Wizard Step 4 (Keycloak connection) |
| Realm | `college` |
| OIDC issuer | `https://<base>/auth/realms/college` |
| Client ID | `college-monitoring` |
| Client secret | `.env` → `KEYCLOAK_CLIENT_SECRET` |
| Redirect URI | `https://monitor.jntuhcej.edu.in/auth/callback` |
