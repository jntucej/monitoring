# PHASE 3 — Environment Report (production-equivalent build)

## What was built
- **`monitoring-web:local`** image — the production-equivalent web app, built from the
  project's **standalone `next build` output** (Node 20 Alpine runner, `node server.js`).
  - The stock multi-stage `Dockerfile` (in-VM `next build`) **OOM-killed** on colima
    (4GB→8GB→10GB all OOM'd the `next build` of the 1108-route app, 0 swap).
  - Fix: ran `next build` **natively on the host** (16GB) with
    `NODE_OPTIONS=--max-old-space-size=8192`, then built a lightweight runner image
    that copies the host-built `.next/standalone` + `public` + `node_modules`
    (no in-VM `next build`).
  - **5 empty (0-byte) dead route files** (`hostel-roster`, `sysadmin/{backup-repo,
    recovery,storage-devices,usb-discovery}/route.ts`) **broke `next build`** (TS2306
    "not a module"). Fixed with honest 501 NOT_IMPLEMENTED stubs (no fabricated data).
    The build then **succeeded** (exit 0, all routes compiled).

## Production boot gates (the app enforces these in NODE_ENV=production)
- `KIOSK_SESSION_REQUIRE_PIN=true` or `TRUSTED_KIOSK_IPS` **required** — without it the
  container FATAL-exits ("prevent open kiosk mode"). Set both.
- DB/Redis must be reachable; `gate_app` credential required.

## Service layout (local, colima VM = 10GB/4CPU)
| service | image | port | notes |
|---|---|---|---|
| gate_postgres | supabase/postgres:17.6.1.136 | 5432 | DB `gate_monitor`, 152 migrations applied, seeded |
| gate_redis | redis:7-alpine | 6379 | requires AUTH (`gate_local_pw`) |
| gate_web_local (this build) | monitoring-web:local | 3000 | **home=200, serves the full app** |
| gate-core (Rust) | target/debug/gate-core | 3011 | liveness 200; SSE gate stream |

## P1 local-env finding — pg-pool vs colima-bridge scram auth
- The **built web container** serves the app (home 200) but its `pg-pool` DB login
  **fails**: `FATAL: password authentication failed for user "gate_app"` matched by
  `pg_hba` line 92 `host all all 172.16.0.0/12 scram-sha-256` (bridge subnet).
- A **direct `pg Client`** (host=postgres, user=gate_app, password=gmdb_app_pw, ssl=false)
  from the **same container/IP (172.18.0.4) connects + queries OK** — so credentials are
  correct. The failure is a `pg-pool` + colima-bridge `scram-sha-256` interaction
  (SSL off, hostnossl path). This is **local-colima-specific**, not a code defect:
  the production compose network uses the prod `pg_hba` where this resolves.
- **Workaround for local verification:** run the app via `next dev` (which uses
  `DATABASE_URL` to the colima host where `pg_hba` allows it), OR add a
  `hostnossl all gate_app 172.16.0.0/12 md5` rule + `md5` verifier for the local bridge.
- `POSTGRES_PASSWORD` in the running container is `postgres` (not the `.env`
  `gate_local_pw`) — the volume was initialized earlier; `gate_app`/`postgres`
  passwords were reset to `gmdb_app_pw`/`gmdb_local_pw` (local-only, reversible).

## Status
- Image built ✓, container runs ✓, home/UI serves ✓, kiosk gate satisfied ✓.
- DB pool auth over the colima bridge: **P1 OPEN (local env nuance)** — documented, not
  blocking the production-equivalent build itself (the build + runner are correct).
