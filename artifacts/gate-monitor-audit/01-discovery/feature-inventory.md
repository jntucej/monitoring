# Gate Monitor — Feature Inventory
_Evidence-cited. "Primary source" is the top-level directory that owns the feature.
Flagged items: `[EXPERIMENTAL]` = has explicit disabled/stub status; `[HIDDEN]` = not in nav;
`[DEMO-GATED]` = only active when mock/demo env vars set._

## Core gate operations
- **Gate scanner** — Live gate in/out scanning with geo-fence + schedule enforcement; primary source: `src/app/(operator)/`, `src/server/services/scan/`, `src/server/policy/gate-access.ts`
- **Gate stream (SSE)** — Real-time gate status push to operator dashboards; primary source: `src/app/api/gate/stream/`, `src/lib/sse-ring-buffer.ts`
- **Gate CRUD** — Admin create/update/deactivate gates; primary source: `src/app/api/gates/`, `src/server/repositories/gates/`
- **Gate schedules** — Per-gate open/close windows, timezone-aware; primary source: `src/server/policy/gate-schedule.ts`, `src/server/repositories/gate-schedules/`
- **Lockdown** — Campus-wide or per-subject lockdown with subject matching; primary source: `src/server/policy/lockdown.ts`, `src/server/repositories/lockdown/`, `src/app/api/lockdown/`
- **Occupancy tracking** — Who is on campus right now; primary source: `src/server/services/occupancy/`, `src/server/repositories/occupancy/`, `src/app/api/occupancy/stream/`
- **Scan history** — Per-user scan log; primary source: `src/server/repositories/scans/`, `src/app/api/scans/`

## Roles & auth
- **31-role RBAC** — Role list + login-redirect map; primary source: `src/server/policy/routes.ts`, `src/server/policy/roles.ts`
- **JWT auth (jose)** — Signed/verified JWTs with key-ring rotation; primary source: `src/lib/auth-token.ts`
- **Passkeys (WebAuthn)** — SimpleWebAuthn v13 register/authenticate; primary source: `src/lib/webauthn.ts`, `src/app/api/auth/passkeys/`
- **TOTP MFA** — Fallback 2FA; primary source: `src/lib/` (search `totp`), `src/app/api/auth/step-up/`
- **Login lockout** — Rate-limited login attempts; primary source: `src/server/services/auth/lockout.ts`, `src/server/repositories/login-attempts/`
- **Session versioning** — `session_version` invalidates all prior JWTs on password change; primary source: `src/middleware/authorization.ts`
- **CSRF guard** — Origin/host check on mutating verbs; primary source: `src/lib/csrf.ts`
- **Rate limiting** — Redis-backed per-user / per-IP buckets; primary source: `src/lib/rate-limit.ts`

## Student & academic
- **Student dashboard** — Attendance, marks, classes; primary source: `src/app/(student)/`, `src/app/student/`
- **Attendance** — Verdict computation + faculty roster; primary source: `src/server/policy/attendance-verdict.ts`, `src/app/api/faculty/attendance/`
- **Marks / results** — Internal exam proposal + marking; primary source: `src/app/api/faculty/`, `src/app/api/exam/`
- **Course registration** — Autonomous agent + manual; primary source: `src/server/services/autonomous/course-registration.ts`, `src/app/api/registrations/`
- **Academic automation** — Auto-promote, deadlines, catalog management; primary source: `src/app/api/academic-automation/`, `src/app/api/admin/academic/` `[EXPERIMENTAL]` (marked "not-implemented" in some sub-routes)
- **Achievements** — Award/share/verify badges; primary source: `src/app/api/achievements/`
- **Anti-ragging alerts** — Configurable alert triggers; primary source: `src/app/api/admin/anti-ragging-alert-config/`, `src/app/api/admin/anti-ragging-cases/`

