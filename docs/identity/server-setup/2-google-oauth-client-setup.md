# Google OAuth Client Setup

**Step 2 of 14** · Prerequisite: `1-google-cloud-project-setup.md` complete.

---

## Purpose

This document covers the specific Google OAuth Client configuration that Keycloak will use as its Google identity provider. The monitoring application does **not** hold the Google client credentials directly — Keycloak does.

## What you need from Step 1

- OAuth Client ID: `xxxx.apps.googleusercontent.com`
- OAuth Client Secret: (from the client secret generation)
- Authorised redirect URIs: (empty for now — filled in after Keycloak is deployed)

## Steps

### A. In Google Cloud Console

1. Navigate to **APIs & Services → OAuth Clients**.
2. Find your `JNTUH UCEJ Monitoring SSO` Web application client.
3. **Do NOT add any redirect URIs yet.** Keycloak will generate the correct broker callback URL, which you will add here after Step 4.

### B. Data Access configuration

1. Navigate to **APIs & Services → OAuth consent screen → Data Access**.
2. Confirm these scopes are marked:
   - `openid` — always granted by default
   - `email` — **required**
   - `profile` — **required**
3. All other scopes should be **optional** or unmarked.

### C. Branding

1. Navigate to **OAuth consent screen → Application information**.
2. Set:
   - **Application name**: `JNTUH UCEJ Campus Portal`
   - **Support email**: college admin email
   - **Privacy policy URL**: public college privacy policy URL
   - **App logo**: upload the college logo (128×128 minimum)

### D. Production publishing (when ready)

1. Navigate to **OAuth consent screen → Publishing status**.
2. Click **Publish app**.
3. Google will require:
   - A verified **authorised domain** matching the application name (if using a college domain).
   - The application to pass Google's [production readiness requirements](https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance).

## Values collected for the wizard

The admin wizard (Step 2: Google Cloud configuration) collects:

| Wizard field | Source |
|---|---|
| Google Project ID | Google Cloud Console → Project settings |
| Google OAuth Client ID | OAuth Clients → your client → Client ID |
| Google OAuth Client Secret | OAuth Clients → your client → Generate secret |
| Support email | OAuth consent screen → Support email |
| Authorised domain | OAuth consent screen → Authorised domains (if applicable) |
| Keycloak callback URI | Filled in after Step 4 (Keycloak realm) |

## Security note

The OAuth Client Secret is a **server-side secret**. It belongs in Keycloak's identity provider configuration, stored in Keycloak's database. It must never appear in:

- The monitoring application's `.env` or `next.config.mjs`
- Frontend JavaScript bundles
- Git repositories
- Log files
- The admin wizard's configuration export

The admin wizard's **Configuration export without secrets** feature (see `operations-and-security.md`) will redact this field.
