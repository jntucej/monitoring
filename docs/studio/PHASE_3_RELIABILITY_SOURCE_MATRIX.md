# CEJ Studio — Phase 3 Reliability Source Matrix

Maps every Reliability Center subsystem to its **real** data source, the health
signal it produces, and the four-state verdict it can yield. No subsystem is
backed by a fabricated metric; a missing source renders as UNAVAILABLE /
UNKNOWN, never as a zero or a "healthy" verdict.

Health model: **HEALTHY / DEGRADED / UNAVAILABLE / UNKNOWN** (see
`src/lib/studio/reliability.ts`). A successful HTTP call is **never** treated as
proof of health.

| Subsystem | Source (real) | Route / table | Health signal | Verdict logic | Freshness |
|---|---|---|---|---|---|
| **Event relay** | `domain_outbox` queue counts | `GET /api/sysadmin/state` → `kernel.outbox` | `deadLetter > 0` → DEGRADED; `pending > 0` → DEGRADED (backlog); else HEALTHY | `outboxEvidence` → `classifyHealth` | `useStudioData.lastFetchedAt` |
| **LLM circuit breaker** | `llm_circuit_state` | `GET /api/sysadmin/state` → `kernel.llmCircuit` | `open === true` → DEGRADED; `consecutiveFailures > 0` → DEGRADED; else HEALTHY | `llmCircuitEvidence` → `classifyHealth` | `lastProbeAt` + fetch time |
| **Database** | PostgreSQL connectivity | `GET /api/sysadmin/state` → `observability.database.available` | `available === false` → UNAVAILABLE; else HEALTHY | direct field read | fetch time |
| **Redis** | Prometheus probe | `GET /api/sysadmin/state` → `observability.redis.reachable` | `reachable === false` → UNAVAILABLE; else HEALTHY | direct field read | fetch time |
| **Deployments** | `deployments` table | `GET /api/sysadmin/deployments?limit=20` | `source === "log-unavailable"` → UNAVAILABLE; `failedRecent > 0` → DEGRADED; else HEALTHY | `deploymentEvidence` → `classifyHealth` | fetch time |
| **Backup freshness** | host backup dir (`/opt/monitoring/backups`) | `GET /api/sysadmin/backup-status` | `source === "unavailable"` or no dump → UNAVAILABLE; `stale === true` → DEGRADED; fresh dump → HEALTHY | `backupEvidence` → `classifyHealth` | `lastBackupAgeHours` |

## Verdict rules (pure, unit-tested)

`classifyHealth(evidence)` in `src/lib/studio/reliability.ts`:

1. `reachable === false` → **UNAVAILABLE** (regardless of other signals).
2. Any boolean signal `true` or numeric signal `> 0` → **DEGRADED** (reason
   lists the offending signals).
3. Reachable, no signals, but **no** data timestamp **and** no fetch time →
   **UNKNOWN** (a 200 with an empty payload is never healthy).
4. Reachable, no signals, evidence present → **HEALTHY**.

## Evidence builders

| Builder | Input | Degradation signals emitted |
|---|---|---|
| `llmCircuitEvidence` | `{ open, consecutiveFailures, lastProbeAt }` | `circuitOpen`, `consecutiveFailures` |
| `outboxEvidence` | `{ pending, sent, deadLetter, total }` | `deadLetters`, `backlog` |
| `backupEvidence` | `{ source, stale, lastBackupAgeHours, hasDump }` | `stale`, `missing` |
| `deploymentEvidence` | `{ source, count, failedRecent }` | `failedDeployments` |

## What is deliberately NOT a reliability source

- **HTTP 200 status** — transport success is not subsystem health.
- **Agent traces / outbox payloads** — telemetry, not health; they live in their
  own workspaces and are never averaged into a health score.
- **Unsupported severity scores** — no numeric "health score" is computed; the
  four-state model is categorical and evidence-backed.
- **Auto-remediation** — the Center is read-only. Detected condition ≠ suspected
  cause ≠ confirmed root cause; it reports what the evidence says and nothing more.

## Test coverage

`tests/unit/studio-reliability.test.ts` (20/20):
- unreachable → UNAVAILABLE
- boolean/numeric degradation signals → DEGRADED
- zero numeric signal → not degraded
- reachable + evidence, no signals → HEALTHY
- reachable + no evidence (200 empty) → UNKNOWN (never HEALTHY)
- multi-signal reason aggregation
- per-builder mappings for circuit / outbox / backup / deployments
