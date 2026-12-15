# First-Login Flow

**Step 7 of 14** · Prerequisites: Steps 1–6 complete.

---

## Purpose

Defines what happens when an institutional user authenticates for the first time (or when a Google identity attempts to link to an account). The flow is **verification-gated** — no unverified email-based auto-linking.

## The flow

```
Google sign-in (OAuth code + PKCE)
  → /api/v1/identity/auth/oidc/callback   (verifies token + PKCE, extracts claims)
  → claim: sub (stable Google subject)  ·  email / email_verified
  → matching:
      1. exact institutional_id match in the directory        → link / sign in
      2. verified_email match AND email_verified=true         → link / sign in
      3. no verified match                                    → REJECT (no account created)
  → first-time link:
      · account in provisioning_defaults status (e.g. provisioned)
      · first-login onboarding policy applies:
          - force password + MFA enrolment on first institutional login
          - set default academic year + role
      · emit identity.external_identity.linked (audited)
  → returning user:
      · already-linked external subject signs in directly; no re-onboarding
```

## Rules enforced

| Rule | Where enforced |
|---|---|
| Unknown Google subject → no account auto-created | `/oidc/callback` matching (verified only) |
| Unverified email never auto-links | `email_verified` claim gate |
| Conflict (one subject matched to two accounts) → flagged, not auto-resolved | link service returns `CONFLICT` 409 |
| First-login onboarding | provisioning defaults + session policy |

## Configuration fields

Set in the admin UI (**Identity → Onboarding** and **Identity → Authentication**):

- `accountMatching.strategy` — `verified_email_then_institutional_id`
- `accountMatching.autoLink` — **false** (required; the only safe value here)
- `registrationPolicy.selfServe` — false (college accounts are provisioned, not self-registered)
- `registrationPolicy.approvalRequired` — true

## Verification

1. Provision a test account (Step 8) with `email_verified` available.
2. Sign in with that Google account via the **Sign in with Google** button on `/login`.
3. Confirm: link appears under **Identity → Identity Links**, status `linked`; `identity.external_identity.linked` event in **Identity → Audit**.
4. Sign in with an *unmatched* Google account → expect rejection, **no** new account row.
