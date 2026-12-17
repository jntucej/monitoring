# Integration Architecture — how Gate Monitor connects to external systems

**Status:** VERIFIED for the architecture; individual integrations have mixed live/mock status.

## Integration surface (repo-local)
- Shared integration library: `src/lib/integrations/` — `hr-sync.ts`, `sms.ts`, `sms-provider.ts`, `email.ts`, `lms.ts`, `lms-provider.ts`, `attendance.ts`, `visitor-registration.ts`.
  - source: `ls src/lib/integrations`; confidence HIGH.
- Webhook receivers: `src/app/api/webhooks/{alertmanager,sms,sbicollect}/route.ts`.
  - source: `ls src/app/api/webhooks`; confidence HIGH. Note `check-dead-routes.sh` lists several unreferenced webhook candidates (sbicollect, sms) — audit candidates, not confirmed live consumers.
- LLM/model gateway: `model-runtime/` (M1 OCR, M2 doc-intel, M3 extraction) via `gate_llm_proxy` → host Ollama `:11434` (OpenAI-compatible `/v1`).
  - source: `docs/PRODUCTION-STACK.md` §3 llm-proxy row; `docs/AI_ARCHITECTURE.md`; confidence HIGH.
  - **Broken on server** (runtime cannot reach Ollama — stale bind alias; llm-proxy targets a removed port).
    - source: `integrated-university-platform/20_UNRESOLVED_QUESTIONS.md` §1; confidence HIGH. Status BROKEN.

## Protocol + auth per integration
| Integration | Protocol | Auth | Data exchanged | Env keys (.env.example) |
|---|---|---|---|---|
| HRMS | HTTP REST (Bearer) | `HRMS_API_KEY` | employee records (`HREmployee[]`) | HRMS_API_ENDPOINT, HRMS_API_KEY |
| SMS | provider SDK/HTTP (Twilio, MSG91, Brevo) | `SMS_PROVIDER` + provider key | outbox messages | SMS_PROVIDER, TWILIO_*, MSG91_*, BREVO_SMTP_* |
| Email | SMTP/API (Brevo) | `EMAIL_PROVIDER` + key | notifications | EMAIL_PROVIDER, BREVO_SMTP_* |
| Telegram | Bot API webhook | `TELEGRAM_BOT_TOKEN` | alerts (critical → `TELEGRAM_CRITICAL_CHAT_ID`) | TELEGRAM_* |
| LMS | provider HTTP | unknown (no LMS key in .env.example) | courses/attendance | (none found) |
| Keycloak (SSO) | OIDC (PKCE S256) | `KEYCLOAK_CLIENT_SECRET` | identities, roles | KEYCLOAK_ISSUER/CLIENT_ID/CLIENT_SECRET/REALM |
| Google (upstream IdP) | OIDC | `GOOGLE_CLIENT_ID/SECRET` | OAuth sub + email | GOOGLE_* |
| LDAP | LDAP bind | `LDAP_BIND_DN` (mock by default) | directory | LDAP_* |
| Ollama | OpenAI-compat HTTP | none (local) | M1/M2/M3 model calls | HOME_LLM_ENDPOINT, RAG_* |
| RAG embeddings | HTTP | `RAG_EMBEDDING_API_KEY` | vectors | RAG_* |
| Alertmanager | webhook | `ALERTMANAGER_WEBHOOK_TOKEN` | Prometheus alerts | ALERTMANAGER_WEBHOOK_TOKEN |
| S3 offsite backup | AWS S3 | `AWS_ACCESS_KEY_ID/SECRET` | backup dumps (disabled by default) | AWS_*, OFFSITE_S3_ENABLED |
| Monitoring (Grafana/Loki/Prom) | HTTP embed | `MONITORING_*` tokens | dashboards/scrape | MONITORING_GRAFANA_URL, MONITORING_LOKI_URL, MONITORING_PROM_URL |

- source: `.env.example` key listing (121 vars, names only — values redacted), `src/lib/integrations/*`, `docs/PRODUCTION-STACK.md`; confidence HIGH for key existence, MEDIUM for live wiring (several have no consumer found).

## Identity architecture (preserve — do not contradict)
- Keycloak = planned central SSO broker; Google OIDC = planned upstream IdP; institutional Postgres = master user directory + authorization authority.
  - source: `docs/identity/keycloak-institutional-onboarding.md` (header + A3/A4/A5); confidence HIGH.
- Stable institutional key = `users.unique_id` → Keycloak `username`; `users.email` → Keycloak email; 1:1 `users.id ↔ keycloak_user_id` stored server-side.
  - source: same doc A4; confidence HIGH.
- Roles come from the app's own DB after auth (`users.role` + `user_roles`), never from IdP claims.
  - source: same doc A5; confidence HIGH.
- **All of this is MOCK/PROTOTYPE — NOT PRODUCTION READY** until live IdP + activation (Decision B "awaiting credentials + Keycloak deployment").
  - source: `docs/identity/keycloak-institutional-onboarding.md` status line; confidence HIGH.

## Failure policy
- Rate limiting is fail-closed (credential endpoints deny if the shared store is unreachable).
  - source: `docs/PRODUCTION-STACK.md` §4 Redis; confidence HIGH.
- Alert delivery fallback chain: Telegram → email → SMS → `alerts` table + `/status` banner.
  - source: `RUNBOOK-DR.md` failure-modes table; confidence HIGH.
- LLM circuit breaker `llm_circuit_open` fallback.
  - source: `src/lib/kernel/llm-circuit-breaker.ts` (docs/universityos-gap-report.md "already exists"); confidence HIGH.
- Redis down → login 503 by design (fail-closed).
  - source: `docs/PRODUCTION-STACK.md` §14; confidence HIGH.
