# Gate Monitor — Rust core (`gate-core`)

The Rust workspace is the future authoritative control plane. It runs alongside
the Next.js BFF; the two are connected through the frontend's three-target mode
switch (`mock` / `integration` / `production`), never by replacing production.

## Crates

| crate | role |
| --- | --- |
| `gate-domain` | pure business rules, KPI math, typed ids (no I/O) |
| `gate-rbac` | role registry + policy engine (`policy::decide`) |
| `gate-application` | use-cases (authorize → execute), framework-free |
| `gate-infrastructure` | SQLx Postgres sources, JWT verification, config |
| `gate-events` | SSE ring buffer + broadcast bus (replay on reconnect) |
| `gate-interfaces` | Axum HTTP boundary, routes, SSE transport, metrics |
| `gate-ai` | model-client abstraction (offline-testable) |

## Live endpoints

| route | source | notes |
| --- | --- | --- |
| `GET /api/health` | — | liveness probe |
| `GET /metrics` | real counters | `http_requests_total{method,path,status}` |
| `GET /api/gates` | `public.gates` | all gates + `isOnline` from a real 5-min scan signal |
| `GET /api/admin/presence` | users / student_details / campus_occupancy / departments / attendance_records | split by branch + hostel, named roster, at-risk cohorts |
| `GET /api/gate/stream` | `gate-events` bus | SSE `gate_status`; ring replay via `Last-Event-ID`; per-role gate scope |

When `DATABASE_URL` is unset the core still boots with empty in-memory sources
(offline tests/dev). When `AUTH_JWT_SECRETS` (or `AUTH_JWT_SECRET`) is set, every
domain route verifies the Bearer token + device binding and enforces its role
allow-list. Without it, domain routes are ungated — tests/dev only.

A background poller (spawned only when a DB is configured) queries gate activity
every 3s and publishes a real `gate_status` event **only when the snapshot
changes**. Subscribers filter it to their visible gates (operator → own gate,
supervisor → supervised set, campus-wide roles → all).

## Run against the dev database

```bash
# From the repo root, with the dev Postgres up (gate_postgres).
export DATABASE_URL="postgres://gate_app:<GATE_APP_PASSWORD>@127.0.0.1:5432/gate_monitor"
export AUTH_JWT_SECRETS="$AUTH_JWT_SECRETS"   # same key ring as the Next app
export CORS_ALLOWED_ORIGINS="http://localhost:3000,http://127.0.0.1:3000"
cargo run -p gate-interfaces
# listens on 127.0.0.1:3011 (override with GATE_BIND)
```

## Frontend integration target

In a **dev** build only:

```bash
NEXT_PUBLIC_RUST_API_BASE=http://127.0.0.1:3011   # client read gateway (/api/gates, /api/admin/presence)
RUST_API_BASE=http://127.0.0.1:3011                # server SSE proxy (/api/gate/stream)
```

- `NEXT_PUBLIC_RUST_API_BASE` routes only `GET` requests on the explicit
  `RUST_GATEWAY_PATHS` allow-list to the core; everything else stays on the BFF.
- `RUST_API_BASE` makes the Next SSE route forward the authenticated stream to
  the core (browser `EventSource` cannot set an Authorization header, so the BFF
  reads the HttpOnly token cookie and forwards it as a Bearer header).
- Both are ignored in a production build, and `mock` mode always wins.

## Tests

```bash
cargo test --workspace      # offline: no DB required
cargo clippy --workspace --all-targets
```
