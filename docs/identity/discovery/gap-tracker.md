# Implementation Gap Tracker

Status legend: **Open** · **In-Progress** · **Done** · **Blocked (decision needed)**.

## Gaps

| ID | Gap | Severity | Affected table/service | Root cause | Proposed fix | Status | Test evidence |
|---|---|---|---|---|---|---|---|
| G1 | No persisted external-identity link | High | (new) `external_identities` | Identity layer is in-memory; Google subject not stored in DB | Additive `external_identities` table + service (§I) | Open | — |
| G2 | No SSO provider config table | High | (new) `sso_providers` | Provider records mock-seeded, lost on restart | Additive `sso_providers` table; secrets jsonb, server-side only | Open | — |
| G3 | OIDC callback returns 503 "not configured" | High | `auth/sso/google`, `auth/oidc/callback` | No enabled provider record | Populate + enable via wizard; endpoint reads `sso_providers` | Blocked (decision) | — |
| G4 | No durable `state`/`nonce` store | High | (new) `sso_nonce_store` | PKCE state kept in-memory in UI | Short-TTL table for cross-origin exchange | Open | — |
| G5 | `users.auth_provider` uniform `'email'` | Med | `users` | SSO not wired | On SSO sign-in set `auth_provider` + record link; never overwrite academic fields | Open | — |
| G6 | Matching key ambiguity | Med | `users.email` vs `student_details.email` (3-row drift) | Two email columns | Match on `lower(users.email)` only; flag 3 orphans | Open | — |
| G7 | 12 DISABLED users would be ineligible | Med | `users.status` | No eligibility gate on SSO path | Reject non-ACTIVE on sign-in; record decision | Open | — |
| G8 | RBAC role source unclear | Med | `rbac_roles`/`rbac_capabilities` (empty) vs `config_roles_registry`+`role_route_guard` | Two parallel RBAC concepts | **Resolved:** live source = `authContext.ts` → `users.role` + `user_roles` + `config_roles_registry` + `role_route_guard`. `rbac_*` are unused empty tables. | Done | `authContext.ts:219` |
| G9 | Google login could be mistaken for admin | High | `role_route_guard`, `user_roles` | No guardrail yet | SSO login loads existing `users.role`/`user_roles`; never auto-grant; audited | Open | — |
| G10 | Onboarding not persisted for SSO first-login | Med | `onboarding_progress` | No SSO onboarding completion | Persist onboarding step completion on first verified login | Open | — |
| G11 | Unknown Google account must not create an account | High | matching service | No deny path | No verified match → deny + optional `access_requests` (separate) | Open | — |
| G12 | Identity conflict not auditable | High | `external_identities`, `audit_logs` | No conflict record | `status='conflict'` + `audit_logs` entry + admin resolution UI | Open | — |
| G13 | Keycloak broker absent on host | High | (infra) | Not deployed | Decide: deploy Keycloak vs direct app OIDC | Blocked (decision) | — |
| G14 | Session revocation for SSO sessions | Med | `sessions` | No SSO-specific revoke | Reuse `sessions.revoked_at` + `revoke-all` endpoint | Open | — |
| G15 | Auth audit events for SSO | Med | `audit_logs` | No SSO event type | Emit `sso_link`, `sso_conflict`, `sso_login_success/fail` events | Open | — |

## Data-quality findings (Phase 2, masked)

| Finding | Count | Disposition |
|---|---|---|
| `users` with valid email | 1,588 / 1,588 | OK |
| Missing `users.email` | 0 | — |
| `student_details.email` missing | 3 | Flag, reconcile (do not auto-merge) |
| `student_details.email` ≠ `users.email` (orphan) | 3 | Flag |
| Duplicate emails (`users`) | 0 | Enforced UNIQUE |
| Malformed emails | 0 | — |
| Gmail addresses | 1,518 | Primary match pool |
| `users.status = DISABLED` | 12 | Ineligible on SSO |

No PII (names/emails) is printed in this report; counts are aggregates and the
3 drifted rows are referenced by count only.
