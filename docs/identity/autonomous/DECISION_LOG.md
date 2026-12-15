# Decision Log — Identity SSO integration

| # | Decision | Reason | Alternatives | Consequence | Approval needed? |
|---|---|---|---|---|---|
| D1 | Authoritative account = `users`, no new user table | Single source of truth; 1,588 rows already hold every role | Duplicate a second user DB (forbidden by brief) | SSO links map to `users.id` | No |
| D2 | Matching key = `lower(users.email)` | UNIQUE-enforced, 1,588/1,588 populated, 0 dup | `student_details.email` (3-row drift) | Deterministic match; never use academic email copy | No |
| D3 | Permanent external key = Google `sub` | Stable upstream identifier; email only for initial match | Use email as permanent key (unsafe, unverified) | `external_identities.provider_subject` | No |
| D4 | Additive-only schema (3 new tables) | Reversible, no data rewrite | ALTER `users` (risky, mutates authoritative table) | Rollback = DROP TABLE | No |
| D5 | Keep Keycloak broker out of scope on this host | Not deployed; live path is app OIDC callback | Deploy Keycloak (separate DB, RAM cost) | `sso_providers` works for both Google-direct and Keycloak | **YES — admin decision (direct OIDC vs deploy Keycloak)** |
| D6 | First-link = admin-approved default | College context; no unverified auto-link | Auto-link on verified email | Conflict/audit trail required | **YES — admin policy choice** |
| D7 | Never let Google overwrite institutional fields | Academic data authoritative | Trust Google profile | Only `auth_provider` + link row touched | No |
| D8 | RBAC reused, not rebuilt | Brief forbids second role system | New grant tables | SSO login loads existing `users.role`/`user_roles` | No |
| D9 | Deploy held | "No redeploy unless needed to test" | Build + `up -d web` | UI is repo-only until go | **YES — deploy go** |
