# Gate Monitor — Dependencies

## Rust (target, greenfield) — to add in U0
- axum, tokio, tower, serde, serde_json
- sqlx (postgres, runtime-tokio-rustls or native-tls)
- tracing + tracing-subscriber
- thiserror / anyhow for structured errors
- redis (for rate-limit / session cache mirror)
- jsonwebtoken (JWT verify), hmac/sha2 (trusted-header signature)
- (later) futures, http, tower-http (cors, trace, limit)

## Existing frontend (KEEP)
- Next.js 16, React, TypeScript, zod, pg, redis

## Infra (KEEP — do not break)
- Postgres 17 (RLS, gate_app role), Redis 7, Caddy 2, worker (node),
  OmniRoute LLM proxy, Prometheus/Alertmanager/cAdvisor/Grana+Loki+Alloy

## Version pinning
- Toolchain on host: cargo/rustc 1.99.1, node 24.15.0, tsc 5.9.3.
- Pin MSRV in `rust/Cargo.toml` to current stable to avoid drift.
