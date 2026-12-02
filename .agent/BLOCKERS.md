# Gate Monitor — Blockers

| # | BLOCKER | SEVERITY | STATUS | ACTION |
|---|---------|----------|--------|--------|
| - | none | - | - | - |

## Watch-list (do not treat as blockers without evidence)
- Rust core has no access to prod Postgres/Redis credentials yet. When wiring
  SQLx/Redis in U4/U2, source creds from the same `.env` Caddy/compose use,
  but NEVER exfiltrate or commit secrets (isolation rule 10). Approval-gated.
- Caddy routing change (U9) touches production infra → requires explicit approval (rule 9).
- Mojo benchmark harness (U12) needs a baseline runtime decision first (rule 14).
