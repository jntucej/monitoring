# Context Summary — Identity SSO integration

College Monitoring = Next.js 16 + React 19 + Postgres (gate_monitor, ~400 tables,
public schema). Single authoritative account table `users` (1588 rows: 1532
student, 14 faculty, 10 worker, 5 sysadmin, 5 principal, others). Student
academic data in `student_details` (1526 rows, user_id FK). RBAC via
`users.role` + `user_roles` + `config_roles_registry` + `role_route_guard`
(enforced in authContext.ts). Authoritative email = `users.email` (UNIQUE,
1518 Gmail, 0 dups, 0 malformed); `student_details.email` is a drifted copy.

Done & verified (compiles, clean tsc, next build OK): 19 `/identity/*` admin
routes incl. 12-step Google SSO wizard + Keycloak/OIDC/redirects/lifecycle
pages; "Sign in with Google" login button; iam-policy maps 25 prefixes;
Phase-1 discovery + gap tracker; 14 server-setup docs.

Not started (Phase 3+): additive migrations `external_identities`,
`sso_providers`, `sso_nonce_store`; Postgres persistence of provider + link
records; OIDC callback link write; institutional matching service; 22-case test
suite. Blocked on admin-supplied Google credentials + Keycloak-or-direct
decision. Deploy held per "no redeploy unless needed".

Contracts: SSO = authorization-code + PKCE(S256). Google sub = permanent
external key. Email only for controlled initial match. One Google sub → one
`users` row (UNIQUE). Conflict → audit + admin resolution. No unverified
auto-link. No auto-account-creation for unknown Google users.
