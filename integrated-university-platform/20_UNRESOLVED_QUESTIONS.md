# 20 — Unresolved Questions / Decision Requests

Open items that block Stage 1 sign-off. Ranked by impact.

## 1. Ollama rebind authorization (BLOCKER for LLM/document intelligence)
Broken bind (stale LAN alias; llm-proxy → removed port). Options (a) `0.0.0.0:11434` under UFW
source restriction, or (b) rebind to Tailscale IP. Needs explicit authorization; out of Stage 0.

## 2. Shared-host capacity confirmation
~4.9 GiB headroom vs ~1.3–1.5 GiB recommended UniversityOS footprint (+existing Ollama ~2G). Tight
but plausible. **Must be confirmed with live `docker stats` / `free -h` / `pg_settings`** before
committing to shared-host + shared-Postgres. Server currently unreachable → re-measure when up.

## 3. Gate Monitor local-vs-server drift
Workstation `/Users/akarsh/monitoring` HEAD `3a6be22a` vs server `17d532cc2`. Confirm which schema
is live before any connector work; do not assume the workstation tree is production.

## 4. Keycloak federation scope
Only Gate Monitor is wired to Keycloak today. Confirm client creation approach + realm layout for
UniversityOS/AUTOPILOT service clients (audience mapping).

## 5. Event bus mechanism confirmation
Reuse existing outbox (`domain_outbox`, `event_outbox`) + DLQ, no new broker. Confirm DLQ storage
location + replay ownership.

## 6. UniversityOS test truth
Self-reported 130/130 Python + 10/10 Rust not re-run. Re-run in Stage 7 as the reliability floor.

## 7. Postgres connection budget
Shared instance already runs Gate + AUTOPILOT + Keycloak (separate instance). Confirm
`max_connections` headroom for a new `universityos` role (≤ 50 planned) without starving Gate.

## RESOLVED BY STAGE 2 (in-repo, 2026-12-17)

The following "MISSING / PROPOSED" items from Stage 0 were **built directly in this repo** and no
longer depend on the external `/root/universityos` or `/root/sentinella` code:

- ~~Sentinel security-intel service — MISSING~~ → **built**: `security_incidents` + `sentinel_rules`
  tables, `/api/sysadmin/sentinel/*` routes, `worker/jobs/sentinel_sweep.js` (5m cadence).
- ~~Unified service registry / health — MISSING~~ → **built**: `/api/health/ecosystem` (probes
  postgres/redis/autopilot/ollama + outbox backlog), wired into `/api/sysadmin/services`.
- ~~CEJ OS live status — mock data~~ → **wired**: `SentinelSysAdminDashboard` is now live;
  `EcosystemHealthCard` added to `/sysadmin`; CEJ OS `live-adapter.getUniverse()` now derives from
  real endpoints instead of throwing `CapabilityUnavailableError("universe")`.

**Net effect:** the external UniversityOS codebase is now only needed for (a) the LLM/model-gateway
feature (blocked on Ollama rebind, question 1), and (b) the Rust policy/memory engines, which are
**not yet re-implemented in-repo** — the current integration uses the Postgres-backed
`agent_manifests` + two-person approvals already present in this repo, so the AUTOPILOT loop is
still wired end-to-end without the external service.

The external repos can be deleted **after** the LLM path is decided (question 1) and a live
deployment of this repo confirms the integrated surfaces render correctly. No deletion has been
performed yet.
