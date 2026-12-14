# ADR-007 — SSO / Identity Operations Center Design Baseline

**Status:** Accepted (design baseline) · **Date:** 2026-12-14 · **Supersedes:** nothing (extends `docs/identity/`)

---

## 1. Context

The current IAM module (`/identity`) is fully mock: deterministic in-memory
repositories, no live Keycloak or Google tenant, no stored client secrets,
and a Postgres schema proposal (`docs/identity/migration-proposal.md`) that
has **not** been applied. The 453-commit update added an 8-step setup
wizard, OIDC discovery fetch, and 4 role-scoped import wizards on the mock
layer, but left the real-provider boundary undocumented and the
production-readiness checklist incomplete.

This ADR adopts the **Identity Operations Center** design as the target
architecture and fixes the three non-negotiable invariants.

## 2. Decision

The administrative SSO surface will be an **Identity Operations Center**
inside the existing monitoring project (sysadmin / admin routes), with
authentication itself remaining behind **Keycloak + a backend session
boundary**. Google is a Keycloak identity provider, not a direct
application dependency.

Target navigation (all routes must be navigable and responsive):

```
/identity/overview              /identity/keycloak
/identity/authentication        /identity/oidc
/identity/providers/google      /identity/redirects
/identity/providers/google/setup/identity/policies
/identity/users                 /identity/sessions
/identity/onboarding            /identity/recovery
/identity/identity-links        /identity/diagnostics
/identity/conflicts             /identity/audit
/identity/access-requests       /identity/configuration-history
/identity/roles
```

## 3. Non-negotiable invariants

1. **No public registration.** Only institutionally pre-provisioned accounts
   can access the system. Keycloak realm registration stays OFF.
2. **No unverified automatic account linking.** First-time Google
   authentication must match a pre-provisioned institutional account and
   pass server-side verification before a permanent external-identity
   mapping is created. Email-based auto-linking is prohibited.
3. **No configuration guessing.** The UI must generate the correct URLs,
   validate live server settings, and state exactly what remains
   incomplete. No invented credentials, domains, or callback URLs.

## 4. Setup wizard (8 steps, progress-persisting)

1. Application identity (college name, logo, support contact, app URL)
2. Google Cloud configuration (Project ID, Client ID, Client Secret, branding)
3. Domain & redirect configuration (authorized domains, JS origins, Keycloak callback)
4. Keycloak connection (base URL, realm, client ID/secret, OIDC discovery)
5. User directory connection (Postgres health, existing users, matching policy)
6. First-login policy (pre-provisioned requirement, linking rules, onboarding)
7. Security configuration (HTTPS, session lifetime, logout, admin recovery)
8. Verification (connection tests + complete first-login test)

Gate: **all checks passed before enabling login.**

## 5. Google Cloud Console checklist (manual step)

| Google section | What to configure |
|---|---|
| Project | `College-Monitoring-SSO` |
| Branding | College name, logo, support email |
| Audience | External (personal Gmail users) |
| Data Access | `openid`, `email`, `profile` |
| Clients | Web application |
| JavaScript origins | Application origin (if required) |
| Redirect URI | Keycloak Google broker callback (Keycloak-generated) |
| Verification | Production publishing + domain verification where applicable |

Handoff values to the server: Project ID, OAuth Client ID, OAuth Client
Secret (server-side only, never in the app), application support email,
authorized domain (when applicable), Keycloak callback URI.

## 6. Keycloak configuration (manual step)

| Item | Value |
|---|---|
| Realm | `college`, Enabled ON, Registration **OFF**, Login with email ON, Duplicate emails OFF |
| Google identity provider | Alias `google`; scopes `openid profile email`; Trust email only after `email_verified`; Store Tokens OFF; Account Linking Only OFF; register Keycloak-generated callback in Google |
| Monitoring client | `college-monitoring`, OpenID Connect, client authentication ON, Standard flow ON, Direct access grants OFF, Implicit flow OFF; Authorization Code + PKCE |
| First-broker-login flow | Custom: match existing user → verify → link; **never** the default auto-link |

## 7. Server-side configuration (env)

```
APP_ENV=production
AUTH_MODE=keycloak
KEYCLOAK_BASE_URL=https://auth.college-domain
KEYCLOAK_REALM=college
KEYCLOAK_CLIENT_ID=college-monitoring
KEYCLOAK_CLIENT_SECRET=<SERVER_SECRET>
GOOGLE_CLIENT_ID=<from Google Cloud>
GOOGLE_CLIENT_SECRET=<server-side only>
OIDC_ISSUER=https://auth.college-domain/realms/college
OIDC_SCOPES=openid profile email
SESSION_COOKIE_SECURE=true
SESSION_COOKIE_HTTPONLY=true
SESSION_COOKIE_SAMESITE=lax
```

Google credentials live in Keycloak, not duplicated in the application.
Exactly one authoritative secret-management location.

## 8. Login failure taxonomy (admin-visible)

| Code | Meaning |
|---|---|
| `UNKNOWN_INSTITUTIONAL_USER` | Account not pre-provisioned |
| `ACCOUNT_INACTIVE` | Institutional account inactive |
| `ACCOUNT_SUSPENDED` | Suspended |
| `EMAIL_NOT_VERIFIED` | Google email verification failed |
| `IDENTITY_LINK_CONFLICT` | Google identity already linked elsewhere |
| `OIDC_CONFIGURATION_ERROR` | Provider configuration invalid |
| `REDIRECT_URI_MISMATCH` | Callback URL mismatch |
| `KEYCLOAK_UNAVAILABLE` | Identity server unreachable |

## 9. Production verification checklist (17 gates)

Google OAuth credentials accepted · Google→Keycloak callback ·
Keycloak→app callback · OIDC issuer + signing keys validate · existing
user signs in · first-login linking secure · onboarding completes ·
returning user skips onboarding · unknown rejected · inactive rejected ·
suspended rejected · duplicate linking rejected · logout invalidates
session · admin revokes sessions · audit events recorded · HTTPS +
secure cookies · backup + admin recovery tested.

## 10. Execution order (fixed)

1. Finish UI + mock architecture (IOC, wizard, provisioning, diagnostics)
2. Deploy Keycloak (HTTPS, Postgres, realm, admin)
3. Create Google OAuth project
4. Connect Google → Keycloak
5. Connect monitoring app → Keycloak (OIDC client, redirects, sessions, tokens)
6. Import institutional users (pre-provision)
7. Test first-login + returning-login journeys (approved / unknown / inactive / suspended / conflict)
8. Enable college-wide login — only after 9. passes + backup/recovery check

## 11. Constraints & consequences

- No fabricated institutional data or fake connectivity in the UI; mock
  vs. live checks are separated visually.
- `docs/identity/migration-proposal.sql` stays **unapplied** until the
  schema is reviewed and the live Keycloak deployment exists.
- The IOC is an admin module of the monitoring project; it does not merge
  authorization policies of future UniversityOS tenants.
- Secret values never appear in the UI, logs, or configuration export.
