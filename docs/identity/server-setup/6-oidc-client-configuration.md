# OIDC Client Configuration

**Step 6 of 14** · Prerequisites: Steps 1–5 complete (Keycloak realm + Google identity provider configured).

---

## Purpose

This step configures the monitoring application's OIDC client inside Keycloak — the client the app's backend uses to complete the authorization-code flow with PKCE.

## A. Create / verify the application client

Navigate to **Realm `college` → Clients → Create client** (or edit the existing one).

| Keycloak field | Value | Notes |
|---|---|---|
| **Client ID** | `campus-monitoring` | Fixed value, referenced by the app backend |
| **Client authentication** | ON | Confidential client — the backend (not the browser) is the client |
| **Client secret** | (generated) | **Server-side secret only.** Copy from Clients → Credentials. Never place in `.env`, frontend, Git, or logs. |
| **Valid redirect URIs** | `https://campus.ucej.in/identity/oidc/callback` | Exact app callback. No wildcards. |
| **Valid post-logout redirect URIs** | `https://campus.ucej.in` | Landing after logout. |
| **Standard flow** | ON | Authorization-code + PKCE. |
| **Implicit flow** | OFF | Do not enable — avoid token leakage via URL. |
| **Direct access grants** | OFF | Password grant is not used. |
| **Service accounts enabled** | OFF | Not needed. |

## B. Set client scopes

Add these client scopes to the client (Clients → campus-monitoring → Client scopes):
- `openid`, `profile`, `email` (default, always present)
- `roles` (optional — needed only if the app maps Keycloak role claims to institutional roles)

## C. Record the generated endpoints

Keycloak generates these under **Clients → campus-monitoring → Overview** and **Realm settings → Keys**. Copy them into the admin OIDC configuration UI:

```
Issuer:          https://<host>/auth/realms/college
Authorization:   https://<host>/auth/realms/college/protocol/openid-connect/auth
Token:           https://<host>/auth/realms/college/protocol/openid-connect/token
User-Info:       https://<host>/auth/realms/college/protocol/openid-connect/userinfo
JWKS:            https://<host>/auth/realms/college/protocol/openid-connect/certs
End Session:     https://<host>/auth/realms/college/protocol/openid-connect/logout
```

> `<host>` is your reverse-proxy hostname serving Keycloak (e.g. `campus.ucej.in`). Do not hard-code a local IP — the app reaches Keycloak over HTTPS.

## Verification

```bash
# Discovery document must be reachable and parse.
curl -fsS https://<host>/auth/realms/college/.well-known/openid-configuration
```

Then, in the admin UI, open **Identity → Keycloak / OIDC**, paste the issuer, and click **Fetch discovery document**. All six endpoints above must resolve.
