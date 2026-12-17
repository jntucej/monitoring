# Known Limitations of Gate Monitor (from repo evidence only)

## Production-grade gaps (explicit in docs)
`docs/PRODUCTION-STACK.md` §13 "Known gaps to production-grade" (10 items):
1. Worker image never rebuilt on deploy (deploy.yml builds `web` only).
2. Deploy cannot fail (health poll never `exit 1`).
3. No automated rollback (no previous-image tag in workflow).
4. `next build` first runs in production (CI has no build job).
5. No staging environment.
6. DB/Redis published on `0.0.0.0` (pending hardening to `127.0.0.1`).
7. Falco image is `aarch64`-only.
8. Signed GHCR image is unused (deploy rebuilds locally).
9. 6 UniversityOS migrations pending, no backup gate in deploy.
10. `test:ci` red (check-role-scoping.sh, check-security.sh failing).
   - confidence HIGH, VERIFIED (quoted verbatim from the doc).

## Identity / SSO
- Identity module is mock-first: `AUTH_MODE=mock`, in-memory repos, "No Google, Keycloak, or OIDC tenant is contacted, no client secret is stored."
  - source: `docs/identity/README.md` §header; confidence HIGH, VERIFIED. Status: **MOCK / PROTOTYPE — NOT PRODUCTION READY**.
- Google OIDC shape exists but is not hardened (JWKS/issuer pinning missing; `verifyIdToken()` decodes without verifying signature).
  - source: `docs/identity/keycloak-institutional-onboarding.md` A1; confidence HIGH.
- Keycloak is "a provider kind in the data model only" — app-level flow not implemented.
  - source: same doc, A2; confidence HIGH.

## AI / model path
- Ollama installed + running on server, but model runtime cannot reach it (stale bind alias; llm-proxy → removed port). RAG/M1–M3 blocked.
  - source: `integrated-university-platform/20_UNRESOLVED_QUESTIONS.md` §1, `docs/agents-models-workflows.md` §4; confidence HIGH. Status: **BROKEN**.
- Ops-agent `restart_container` / `get_container_logs` deliberately return `OPERATION_UNAVAILABLE` (no docker CLI in worker image; nextjs user can't read docker.sock). Intended fix = restricted docker broker (`docs/future-docker-broker.md`).
  - source: `docs/agents-models-workflows.md` §2; confidence HIGH.

## Single-tenancy
- One institution (JNTUH CEJ). `tenants` table has a multi-tenant shape (`code/name/domain/settings`) but only a single seeded row `jntuhcej`; no onboarding/registration flow for additional institutions found.
  - source: `database/migrations/20270203000000_universityos_core.sql` (seed block + drift-guard comment); confidence MEDIUM.

## Data / infra
- No hot standby; DR = restore dump into fresh `pgdata`. Single host, single Postgres.
  - source: `docs/PRODUCTION-STACK.md` §11 "DR posture"; confidence HIGH.
- Offsite S3 backup disabled by default (`OFFSITE_S3_ENABLED`), `docs/u10-s3-offsite-setup.md`.
  - confidence HIGH.
- `WEBAUTHN_RP_ID=monitor.cej.in` in `.env.example` mismatches live hostname `campus.ucej.in` — would break WebAuthn enrollment if unset.
  - source: `docs/PRODUCTION-STACK.md` §7 warning; confidence HIGH.

## Test gates
- `test:ci` is red (role-scoping + security checks failing) — documented as a known gap, not fixed.
  - source: `docs/PRODUCTION-STACK.md` §13 item 10; confidence HIGH.

## Counts that disagree (CONFLICT, unresolved)
- Postgres migration count: 321 (README/PRODUCT.md) vs 409 (PRODUCTION-STACK.md at cce27534) vs 430 (current dir).
  - confidence HIGH that these are point-in-time counts; mark CONFLICT, do not pick.
