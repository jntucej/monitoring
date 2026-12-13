# Identity & Access (College IAM) Module Evidence

All screenshots captured 2026-12-13 against a local dev server, logged in as
`admin@jntucej.ac.in` through the real `/login` form. Every screen below is an
authenticated application page rendering data from the mock identity API — none
are empty shells or login screens.

## Screenshots

| ID | Route | Role | Status | File | Size |
|----|-------|------|--------|------|------|
| SCR-IAM-01 | /identity | admin | CAPTURED | SCR-IAM-01.png | 180K |
| SCR-IAM-02 | /identity/users | admin | CAPTURED | SCR-IAM-02.png | 265K |
| SCR-IAM-03 | /identity/users/usr-stu-001 | admin | CAPTURED | SCR-IAM-03.png | 136K |
| SCR-IAM-04 | /identity/provisioning | admin | CAPTURED | SCR-IAM-04.png | 148K |
| SCR-IAM-05 | /identity/imports | admin | CAPTURED | SCR-IAM-05.png | 148K |
| SCR-IAM-06 | /identity/roles | admin | CAPTURED | SCR-IAM-06.png | 110K |
| SCR-IAM-07 | /identity/roles/role-faculty | admin | CAPTURED | SCR-IAM-07.png | 129K |
| SCR-IAM-08 | /identity/providers | admin | CAPTURED | SCR-IAM-08.png | 152K |
| SCR-IAM-09 | /identity/sso | admin | CAPTURED | SCR-IAM-09.png | 172K |
| SCR-IAM-10 | /identity/sessions | admin | CAPTURED | SCR-IAM-10.png | 176K |
| SCR-IAM-11 | /identity/audit | admin | CAPTURED | SCR-IAM-11.png | 146K |
| SCR-IAM-12 | /identity/settings | admin | CAPTURED | SCR-IAM-12.png | 155K |

Reproduce with:

```bash
CHROMIUM_PATH="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell" \
  node scripts/capture-identity-shots.mjs
```

The script logs in through `/login`, asserts an expected string on each page,
and fails the run if any page does not render that content.

## Features verified from the captures

- [x] Overview counts are derived from the API (30 accounts, 22 active, 4
      pending, 12 linked, 1 unlinked, 1 failed auth event) and each status card
      deep-links into a filtered directory view.
- [x] Module nav grid reaches all ten IAM destinations from the landing page.
- [x] Directory renders 30 seeded users across five roles and five statuses,
      with search, status filter, role filter, selection and bulk lifecycle
      actions.
- [x] User detail shows role reassignment, a linked Google identity, masked
      session id, revoke-all and that user's audit entries.
- [x] Provisioning shows lifecycle counters (30 / 22 / 2 / 2), the create form,
      the pending-approval queue and the documented account lifecycle.
- [x] Import wizard holds a real four-step CSV flow and an import history with
      created/rejected counts per batch.
- [x] Role catalogue reports 5 roles, 21 permission grants, 30 assignments and
      1 role with no members.
- [x] Role detail saves a permission matrix and lists the members holding the
      role.
- [x] Providers show Google (simulated) and Keycloak (unavailable) with PKCE
      S256, plus an explicit statement that no client secret is displayed.
- [x] SSO performs a live dry-run identity match: `stu.001@jntucej.ac.in` +
      `google-sub-stu-2024-0001` resolves to `usr-stu-001`, already linked,
      without creating a link.
- [x] Sessions list masks identifiers (`••••0008`) and exposes a working revoke
      action for active sessions only.
- [x] Audit summarises 6 events as 1 auth failure, 1 identity link and 2 admin
      changes, and filters by type.
- [x] Settings discloses the runtime honestly: mock auth mode, in-memory store,
      in-process event transport, fixed calling identity.

## What these screenshots do not prove

- No real authentication or authorization. Every identity API route is open;
  see `docs/identity/security.md`.
- No persistence. State is in process memory and resets on restart.
- No live cross-browser synchronisation. Mutations refetch on the acting
  browser only.
