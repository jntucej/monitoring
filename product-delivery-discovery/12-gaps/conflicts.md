# Conflicts (sources disagree — recorded, not silently resolved)

1. **Postgres migration count.**
   - `README.md` / `PRODUCT.md`: 321 migrations.
   - `docs/PRODUCTION-STACK.md` (at commit cce27534, 2026-12-14): 409 SQL files.
   - `database/migrations/` current dir: 430 files.
   - resolution: all are point-in-time counts; the number grows. Do NOT pick one. CONFLICT.
   - source: `README.md`, `docs/PRODUCTION-STACK.md` §4, `ls database/migrations`.

2. **Worker job count.**
   - `PRODUCT.md`: "29 jobs".
   - `docs/PRODUCTION-STACK.md` §9: "35 interval jobs".
   - resolution: the 35 reflects later additions (incl. sentinel-sweep, autopilot-outbox-bridge). CONFLICT.
   - source: `PRODUCT.md` §Platform vs `docs/PRODUCTION-STACK.md` §9.

3. **`tenants` table shape.**
   - Spec migration `20270203000000_universityos_core.sql` declares `domain` + `settings` (multi-tenant).
   - Live install (per the same file's drift-guard comment) has the table created later by `20270204000061_persistence_gap_fill` in a **single-tenant shape WITHOUT** `domain`/`settings`.
   - resolution: the seed is a no-op on the live install; the multi-tenant shape is unapplied. CONFLICT.
   - source: `20270203000000` DO-block + comment.

4. **Deployed artifact.**
   - `release.yml` builds + signs `ghcr.io/<repo>/web:<sha>` (cosign + SBOM).
   - `deploy.yml` does NOT use it — it rebuilds locally on the production host; worker image is never rebuilt.
   - resolution: the signed image is unused; the live deploy is a local rebuild. CONFLICT (as-built vs as-intended).
   - source: `docs/PRODUCTION-STACK.md` §5-6/§13 items 1,8.

5. **Ollama reachability.**
   - `docs/PRODUCTION-STACK.md` §3: `llm-proxy :8080 → host LLM gateway` (Ollama `:11434`).
   - `docs/agents-models-workflows.md` §4 + `20_UNRESOLVED_QUESTIONS.md` §1: the model runtime CANNOT reach Ollama (stale bind alias; llm-proxy targets a removed port).
   - resolution: the AI path is BROKEN on the server. CONFLICT (design vs runtime).
   - source: both docs.

6. **Identity `verifyIdToken`.**
   - Callback route parses + decodes the Google ID token.
   - `keycloak-institutional-onboarding.md` A1: it does NOT verify signature/JWKS/issuer (hardening gap).
   - resolution: shape exists, verification missing. CONFLICT (implemented vs production-ready).
   - source: same doc.

7. **`WEBAUTHN_RP_ID` hostname mismatch.**
   - `.env.example` ships `WEBAUTHN_RP_ID=monitor.cej.in`.
   - Live hostname is `campus.ucej.in` (deploy.yml / PRODUCTION-STACK.md §1).
   - resolution: must be set to the real hostname in production or WebAuthn breaks. CONFLICT.
   - source: `docs/PRODUCTION-STACK.md` §7 warning.
