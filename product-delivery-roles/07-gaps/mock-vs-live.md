# Mock vs Live — role & permission / SSO / provisioning / integrations

Labels + evidence. RECONCILED 2026-12-18 against live cejtest: SSO code is
hardened (JWKS + issuer verification) and Keycloak provider row is enabled;
the flow is still fail-closed at `AUTH_MODE=mock` pending the institutional
decision (DECISIONS-REQUIRED #1/#7).

## SSO / identity (per role)
| Area | Label | Evidence |
|---|---|---|
| Role resolution after auth | LIVE | app resolves roles from its own DB (`users.role` + `user_roles`), never from IdP claims — `docs/identity/keycloak-institutional-onboarding.md` A5 |
| Google OIDC initiate (authorize URL) | LIVE | `src/app/api/v1/identity/auth/sso/google` — real PKCE URL; callback verifies ID token against Google JWKS + issuer + audience + nonce (A1, hardened 2026-12-18) |
| Keycloak OIDC | **LIVE (code)** | `src/app/api/v1/identity/auth/sso/keycloak` + `src/lib/identity/keycloak-oidc.ts` (discovery, token exchange, JWKS + issuer + audience + nonce + email_verified verify). `sso_providers.keycloak` row `enabled=true`; `gate_keycloak` Up; realm discovery 200. |
| SSO provider rows | LIVE schema + seeded | `sso_providers` has `keycloak` + `google` rows (both enabled) on cejtest; `keycloak_user_index` = 0 rows (no institutional users linked yet) |
| `AUTH_MODE` | **MOCK (gate only)** | `AUTH_MODE=*** — the callback short-circuits to a mock descriptor (oidc/callback route.ts line 234-236). Code path complete; flipping to live = DECISIONS-REQUIRED #1 |
| **All role SSO identity** | **CODE LIVE / GATE MOCK** | hardened code + enabled provider row, but no live IdP round-trip until `AUTH_MODE=live` + institutional realm/group layout |

## RBAC / permission enforcement (live)
| Area | Label | Evidence |
|---|---|---|
| Role gate on API | LIVE | `withAuthorization(handler,{requiredRole})` + `/api/admin/*`,`/api/sysadmin/*` default role gate (`src/middleware/authorization.ts`) |
| RLS on all app tables | LIVE | `gate_app` NOBYPASSRLS + `src/lib/rls-posture-guard.ts` boot assertion |
| Capability arrays (19 roles w/ caps) | LIVE | `src/config/roles/*.ts` `capabilities[]` → `RBAC.md` matrix |
| API-boundary-only roles (exam desks, emo, chief_warden, dean) | LIVE (API) / no UI | `RBAC.md` "Roles without explicit capability arrays" — enforced via `withAuthorization`, not client caps |
| T0 committees | **REGISTERED, not wired** | `src/lib/roles.ts` comment "No API route lists them yet" |
| Two-person DEBARRED/SUSPENDED | LIVE | HOD write parks in `status_pending_approver` + DB backstop trigger (`docs/JNTUH_CEJ_ROLE_HIERARCHY.md` shipped table) |
| Hosted leave gate chain | LIVE | `leave_requests` state machine + `/api/parent/leave/acknowledge` + `/api/gate/verify-leave-chain` + `/api/cron/leave-chain` |
| Device binding (M4) | LIVE | JWT `dh` claim vs `device_id` cookie SHA-256; mismatch → revoke all sessions (`src/middleware/authorization.ts` step M4) |
| Step-up auth on destructive routes | LIVE | `requiresStepUp: true` (`muster/start`, `admin/actions`, …) (`docs/PRODUCTION-STACK.md` §10) |

## Provisioning (per role)
| Method | Label | Evidence |
|---|---|---|
| Seed users | LIVE (demo) | `database/seeds/seed-21-roles.sql` — 21 demo role users; login values REDACTED (secrets) |
| CSV import | LIVE (schema+routes) | `import_batches`/`import_batch_rows` + `/api/admin/imports/students/{validate,commit}` + `/api/v1/identity/provisioning/imports/*` |
| Admin-console user create | LIVE | lands in `provisioned` + pending-approval queue (`docs/identity/README.md`) |
| LDAP directory sync | **MOCK / no-op** | `LDAP_ENABLE_MOCK`; "honest mock no-op directory sync panel" |
| SSO directory sync | **MOCK** | no live IdP |
| First sysadmin | LIVE (script) | `scripts/create-first-sysadmin.sh` (`HANDOVER.md` §2) |

## Integrations affecting roles
| Integration | Label | Evidence |
|---|---|---|
| Ollama / model-runtime | **BROKEN on server** | stale bind alias; llm-proxy → removed port (`integrated-university-platform/20_UNRESOLVED_QUESTIONS.md` §1) — affects any LLM-assisted role flow |
| Sentinel security-intel | LIVE in-repo, unverified until deploy | `20271231000003_sentinel_incidents.sql`, `/api/sysadmin/sentinel/*`, `worker/jobs/sentinel_sweep.js` |
| SMS / Email / Telegram alerts | LIVE channels | alert chain → Telegram (`docs/PRODUCTION-STACK.md` §8) |
| HRMS sync | LIVE client | `src/lib/integrations/hr-sync.ts` (endpoint/key driven) |

## Bottom line
- Role *authorization data model* + *enforcement* = **VERIFIED live** (DB + middleware + RLS + capability arrays).
- Role *identity (SSO)* = **MOCK / PROTOTYPE — NOT PRODUCTION READY** for every role.
- T0 committees + API-boundary exam desks = **PARTIAL** (registered/enforced but no console/UI or not yet wired to act on data).
- LLM-assisted role flows = **BLOCKED** (Ollama broken on server).
