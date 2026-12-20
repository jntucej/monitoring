# 19 — Deployment Plan (PROPOSED — requires explicit production authorization)

Nothing here is executed in Stage 0. This is the sequencing to present for approval in Stage 1.

## Isolation rules (apply to every step)
- Work in an **isolated development environment** first (Deployment Profile A: dedicated Compose +
  isolated Postgres/Redis + Ollama, no Gate data connection).
- Gate Monitor: **no** restart, migration, rebuild, resource, or config change. RO connector only.
- No public ports; no inbound opens; outbound-initiated encrypted edge (Tailscale/private tunnel).
- Production changes only after explicit authorization, with rollback documented + tested.

## Sequencing (map to Stages 2–8)
1. **Stage 2 — Foundation:** deploy UniversityOS Compose project + `universityos` DB + scoped role on
   the shared instance; service registry; read-only health poller (`/api/v1/ecosystem/health`);
   outbox + DLQ; wire Keycloak service clients. No Gate writes.
2. **Stage 3 — Campus OS:** connect one read-only workflow (student/academic status) via the RO
   connector; verify resource delta vs 06.
3. **Stage 4 — Sentinel:** build/source the security-intel service (decision needed, see 20);
   wire `security.*` events + authz.
4. **Stage 5 — Gate Monitor:** verify the **existing** RO connector end-to-end; confirm zero writes /
   zero restarts / zero resource change to Gate.
5. **Stage 6 — AUTOPILOT + CEJ OS:** governed task execution, approval, status, audit; replace CEJ
   mock panels with live bindings.
6. **Stage 7 — Reliability:** run integration/security/failure/resource/scenario tests + chaos;
   re-run Python/Rust suites; capture benchmarks (17).
7. **Stage 8 — Production readiness report** + request explicit production authorization.

## Ollama rebind (separate authorization item)
The broken LLM path (baseline §5) needs either (a) rebind Ollama to `0.0.0.0:11434` (UFW still
restricts source to 172.16/12 + tailnet) or (b) rebind to the Tailscale IP and point proxies there.
Both are running-infrastructure changes → **requires explicit authorization**, tracked as a blocker,
not done in Stage 0.

## Rollback
Each stage: non-destructive migrations, reversible Compose changes, documented rollback command.
Gate Monitor is never a rollback target — it is never modified.
