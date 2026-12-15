# Production Environment Variables

**Step 9 of 14** · Prerequisites: Steps 1–8 complete.

---

## Purpose

Lists the environment variables the monitoring stack and Keycloak need in production. **Client secrets are not placed in the app's `.env`** — they live in the provider record (Keycloak / database) and are masked in all exports.

## A. Monitoring application

| Variable | Value | Notes |
|---|---|---|
| `NODE_ENV` | `production` | Standard. |
| `AUTH_MODE` | `live` | `mock` is the current identity implementation; set `live` when the Postgres identity repo is wired. Until then the identity layer runs in-memory and returns simulated providers. |
| `DATABASE_URL` | (Postgres DSN) | `gate_monitor` DB. |
| `KEYCLOAK_ISSUER` | `https://<host>/auth/realms/college` | OIDC issuer; used to fetch discovery. |
| `KEYCLOAK_CLIENT_ID` | `campus-monitoring` | Public client id (not the secret). |
| `KEYCLOAK_CLIENT_SECRET` | (generated) | **Server-side only.** Inject via process env / secret manager, never commit. |
| `COOKIE_SECURE` | `true` | Set when behind HTTPS. |
| `COOKIE_SAMESITE` | `lax` | Default. |

> The Google OAuth **Client ID** is public; the **Client Secret** is stored in the Keycloak Google identity-provider record (Step 5), not in app env vars.

## B. Keycloak

| Variable | Value | Notes |
|---|---|---|
| `KC_BOOTSTRAP_ADMIN_USERNAME` | (admin) | First-run admin; rotate after init. |
| `KC_BOOTSTRAP_ADMIN_PASSWORD` | (secret) | Rotate after init. |
| `KC_DB_URL` | (Keycloak Postgres DSN) | Separate `keycloak_db` — do **not** share `gate_monitor`. |
| `KC_DB_USERNAME` / `KC_DB_PASSWORD` | (creds) | Least-privilege DB user. |
| `KC_HTTP_HOST` / `KC_HTTP_PORT` | `0.0.0.0` / `8080` | Bound to localhost; exposed via reverse proxy. |
| `KEYCLOAK_FRONTEND_URL` | `https://<host>/auth` | Public console URL. |

## C. Where secrets live

| Secret | Stored in | Redacted in export? |
|---|---|---|
| Google OAuth Client Secret | Keycloak IDP record | yes |
| Keycloak client secret | app env / secret manager | yes |
| DB credentials | `.env` / secret manager | yes |
| Admin bootstrap creds | Keycloak (one-time) | yes |

The admin **Configuration export without secrets** (Step 10 / `operations`) scrubs every field matching `secret|token|password|key|credential`.