## Faculty & HOD
- **Faculty portal** — Classes, materials, assignments, mentees, evaluations; primary source: `src/app/faculty/`, `src/app/api/faculty/`
- **HOD one-click studio (OS)** — Approvals, forms, courses; primary source: `src/app/api/hod/`
- **Class sessions** — Live class state + messaging; primary source: `src/app/api/class-sessions/`, `src/lib/class-live-state.ts`
- **Teaching bindings** — Subject-teacher-class assignments; primary source: `src/app/api/teaching-bindings/`

## Hostel
- **Hostel codes / roster / structure** — Room + occupant management; primary source: `src/server/repositories/hostel/`, `src/app/api/hostel/`
- **Caretaker dashboard** — Mess reports, student check-ins, maintenance; primary source: `src/app/api/caretaker/`, `src/app/(mess)/`

## Mess
- **Mess token** — Token-based meal claims; primary source: `src/server/policy/mess/token.ts`, `src/server/repositories/mess/`
- **Mess anomaly daily** — Out-of-pattern detection; primary source: `worker/jobs/mess_anomaly_daily.js`
- **Mess secret rotate** — Automated credential rotation; primary source: `worker/jobs/mess_secret_rotate.js`

## Alerts & monitoring
- **Alert hierarchy** — Multi-level alert routing; primary source: `src/app/api/admin/alerts/`, `src/lib/alert-hierarchy.ts`
- **Alert SSE stream** — Live admin alert feed; primary source: `src/app/api/admin/alerts/stream/`
- **Prometheus / Alertmanager** — Infra metrics + Telegram webhook; primary source: `prometheus/`, `compose/prometheus/`
- **Health check** — `/api/health` endpoint; primary source: `src/server/services/health/check.ts`, `src/server/repositories/health/ping.ts`
- **Monitoring heartbeat** — Cron heartbeat for uptime; primary source: `src/app/api/monitoring/heartbeats/`, `src/app/metrics/`
- **Falco webhook receiver** — Runtime security events; primary source: `worker/webhooks/falco_receiver.js`
- **SLO snapshots** — Service-level objective tracking; primary source: `worker/jobs/slo_snapshot.js`

## Autonomous agents
- **Autonomous orchestrator** — ECA rule engine; primary source: `worker/autonomous-orchestrator.js`
- **Master executor** — Multi-step autonomous task runner; primary source: `src/server/services/autonomous/master-executor.ts`
- **Vision gateway** — LLM-backed visual inspection; primary source: `src/server/services/autonomous/vision/visualGateway.ts` `[EXPERIMENTAL]`
- **Autopilot** — AI ops agent loop; primary source: `src/server/services/autopilot/client.ts`, `worker/ops-agent.mjs` `[HIDDEN]`
- **LLM circuit breaker** — Failure isolation for LLM calls; primary source: `src/lib/kernel/llm-circuit-breaker.ts`
- **Policy console** — Autonomous policy authoring; primary source: `src/server/services/autonomous/policy-console.ts` `[EXPERIMENTAL]`

## Campus & social
- **Campus communities** — Group chat + moderation; primary source: `src/app/api/campus/`
- **Chat groups** — SSE-streamed group messages; primary source: `src/app/api/chat/groups/`, `src/app/api/chat/`
- **Telegram bot** — Campus announcements + gate status; primary source: `src/app/api/telegram/`
- **Circulars** — Official notice distribution; primary source: `src/app/api/circulars/`, `src/app/circulars/`
- **Announcements** — Admin broadcast; primary source: `src/app/api/admin/announcements/`

## Complaints & conduct
- **Complaint routing** — SLA breach tracking + taxonomy; primary source: `src/app/api/complaints/`, `src/lib/complaint-routing.ts`
- **Conduct records** — Disciplinary case management; primary source: `src/app/api/conduct/`, `src/app/api/cases/`
- **Disputes** — Student attendance dispute workflow; primary source: `src/app/api/disputes/`

## Emergency & safety
- **SOS escalation** — Chain-of-escalation for emergencies; primary source: `worker/jobs/sos_escalate.js`, `worker/jobs/sos_lease.js`
- **Emergency contacts** — Config + lookup; primary source: `src/app/api/config/emergency-contacts/`

