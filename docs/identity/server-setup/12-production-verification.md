# Production Verification

**Step 12 of 14** · Prerequisites: Steps 1–11 complete.

---

## Purpose

A go/no-go checklist to confirm the identity stack is live, secure, and correct before declaring production-ready.

## A. Discovery & endpoints

```bash
# 1. OIDC discovery is reachable and lists all six endpoints.
curl -fsS https://campus.ucej.in/auth/realms/college/.well-known/openid-configuration | jq .

# 2. App callback is routed (not a 404).
curl -sI https://campus.ucej.in/identity/oidc/callback | head -1

# 3. Public SSO entry point returns a structured response (not 503 when configured).
curl -fsS https://campus.ucej.in/api/v1/identity/auth/sso/google
```

A configured provider returns `{ success: true, data: { authorizeUrl, state, codeVerifier } }`. A 503 with `PROVIDER_NOT_CONFIGURED` means the wizard has not been saved yet.

## B. End-to-end sign-in

1. Open `/login`, click **Sign in with Google**.
2. Consent on the Google account that was provisioned (Step 8).
3. Redirect returns to `/identity/oidc/callback` → then into the app.
4. Confirm the user is signed in and the account status is active.

## C. Admin UI checks

| Page | Pass condition |
|---|---|
| `/identity/overview` | summary + provider status render |
| `/identity/providers/google` | provider record, client secret masked |
| `/identity/keycloak` | discovery fetch returns all 6 endpoints |
| `/identity/diagnostics` | app health + provider + DB + sessions, live vs simulated labelled |
| `/identity/identity-links` | the linked Google subject is `linked` |
| `/identity/conflicts` | no unresolved conflicts (or resolved) |
| `/identity/audit` | `identity.external_identity.linked` event present |

## D. Negative tests

| Test | Expected |
|---|---|
| Unknown Google account | rejected — no account created |
| Tampered `state` on callback | 400/401, request dropped |
| Unverified email link | blocked (`autoLink=false`) |
| Export without secrets | all secret fields `[redacted]` |

## E. Go/no-go

All of A–D must pass. If any fail, jump to **troubleshooting** (Step 13).
