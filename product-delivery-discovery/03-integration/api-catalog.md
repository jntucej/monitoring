# API Catalog — endpoints and contracts (extracted, not a full OpenAPI dump)

**Note:** No OpenAPI/Swagger spec file was found in the repo. Contracts are defined by route code + Zod schemas + `withApiChain`. Count: ~798 API route handlers (self-reported, `docs/INDEX.md`, `docs/PRODUCTION-STACK.md`).

## Response envelope (uniform)
- `ok(...)` / `err(code, msg, status)` from `src/lib/api-response.ts`; identity API returns `{ success, data, meta:{ requestId } }`.
  - source: `identity-plan.md` §Verified stack; `src/lib/api-response.ts`; confidence HIGH.

## Integration-relevant API groups (paths)
- Identity (54 routes under `/api/v1/identity`):
  - auth: `auth/login/mock`, `auth/sso/google`, `auth/sso/keycloak`, `auth/oidc/callback`, `auth/session`, `auth/logout`, `auth/config`, `auth/providers`, `auth/identity/match`
  - management: `users`, `users/[id]/{activate,deactivate,suspend,roles,sessions,identities}`
  - `roles`, `roles/[id]/permissions`, `providers`, `providers/[id]/{enable,disable,validate,test-connection}`
  - `provisioning/imports/{validate,preview,commit}` + `[id]/{,errors}`, `provisioning/bulk-update/{preview,commit}`, `provisioning/sync/{preview,commit}`
  - `sessions/{,revoke-all}`, `audit/{events,events/[id],export}`, `dashboard/{activity,security,summary}`, `permissions`, `settings`, `scenarios`
  - source: `find src/app/api/v1/identity -name route.ts` (54 routes); confidence HIGH, VERIFIED.
- Sentinel (Stage-2 build): `/api/sysadmin/sentinel/{incidents,rules,sweep}`.
  - source: `src/app/api/sysadmin/sentinel/*/route.ts`; confidence HIGH.
- Ecosystem health: `/api/health/ecosystem` (probes postgres/redis/autopilot/ollama + outbox backlog).
  - source: `src/app/api/health/ecosystem/route.ts`; confidence HIGH.
- Services federation: `/api/sysadmin/services` (includes ecosystem view in-process).
  - source: `src/app/api/sysadmin/services/route.ts`; confidence HIGH.
- Webhooks (in): `/api/webhooks/{alertmanager,sms,sbicollect}`.
  - source: `ls src/app/api/webhooks`; confidence MEDIUM (some unreferenced per dead-route audit).
- Cron endpoints: `/api/cron/*` (host cron → Caddy, `x-cron-secret`).
  - source: `docs/PRODUCTION-STACK.md` §9; confidence HIGH.
- Metrics: `/api/metrics` (DB-backed) + `/metrics` (in-process), bearer-guarded (`METRICS_SCRAPE_TOKEN`).
  - source: `docs/PRODUCTION-STACK.md` §8; confidence HIGH.
- Status: `/status` (Caddy static, survives web-down) + `/status-last.json`.
  - source: `HANDOVER.md` §5, `docs/PRODUCTION-STACK.md` §2; confidence HIGH.
- Agent manifests: `/api/agent/manifests` (48 agents, JSONB).
  - source: `20271230000002_autopilot_agent_manifests.sql` + `docs/universityos-gap-report.md` B8; confidence HIGH.
- Student import: `/api/admin/imports/students/{validate,commit}`.
  - source: `docs/universityos-gap-report.md` (exists); confidence HIGH.

## Integration API contracts (external)
- HRMS: GET `{HRMS_API_ENDPOINT}` → `HREmployee[]` (array or `{data:[]}`), Bearer auth.
  - source: `src/lib/integrations/hr-sync.ts`; confidence HIGH.
- LLM: Ollama OpenAI-compatible `/v1` at `HOME_LLM_ENDPOINT`; RAG keys `RAG_LLM_*`, `RAG_EMBEDDING_*`.
  - source: `.env.example`, `docs/AI_ARCHITECTURE.md`; confidence MEDIUM (broken on server).
- Alertmanager webhook: Prometheus alerts → `/api/webhooks/alertmanager` → Telegram.
  - source: `docs/PRODUCTION-STACK.md` §8, `docs/agents-models-workflows.md` §2; confidence HIGH.

## Open question
- No machine-readable OpenAPI/GraphQL schema found → contract versions are not versioned in a published spec. UNKNOWN — searched: repo root, `docs/`, `packages/contracts` (external UniversityOS, not in this repo), `*.graphql`/`openapi*` → none in this repo.
