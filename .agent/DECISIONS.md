# Gate Monitor — Decisions

| # | DECISION | RATIONALE | REVERSIBLE? |
|---|----------|-----------|-------------|
| 1 | One modular Rust crate-app first (domain/application/infrastructure/interfaces/rbac), NOT microservices | rule 13/24: prefer simple; extract services only on measurable operational reason | yes |
| 2 | Rust core coexists with Next.js behind Caddy; React keeps the same /api/* contract | rule 19 compatibility; no forced frontend rewrite | yes |
| 3 | RBAC is server-authoritative in Rust; frontend RBAC is advisory only | rule 12: never trust frontend | no (security invariant) |
| 4 | Model output is untrusted; Rust validates+authorizes+audits before execution | rule 15: AI agent architecture | no |
| 5 | Mojo/MAX deferred until Rust AI gateway is benchmark-justified; keep llama.cpp/MLX/OmniRoute fallback | rule 14/20: benchmark first, keep fallback | yes |
| 6 | Production Postgres/Redis/Caddy NOT modified without explicit approval | rule 9/10: production safety + isolation | yes |
| 7 | `.agent/` state files are the recovery point; committed, kept concise | instruction: persistent memory mandatory | yes |
| 8 | Keep `worker/index.mjs` SRE loop until measurable reason to rewrite | rule 13: don't rewrite what works | yes |

| 9 | Domain ids are u128 (full UUID fidelity) but HTTP Query/JSON extractors cap at u64 (axum serde_urlencoded limit). Use u64 at the HTTP boundary, cast to u128 inside. | axum 0.8 query extractor cannot deserialize u128; keeps UUID precision where it matters | yes |
