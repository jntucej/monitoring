# Mock vs Live — SSO, integrations, backups, security

Label each load-bearing capability as MOCK / STUB / LIVE / BROKEN with evidence. The
identity task requires the SSO area be labeled "MOCK / PROTOTYPE — NOT PRODUCTION READY".

## Identity / SSO
| Capability | Label | Evidence |
|---|---|---|
| Identity module (users/roles/providers/sessions/audit) | **LIVE in code, MOCK data** | `docs/identity/README.md` — "runs entirely against deterministic in-memory repos (AUTH_MODE=mock)" |
| Google OIDC initiate (authorize URL) | LIVE (partially hardened) | `docs/identity/keycloak-institutional-onboarding.md` A1 |
| Google OIDC callback + `verifyIdToken` | **MOCK / PROTOTYPE — NOT PRODUCTION READY** | same doc A1: "decodes the payload without verifying the signature/JWKS/issuer" |
| Keycloak OIDC | **MOCK / STUB** | same doc A2: "a provider kind in the data model only … not implemented" |
| SSO tables (external_identities / sso_providers / sso_nonce_store) | LIVE schema | `20271230000007_identity_sso_external_tables.sql` |
| LDAP directory | **MOCK** | `.env.example` `LDAP_ENABLE_MOCK`; "honest mock no-op directory sync panel" (`docs/identity/README.md` §1) |
| **Overall SSO** | **MOCK / PROTOTYPE — NOT PRODUCTION READY** | `AUTH_MODE=mock`; owner must set `live` last (`keycloak-config-sheet-owner.md` §B) |

## Integrations
| Capability | Label | Evidence |
|---|---|---|
| HRMS sync | LIVE client | `src/lib/integrations/hr-sync.ts` (endpoint/key driven) |
| SMS / Email / Telegram | LIVE channels | `.env.example` provider keys; `docs/PRODUCTION-STACK.md` §8 alert chain |
| LMS | UNKNOWN provider | `src/lib/integrations/lms.ts` (no LMS key in `.env.example`) |
| Ollama / model-runtime (M1/M2/M3) | **BROKEN on server** | `integrated-university-platform/20_UNRESOLVED_QUESTIONS.md` §1 |
| S3 offsite backup | LIVE code, **DISABLED by default** | `worker/lib/s3-offsite.js`; `OFFSITE_S3_ENABLED` default off (`docs/u10-s3-offsite-setup.md`) |
| Alertmanager webhook | LIVE | `docs/PRODUCTION-STACK.md` §8 |

## Backups
| Capability | Label | Evidence |
|---|---|---|
| Daily logical backup (pg_dump -Fc) | LIVE | `scripts/backup-runner.mjs`; `docs/PRODUCTION-STACK.md` §11 |
| Nightly verify + quarterly drill + monthly chaos | LIVE (scheduled) | `HANDOVER.md` §3, `RUNBOOK-DR.md` |
| Offsite S3 copy | **DISABLED by default** | `docs/PRODUCTION-STACK.md` §11 |
| Automated rollback / backup gate in deploy | **MISSING** | `docs/PRODUCTION-STACK.md` §13 items 3, 9 |

## Security
| Capability | Label | Evidence |
|---|---|---|
| RLS + gate_app NOBYPASSRLS + boot posture guard | LIVE | `docs/PRODUCTION-STACK.md` §2/§10; `src/lib/rls-posture-guard.ts` |
| Fail-closed rate limiting (Redis Lua) | LIVE | `docs/SECURITY.md` §3; `docs/PRODUCTION-STACK.md` §4 |
| Per-request CSP nonce + CSRF per-verb gate | LIVE | `src/middleware.ts`; `scripts/check-csrf-coverage.mjs` (651 routes / 717 verbs) |
| Hash-chained immutable audit trail | LIVE | `docs/PRODUCTION-STACK.md` §10 |
| Secret scanning + dependency scanning (gitleaks + trivy) | LIVE (blocking) | `.github/workflows/security.yml` |
| DB/Redis published on 0.0.0.0 | **PENDING hardening** | `docs/PRODUCTION-STACK.md` §13 item 6 |
| `test:ci` red (role-scoping + security checks) | **KNOWN RED** | `docs/PRODUCTION-STACK.md` §13 item 10 |
| WebAuthn RP_ID hostname mismatch | **MUST FIX in prod** | `docs/PRODUCTION-STACK.md` §7 |

## Sentinel + Ecosystem health (Stage-2 in-repo build)
| Capability | Label | Evidence |
|---|---|---|
| Sentinel incidents/rules/sweep + worker | LIVE in-repo, **UNVERIFIED until deploy** | `20271231000003_sentinel_incidents.sql`; `worker/jobs/sentinel_sweep.js`; `integrated-university-platform/18_IMPLEMENTATION_STATUS.md` |
| Ecosystem health probes | LIVE in-repo, **UNVERIFIED until deploy** | `src/app/api/health/ecosystem/route.ts`; `EcosystemHealthCard.tsx` |
| CEJ OS live-adapter `getUniverse` | LIVE in-repo (mock removed), **UNVERIFIED until deploy** | `src/lib/cejos/api/live-adapter.ts` |
