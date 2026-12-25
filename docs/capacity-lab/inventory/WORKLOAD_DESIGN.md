# UniversityOS Capacity Lab — Workload Design

**Run date:** 2026-12-25  
**Environment:** TEST / MOCK (`NEXT_PUBLIC_APP_MODE=mock`, `AUTH_MODE=live`)  
**Target:** `http://localhost` (Caddy reverse proxy → Next.js `gate_web:3000`)

## Discovered safe endpoints (read-only, no credentials required)
| Endpoint | Method | Status | Latency (baseline) | Notes |
|----------|--------|--------|-------------------|-------|
| `/` | GET | 200 | ~5 ms | Public landing (OrchestratedHomepage) |
| `/api/health` | GET | 200 | ~8 ms | App health |
| `/api/status` | GET | 200 | ~11 ms | App status |
| `/login` | GET | 200 | ~300 ms (hydration) | Public login page render |
| `/api/docs` | GET | 401 | ~5 ms | API docs (auth gate exercised) |
| `/api/feedback` | GET | 401 | ~4 ms | Feedback API (auth gate exercised) |
| `/api/exam/access` | GET | 401 | ~3 ms | Exam access API (auth gate exercised) |
| Protected dashboards (`/admin/overview`, `/student/dashboard`, …) | GET | 302 | ~2 ms | Redirect to login (no session) |

## Workload scenarios (safe, read-only, no data mutation)

**Scenario A — Public / unauthenticated usage** (parents, visitors, public portal traffic)
- `/` landing page (70%)
- `/api/health` (15%)
- `/api/status` (10%)
- `/login` page render (5%)
- Read-only, ~80% HTML, ~20% JSON

**Scenario B — Auth-gated API reads** (clients with no valid session hitting protected APIs)
- `/api/docs`, `/api/feedback`, `/api/exam/access` (each returns 401 but exercises middleware + route handler)
- Read-only, JSON

**Scenario C — Mixed public + protected** (realistic blend)
- 50% Scenario A, 50% Scenario B

**Scenario D — Authenticated dashboard reads** (planned, credential-gated)
- Requires provisioned test credentials (passwords not stored in repo; see README_CREDENTIALS.md)
- BLOCKED until test credentials are obtained from repo owner. Do NOT guess/brute-force passwords (could trigger account lockout/security events).

## Workload model assumptions
| Parameter | Value |
|-----------|-------|
| Think time | 1–3 s (uniform) per iteration |
| Read/write ratio | 100% read (no mutations per safety policy) |
| Session duration | N/A (no login; each VU iteration independent) |
| Peak concurrency factor | Progressive stages 5 → 100 VUs |
| Background overhead | gate_worker runs advisory-lock jobs (~36 historical) |

## Safety constraints observed
- No DB DROP/TRUNCATE/DELETE-all, no migrations, no resource-limit changes
- No real notifications/SMS/email
- No production workload disruption
- Load generator runs from the measured server (acceptable for this mock env; note limitation)

## Exit / stop conditions
- Host memory critically low, sustained swapping, CPU saturated w/ deteriorating latency
- PostgreSQL → connection exhaustion (max 200)
- Disk space critical, container restarts, health-check failures
