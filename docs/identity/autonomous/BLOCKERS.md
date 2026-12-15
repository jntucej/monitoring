# Blockers — Identity SSO integration

| ID | Blocker | Impact | Mitigation / status |
|---|---|---|---|
| B1 | No Google client id/secret configured | SSO endpoint returns 503 (correct, honest) | Wizard + `sso_providers` ready; admin supplies values. ID-15 blocked. |
| B2 | Keycloak not deployed on host | "Google→Keycloak→backend" path incomplete | App's own OIDC callback is the live path. Admin decision D5. |
| B3 | `campus.ucej.in` public edge 404 | Public URL shows blank | Cloudflare dashboard: wire tunnel ingress → `http://localhost:80` + Always Use HTTPS. Not a code change. |
| B4 | 4 drifted demo credentials (OPERATOR/WORKER/VISITOR/SYSADMIN) | Documented passwords 401 | Left to owner per instruction; bcrypt hashes ready. |
| B5 | Deploy held (D9) | New UI not on live host yet | Local commits only; pending deploy go. |