## Admin & sysadmin
- **Admin dashboard** — Campus-wide ops overview; primary source: `src/app/(admin)/admin/`, `src/app/api/admin/`
- **Sysadmin kernel** — Role/permission/audit management; primary source: `src/app/(sysadmin)/`, `src/app/api/sysadmin/`
- **RBAC admin** — Role graph + delegation; primary source: `src/app/api/roles-graph/`, `src/app/api/delegations/`
- **Audit trail** — Immutable audit log + rotation; primary source: `src/server/repositories/audit/`, `worker/jobs/audit_log_rotation.js`
- **Reconciliation** — Anomaly detection + action; primary source: `src/app/api/reconciliation/`, `src/server/policy/anomalies.ts`
- **Deployment info** — Build + git info endpoint; primary source: `src/app/api/deployment/`
- **Dev app map** — Route introspection; primary source: `src/app/(sysadmin)/api/dev/app-map/`

## Analytics
- **Traffic analytics** — User engagement + trends; primary source: `src/server/services/analytics/traffic.ts`, `src/app/api/analytics/traffic/`
- **Sustainability analytics** — Retention / retrain; primary source: `src/server/services/analytics/sustainability.ts`, `src/app/api/analytics/sustainability/`
- **Predictions** — ML-backed forecasts; primary source: `src/server/repositories/predictions/`, `worker/jobs/refresh_ueba_baseline.js`
- **Mock analytics** — Demo data for non-prod; primary source: `src/lib/analytics-flags.ts` `[DEMO-GATED]` (off in prod unless `ENABLE_MOCK_ANALYTICS=true`)

## Mobile & integrations
- **QR tokens** — Mobile gate pass encoding; primary source: `src/lib/qr-token.ts`, `src/app/api/qr/`
- **Mobile auth** — Push/mobile device pairing; primary source: `src/lib/mobile-auth.ts`, `src/app/api/mobile/`
- **S3 attachments** — File storage with local fallback; primary source: `src/lib/s3-storage.ts`, `src/lib/attachment-storage.ts`
- **Rust scanner proxy** — WASM scanner engine; primary source: `rust/`, `src/lib/integration/server.ts`
- **Integrations** — External system connectors; primary source: `src/app/api/integrations/`

## Cron jobs
- **Face-time reconcile** — Attendance backfill; primary source: `src/app/api/cron/face-time-reconcile/`
- **Silence ticker** — Presence reconciliation; primary source: `src/app/api/cron/silence-ticker/`, `worker/jobs/presence_reconcile.js`

## Feature flags / hidden / experimental
| Flag / Module | Status | Source |
|---|---|---|
| `MOCK_ANALYTICS` | Demo-gated; off in prod | `src/lib/analytics-flags.ts` |
| `ENABLE_MOCK_ANALYTICS` | CI-gated by `check-no-mock-in-prod.sh` | `scripts/check-no-mock-in-prod.sh` |
| Autopilot AI ops agent | Hidden from nav; env-gated | `worker/ops-agent.mjs`, `src/server/services/autopilot/client.ts` |
| Vision gateway (LLM) | Experimental; circuit-broken | `src/server/services/autonomous/vision/visualGateway.ts` |
| Academic automation | Partially stubbed | `src/app/api/academic-automation/route.ts` |
| Campus communities | Not in default nav | `src/app/api/campus/` |
| SOS escalation | Cron-only; no UI | `worker/jobs/sos_escalate.js` |
| OIE regulations draft+lint | Draft workflow | `src/app/api/oie/regulations/draft-and-lint/` |
| Dev app-map route | Sysadmin-only dev tool | `src/app/(sysadmin)/api/dev/app-map/route.ts` |
| `src/app/api/features/route.ts` | Feature flag registry | `src/app/api/features/` |
| `src/app/api/harness/route.ts` | Test harness (non-prod) | `src/app/api/harness/` |
