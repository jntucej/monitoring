# API Inventory — Gate Monitor (backend endpoints)

Source: every `src/app/api/**/route.ts` (1108 files, 1400 exported HTTP handlers).

## Auth & role legend
- Default: JWT-authenticated via `withApiChain` (`auth:'user'`). `auth` = any logged-in role.
- `public` = `auth:'none'` — no JWT required (pre-auth routes: login, lock, passkey options, health).
- `role:[...]` = `requiredRole` RBAC allow-list on that handler. `rl` = rate-limited.
- **501/NOT_IMPL** = returns 501 / NOT_IMPLEMENTED. **EMPTY** = route file with no handler exports.

## Public (pre-auth) routes
- `/api/auth/lock` — src/app/api/auth/lock/route.ts:79 — 
- `/api/auth/login` — src/app/api/auth/login/route.ts:481 — Belt-and-suspenders: the schema already rejects this, but keep the
- `/api/auth/passkeys/authenticate/options` — src/app/api/auth/passkeys/authenticate/options/route.ts:29 — Preauth WebAuthn authentication options. Anyone can call this to begina passkey signin — but an abuse test showed unthrottled calls let anat

## Endpoints by module
### /api/auth (18 files, 19 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/auth/_drill/token-short` | POST | POST:auth | J1.2 — testonly endpoint that mints a shortTTL access token for theJWTexpirymidscan drill.Guard rails (ALL must hold before a token is issue | `src/app/api/auth/_drill/token-short/route.ts:29` |
| `/api/auth/approval-password/rotate` | POST | POST:auth/rl |  | `src/app/api/auth/approval-password/rotate/route.ts:148` |
| `/api/auth/approval-password/set` | POST | POST:auth/rl |  | `src/app/api/auth/approval-password/set/route.ts:137` |
| `/api/auth/bootstrap` | GET POST | GET:auth; POST:auth | If a secure signed bootstrap token is provided, derive the user ID from it. | `src/app/api/auth/bootstrap/route.ts:13` |
| `/api/auth/change-password` | POST | POST:auth/rl |  | `src/app/api/auth/change-password/route.ts:153` |
| `/api/auth/heartbeat` | POST | POST:auth |  | `src/app/api/auth/heartbeat/route.ts:114` |
| `/api/auth/lock` | POST | POST:auth **public** |  | `src/app/api/auth/lock/route.ts:79` |
| `/api/auth/login` | POST | POST:public/rl **public** | Belt-and-suspenders: the schema already rejects this, but keep the | `src/app/api/auth/login/route.ts:481` |
| `/api/auth/logout-all` | POST | POST:auth/rl | 1. Bump session_version to immediately invalidate all existing JWTs across all devices | `src/app/api/auth/logout-all/route.ts:58` |
| `/api/auth/logout` | POST | POST:auth | Part 6 — logout must invalidate the entire session FAMILY, not just the | `src/app/api/auth/logout/route.ts:59` |
| `/api/auth/passkeys/authenticate/options` | POST | POST:auth **public** | Preauth WebAuthn authentication options. Anyone can call this to begina passkey signin — but an abuse test showed unthrottled calls let anat | `src/app/api/auth/passkeys/authenticate/options/route.ts:29` |
| `/api/auth/passkeys/authenticate/verify` | POST | POST:auth | L1g: the challenge may also be supplied by the login route (mfa_challenges | `src/app/api/auth/passkeys/authenticate/verify/route.ts:144` |
| `/api/auth/passkeys/register/options` | POST | POST:auth | 5 minutes — never localStorage | `src/app/api/auth/passkeys/register/options/route.ts:38` |
| `/api/auth/passkeys/register/verify` | POST | POST:auth | v13: credential lives under registrationInfo.credential | `src/app/api/auth/passkeys/register/verify/route.ts:59` |
| `/api/auth/refresh` | POST | POST:auth | RFC 9449 DPoP verification: | `src/app/api/auth/refresh/route.ts:388` |
| `/api/auth/reset-password` | POST | POST:auth | Case 1: Submitting new password with a reset token | `src/app/api/auth/reset-password/route.ts:234` |
| `/api/auth/session` | GET | GET:auth | If access token is expired/invalid, try refreshing using refresh token. | `src/app/api/auth/session/route.ts:276` |
| `/api/auth/step-up` | POST | POST:auth/rl |  | `src/app/api/auth/step-up/route.ts:64` |

### /api/gate (12 files, 15 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/gate/device-push` | POST | POST:auth | Standard HTTP Push / ADMS endpoint for biometric terminals (H0201 derivatives, ZKTeco ADMS).Biometric terminals configured with ADMS/Push se | `src/app/api/gate/device-push/route.ts:132` |
| `/api/gate/devices` | GET | GET:auth/role:[admin,sysadmin]/rl | A gate counts as "online" only when it is configured active AND had a realscan within the last 5 minutes. Configuredactive alone is NOT a li | `src/app/api/gate/devices/route.ts:204` |
| `/api/gate/events` | GET POST | GET:auth/role:[operator,supervisor,deputy_warden,exam_superintendent,oie,admin,sysadmin,]; POST:auth | GET /api/gate/events?role=&gateType=&eventType=&context=→ { blueprint: FieldBlueprint[] }The operator form calls this to learn which fields  | `src/app/api/gate/events/route.ts:111` |
| `/api/gate/logs` | GET | GET:auth/role:[admin,sysadmin,operator]/rl | §4 gate scoping. Operators may only read logs for the gate they are | `src/app/api/gate/logs/route.ts:48` |
| `/api/gate/scan/[id]` | GET PATCH | GET:auth/role:[admin,sysadmin,supervisor,principal,vice_principal,dean,hod,guardian,parent,operator,]/rl; PATCH:auth/rl | GET /api/gate/scan/[id]One movement/scan record in full, for the /movements/[id] detail page.Includes the person it belongs to and any corre | `src/app/api/gate/scan/[id]/route.ts:185` |
| `/api/gate/scan/mess` | POST | POST:auth/role:[operator,mess_incharge,admin,sysadmin]/rl | POST /api/gate/scan/messThe maingate mess scanner. It accepts ONLY a `MESS\|...` rotating token(the encrypted/HMACsigned QR shown by the stud | `src/app/api/gate/scan/mess/route.ts:168` |
| `/api/gate/scan` | POST | POST:auth | Chosen entry type for an IN scan (hosteller \| day_scholar). Required byrecordScan on IN scans; the operator UI sends the canonical type afte | `src/app/api/gate/scan/route.ts:29` |
| `/api/gate/stream` | GET | GET:auth/role:[sysadmin,admin,operator,supervisor,oie] | ServerSent Events endpoint for realtime gate monitoring.This replaces the WebSocket at /ws since WS isn't supported by Next.js serverless.GE | `src/app/api/gate/stream/route.ts:313` |
| `/api/gate/verify-face` | POST | POST:auth/role:[operator,admin,sysadmin]/rl | Authoritative server-side device settings check | `src/app/api/gate/verify-face/route.ts:150` |
| `/api/gate/verify-leave-chain` | GET | GET:auth/role:[operator,supervisor,admin,sysadmin]/rl | /api/gate/verify-leave-chain/route.ts | `src/app/api/gate/verify-leave-chain/route.ts:75` |
| `/api/gate/verify-pass` | GET POST | GET:auth/rl; POST:auth/rl |  | `src/app/api/gate/verify-pass/route.ts:282` |
| `/api/gate/verify-thumbprint` | POST | POST:auth/role:[operator,admin,sysadmin]/rl | Authoritative server-side device settings check | `src/app/api/gate/verify-thumbprint/route.ts:46` |

### /api/gates (5 files, 11 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/gates/[id]` | DELETE PATCH | DELETE:auth/role:[admin,sysadmin]/rl; PATCH:auth/role:[admin,sysadmin]/rl | Extract the [id] dynamic segment from the request URL. | `src/app/api/gates/[id]/route.ts:57` |
| `/api/gates` | GET POST DELETE PATCH | GET:auth/role:[admin,sysadmin,operator,supervisor,principal]/rl; POST:auth/role:[admin,sysadmin]/rl; DELETE:auth/role:[admin,sysadmin]/rl; PATCH:auth/role:[admin,sysadmin]/rl | RLS write discipline: gates is an RLS table; write through withTransaction. | `src/app/api/gates/route.ts:113` |
| `/api/gates/schedule/[id]` | PUT DELETE | PUT:auth/role:[sysadmin,admin]; DELETE:auth/role:[sysadmin,admin] |  | `src/app/api/gates/schedule/[id]/route.ts:43` |
| `/api/gates/schedule/current` | GET | GET:auth | Holidays live in schedule_exceptions (override_mode='holiday'). A campus | `src/app/api/gates/schedule/current/route.ts:86` |
| `/api/gates/schedule` | GET POST | GET:auth/role:[sysadmin,admin,operator]; POST:auth/role:[sysadmin,admin,operator] | Re-using original handleGet logic as it fetches MORE than just schedules (rules + holidays) | `src/app/api/gates/schedule/route.ts:77` |

### /api/operator (21 files, 25 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/operator/advanced` | GET POST | GET:auth; POST:auth | @ts-nocheck | `src/app/api/operator/advanced/route.ts:4` |
| `/api/operator/claim-gate` | POST | POST:auth/role:[operator,supervisor,sysadmin]/rl | Operator gate claim.POST /api/operator/claimgate { code }An operator with NO assigned gate enters the claim string a supervisorgenerated (vi | `src/app/api/operator/claim-gate/route.ts:122` |
| `/api/operator/entry-type` | POST | POST:auth/role:[operator,supervisor,admin,sysadmin]/rl | Only perform a type transition if the operator explicitly chose a button | `src/app/api/operator/entry-type/route.ts:466` |
| `/api/operator/gate/device-health` | POST | POST:auth/role:[operator,supervisor,admin,sysadmin]/rl | /api/operator/gate/device-health/route.ts | `src/app/api/operator/gate/device-health/route.ts:54` |
| `/api/operator/kiosk-session` | GET POST | GET:auth; POST:auth | Kiosk session auth gate.This route mints an operatorscoped JWT for the designated kiosk defaultoperator. Because it grants OPERATOR without  | `src/app/api/operator/kiosk-session/route.ts:285` |
| `/api/operator/last-scan` | GET | GET:auth/role:[operator,supervisor,admin,sysadmin]/rl | GET /api/operator/lastscan?userId=<uuid>The most recent movement log for a lookedup person, so the lookupscreen can show "last seen IN at Ma | `src/app/api/operator/last-scan/route.ts:70` |
| `/api/operator/location` | POST | POST:auth/role:[operator] |  | `src/app/api/operator/location/route.ts:25` |
| `/api/operator/lookup` | GET | GET:auth/rl | GET /api/operator/lookup?id=24JJ1A0501Thin, readonly lookup endpoint for the operator desk's "Manual Entry"section: resolves a name / roll / | `src/app/api/operator/lookup/route.ts:87` |
| `/api/operator/manual-entry` | GET POST | GET:auth/rl; POST:auth/rl |  | `src/app/api/operator/manual-entry/route.ts:163` |
| `/api/operator/mode` | GET POST | GET:auth; POST:auth/role:[admin,sysadmin,supervisor]/rl | GET — read the current gate mode.The gate mode value (OPEN / CURFEW / MAINTENANCE) is not highly sensitive,but the endpoint should not be pu | `src/app/api/operator/mode/route.ts:15` |
| `/api/operator/my-schedule` | GET | GET:auth/role:[operator,worker] | GET /api/operator/myscheduleSelfscoped schedule view for the gatestaff operator/worker role.Returns ONLY the caller's own schedule data — ne | `src/app/api/operator/my-schedule/route.ts:170` |
| `/api/operator/passes/batch-verify` | POST | POST:auth/role:[operator,supervisor,admin,sysadmin]/rl | /api/operator/passes/batch-verify/route.ts | `src/app/api/operator/passes/batch-verify/route.ts:52` |
| `/api/operator/recent-scans/summary` | GET | GET:auth/rl | GET /api/operator/recentscans/summaryShift summary for the operator: entries/exits per hour and per gatefor a period, with lastperiod delta. | `src/app/api/operator/recent-scans/summary/route.ts:136` |
| `/api/operator/register-thumbprint` | POST | POST:auth/role:[admin,sysadmin,operator]/rl | Guard: operators cannot register or clear thumbprints for sysadmin/admin accounts | `src/app/api/operator/register-thumbprint/route.ts:86` |
| `/api/operator/scans/[id]/category` | PATCH | PATCH:auth/rl | PATCH /api/operator/scans/[id]/categoryEdit a movement_log's category with a mandatory reason (audit).Logs to scan_corrections + audit_logs. | `src/app/api/operator/scans/[id]/category/route.ts:48` |
| `/api/operator/scans/[id]/edits` | GET | GET:auth/rl | GET /api/operator/scans/[id]/editsReturns the categoryedit (correction) trail for a movement_log. | `src/app/api/operator/scans/[id]/edits/route.ts:55` |
| `/api/operator/security-presence` | GET | GET:auth/role:[operator,supervisor,admin,sysadmin] | bearing | `src/app/api/operator/security-presence/route.ts:43` |
| `/api/operator/stats/exit-reasons` | GET | GET:auth/rl | GET /api/operator/stats/exitreasonsPerreason exit counts for a period + gate breakdown.Query params:period — "today" \| "thisweek" \| "lastwee | `src/app/api/operator/stats/exit-reasons/route.ts:109` |
| `/api/operator/stats` | GET | GET:auth |  | `src/app/api/operator/stats/route.ts:7` |
| `/api/operator/stats/weekly` | GET | GET:auth | GET /api/operator/stats/weeklyOperator's weekly shift stats: hours on shift, shiftwise breakdown,lastweek compare delta. For the operator's  | `src/app/api/operator/stats/weekly/route.ts:36` |
| `/api/operator/transactions` | GET | GET:auth/rl | GET /api/operator/transactionsThin, readonly endpoint for the operator desk's "Transactions" section.Returns today's gate movement logs (Asi | `src/app/api/operator/transactions/route.ts:125` |

### /api/sysadmin (57 files, 63 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/sysadmin/actions/[id]/approve` | POST | POST:auth/role:[sysadmin]/rl |  | `src/app/api/sysadmin/actions/[id]/approve/route.ts:92` |
| `/api/sysadmin/actions/[id]` | PATCH | PATCH:auth/role:[sysadmin,admin]/rl | PATCH /api/sysadmin/actions/[id]Body: { decision: "approve" \| "reject", note?: string }Flips a pending operator_actions row to approved or r | `src/app/api/sysadmin/actions/[id]/route.ts:99` |
| `/api/sysadmin/actions` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/actionsThe approvalgate queue for operator_actions. Filter with ?status=pending(default), approved, executed, auto_execute | `src/app/api/sysadmin/actions/route.ts:82` |
| `/api/sysadmin/adapters/upsert-or-test` | POST | POST:auth/role:sysadmin | POST /api/sysadmin/adapters/upsertortest — edit an integration adapter'sfield_mapping / idempotency_key_template / Handlebars template, or f | `src/app/api/sysadmin/adapters/upsert-or-test/route.ts:61` |
| `/api/sysadmin/agent-traces` | GET | GET:auth/role:[sysadmin,admin] |  | `src/app/api/sysadmin/agent-traces/route.ts:32` |
| `/api/sysadmin/application-health` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/applicationhealthApplicationlevel health view (vs server/host level): process uptime,request metrics, auth/worker service  | `src/app/api/sysadmin/application-health/route.ts:47` |
| `/api/sysadmin/approvals/two-person` | GET POST | GET:auth/role:[sysadmin,admin]/rl; POST:auth/role:[sysadmin,admin] | /api/sysadmin/approvals/two-person/route.ts | `src/app/api/sysadmin/approvals/two-person/route.ts:82` |
| `/api/sysadmin/automation-controls/[id]` | PATCH | PATCH:auth/role:[sysadmin]/rl | PATCH /api/sysadmin/automationcontrols/{id}Flips one kill switch. The `id` is the automation_controls.name (e.g."auto_heal_enabled", "auto_r | `src/app/api/sysadmin/automation-controls/[id]/route.ts:57` |
| `/api/sysadmin/automation-controls` | GET | GET:auth/role:[sysadmin]/rl | GET /api/sysadmin/automationcontrolsReturns every killswitch row in automation_controls plus theescalation_contacts ladder so the sysadmin d | `src/app/api/sysadmin/automation-controls/route.ts:55` |
| `/api/sysadmin/autonomous-monitoring` | GET POST | GET:auth/role:[sysadmin,admin]; POST:auth/role:[sysadmin,admin] | 1. Container health | `src/app/api/sysadmin/autonomous-monitoring/route.ts:134` |
| `/api/sysadmin/autopilot` | GET POST | GET:auth/role:[sysadmin]/rl; POST:auth/role:[sysadmin]/rl | /api/sysadmin/autopilot — sysadminonly proxy to the AUTOPILOT controlplane (Rust/Axum service on 127.0.0.1:8401, dedicated autopilot_runtime | `src/app/api/sysadmin/autopilot/route.ts:126` |
| `/api/sysadmin/backup-maintenance-center` | GET POST | GET:auth/role:[sysadmin,admin]/rl; POST:auth/role:[sysadmin,admin]/rl | GET  /api/sysadmin/backup-maintenance-center | `src/app/api/sysadmin/backup-maintenance-center/route.ts:315` |
| `/api/sysadmin/backup-repo` | — | EMPTY **EMPTY_FILE** |  | `src/app/api/sysadmin/backup-repo/route.ts` |
| `/api/sysadmin/backup-status` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/backupstatusCron backup status sourced from /opt/monitoring/backups (written by thehost backup cron): daily dump listings  | `src/app/api/sysadmin/backup-status/route.ts:76` |
| `/api/sysadmin/bot/anomaly` | GET POST | GET:auth/role:[sysadmin,admin]/rl; POST:auth/role:[sysadmin,admin]/rl | /api/sysadmin/bot/anomaly/route.ts | `src/app/api/sysadmin/bot/anomaly/route.ts:56` |
| `/api/sysadmin/center` | GET POST | GET:auth/role:[sysadmin]; POST:auth/role:[sysadmin] | prometheus:9090/-/healthy"), | `src/app/api/sysadmin/center/route.ts:185` |
| `/api/sysadmin/conduct` | GET | GET:auth/role:sysadmin | /api/sysadmin/conduct — CodeofConduct policy registry (readonly).Serves the authoritative COC domains / appliesto / actiontype registry.Curr | `src/app/api/sysadmin/conduct/route.ts:22` |
| `/api/sysadmin/database-health` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/databasehealthDatabasespecific health: connectivity + latency from the health engine,database size, connection counts, lon | `src/app/api/sysadmin/database-health/route.ts:70` |
| `/api/sysadmin/deployments` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/deployments?limit=NReturns recent deployment events from the `deployments` table, newest first.Falls back to source=unavai | `src/app/api/sysadmin/deployments/route.ts:75` |
| `/api/sysadmin/domains/monthly-review` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/domains/monthlyreviewOne aggregate per sysadmin domain: monthly counts, lastmonth delta,status indicator. Readonly.Query p | `src/app/api/sysadmin/domains/monthly-review/route.ts:95` |
| `/api/sysadmin/drills/rearm/[id]/approve` | POST | POST:auth | J2 — POST /api/sysadmin/drills/rearm/[id]/approveRecords one approval on a rearm request. Two DISTINCT sysadminapprovals are required before | `src/app/api/sysadmin/drills/rearm/[id]/approve/route.ts:29` |
| `/api/sysadmin/drills/rearm` | GET POST | GET:auth; POST:auth | J2 — Dualcontrol rearm for automation kill switches.ENGAGE is cheap (one admin flips automation_controls rows to FALSE —done by the drill sc | `src/app/api/sysadmin/drills/rearm/route.ts:79` |
| `/api/sysadmin/drills` | GET | GET:auth/role:[sysadmin] |  | `src/app/api/sysadmin/drills/route.ts:143` |
| `/api/sysadmin/forecasts` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/forecastsPhase 7c of the autonomous SRE loop: the sysadmin dashboard's"Forecasts" + "Live health" + "Action ledger" sectio | `src/app/api/sysadmin/forecasts/route.ts:122` |
| `/api/sysadmin/form-schemas` | POST | POST:auth/role:sysadmin | POST /api/sysadmin/formschemas — ZeroDeploy form builder persistence.The sysadmin author/edits a JSONSchema form (form_schemas row); it beco | `src/app/api/sysadmin/form-schemas/route.ts:99` |
| `/api/sysadmin/grafana/embed` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/grafana/embed?dashboard=<idorpath>&from=now6h&to=now&kiosk=1Streams a Grafana dashboard through the web app with the reado | `src/app/api/sysadmin/grafana/embed/route.ts:82` |
| `/api/sysadmin/grafana/health` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/grafana/health — probe Grafana so the UI can render anexplicit "unavailable" state (never fake data). SysAdminonly. | `src/app/api/sysadmin/grafana/health/route.ts:22` |
| `/api/sysadmin/harness` | POST | POST:auth/role:sysadmin | POST /api/sysadmin/harness — the floating Sysadmin Dev Harness: 6 LIVE,reversible mutations on the real schema (no mock store):1. inject_out | `src/app/api/sysadmin/harness/route.ts:125` |
| `/api/sysadmin/infrastructure` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/infrastructureHostlevel infrastructure overview: uptime, load, memory, and disk usage.Combines OS telemetry (available ins | `src/app/api/sysadmin/infrastructure/route.ts:105` |
| `/api/sysadmin/logs` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/logsIntegrated log view: security alerts, audit events, and worker joberrors. Supports ?severity= and ?source= filters. Se | `src/app/api/sysadmin/logs/route.ts:75` |
| `/api/sysadmin/loki-logs` | GET | GET:auth/role:[sysadmin,admin]/rl | Build safe LogQL selector | `src/app/api/sysadmin/loki-logs/route.ts:135` |
| `/api/sysadmin/mess/overview` | GET | GET:auth |  | `src/app/api/sysadmin/mess/overview/route.ts:20` |
| `/api/sysadmin/modules` | GET | GET:auth/role:[sysadmin,admin] | /api/sysadmin/modules — the SINGLE aggregation endpoint for the dashboard's"More Modules" catchall workbench. The client hits this ONE URL a | `src/app/api/sysadmin/modules/route.ts:66` |
| `/api/sysadmin/network` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/networkNetwork & connectivity diagnostics: internal service reachability,Cloudflare Tunnel status, Caddy proxy health, and | `src/app/api/sysadmin/network/route.ts:86` |
| `/api/sysadmin/operations/agent-status` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/operations/agentstatusHealth probe for the worker's opsagent (127.0.0.1:3002 in dev,worker:3002 in Docker). Returns { reac | `src/app/api/sysadmin/operations/agent-status/route.ts:51` |
| `/api/sysadmin/operations` | POST | POST:auth/role:[sysadmin]/rl | POST /api/sysadmin/operationsProxies allowlisted infrastructure operations to the worker's restrictedopsagent (127.0.0.1:3002 or worker:3002 | `src/app/api/sysadmin/operations/route.ts:107` |
| `/api/sysadmin/outbox/replay` | POST | POST:auth/role:sysadmin | POST /api/sysadmin/outbox/replay — replay a single DEAD_LETTER outbox eventor all of them. Each replay resets attempts + clears last_error + | `src/app/api/sysadmin/outbox/replay/route.ts:40` |
| `/api/sysadmin/policy-console/dry-run-verify` | POST | POST:auth | /api/sysadmin/policyconsole/dryrunverify — complete the dryrun step.After the operator runs a readonly dryrun (POST action=dryrun), theyclic | `src/app/api/sysadmin/policy-console/dry-run-verify/route.ts:30` |
| `/api/sysadmin/policy-console` | GET POST | GET:auth/role:[sysadmin,admin,oie]/rl; POST:auth/role:[sysadmin,admin,oie,principal]/rl | /api/sysadmin/policyconsole — read + mutate the four versioned policydomains (routing / governance / retention / spatial) through one consol | `src/app/api/sysadmin/policy-console/route.ts:286` |
| `/api/sysadmin/quorum/cosign` | POST | POST:auth/role:sysadmin | POST /api/sysadmin/quorum/cosign — the Immutable MetaRule cosignature.The sysadmin cosigns a twoperson quorum request (governance_matrix edi | `src/app/api/sysadmin/quorum/cosign/route.ts:96` |
| `/api/sysadmin/recovery` | — | EMPTY **EMPTY_FILE** |  | `src/app/api/sysadmin/recovery/route.ts` |
| `/api/sysadmin/redis-worker` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/redisworkerRedis + background worker service health.Sources:• redis — /api/health engine (pings the cache layer; reports l | `src/app/api/sysadmin/redis-worker/route.ts:58` |
| `/api/sysadmin/redis` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/redisRedis diagnostics: availability, latency, memory usage, connected clients,keyspace stats, and queue depths. Falls bac | `src/app/api/sysadmin/redis/route.ts:131` |
| `/api/sysadmin/regulation/clone` | POST | POST:auth/role:[sysadmin,admin,principal,oie]/rl | POST /api/sysadmin/regulation/clone — dryrunverify + clone a regulation.The metarule requires that modifying governance_matrix (including th | `src/app/api/sysadmin/regulation/clone/route.ts:133` |
| `/api/sysadmin/regulations/clone` | POST | POST:auth/role:[sysadmin,admin]/rl | POST /api/sysadmin/regulations/clone1click "Clone & Edit": fork a regulation (e.g. JJR23> JJR23_V2) as aDRAFT with a bumped version + deepco | `src/app/api/sysadmin/regulations/clone/route.ts:82` |
| `/api/sysadmin/rls/drift` | GET | GET:auth/role:[sysadmin]/rl | /api/sysadmin/rls/drift/route.ts | `src/app/api/sysadmin/rls/drift/route.ts:62` |
| `/api/sysadmin/runtime/update` | POST | POST:auth/role:sysadmin | POST /api/sysadmin/runtime/update — validate runtime_profiles / spatialhardware knobs via Zod, update the active version with a rollback_poi | `src/app/api/sysadmin/runtime/update/route.ts:104` |
| `/api/sysadmin/security-posture` | GET | GET:auth/role:[sysadmin,admin] | A fail-OPEN gate policy grants rows when the GUC is NULL; in this | `src/app/api/sysadmin/security-posture/route.ts:376` |
| `/api/sysadmin/services` | GET | GET:auth/role:[sysadmin,admin]/rl | GET /api/sysadmin/servicesContainer/service status for the Docker & Service Status section.Combines applevel service checks (auth, worker, r | `src/app/api/sysadmin/services/route.ts:74` |
| `/api/sysadmin/state` | GET | GET:auth/role:sysadmin | GET /api/sysadmin/state — the single, zerohardcoding state endpoint for theSysadmin (System Custodian) dashboard. Reads live from the real s | `src/app/api/sysadmin/state/route.ts:370` |
| `/api/sysadmin/storage-devices` | — | EMPTY **EMPTY_FILE** |  | `src/app/api/sysadmin/storage-devices/route.ts` |
| `/api/sysadmin/topology/execute` | POST | POST:auth/role:sysadmin | POST /api/sysadmin/topology/execute — EXCLUSIVE 1Click Campus Topology.Only the sysadmin can execute add_course / add_network /rebuild_hiera | `src/app/api/sysadmin/topology/execute/route.ts:107` |
| `/api/sysadmin/topology/manage` | POST | POST:auth/role:[sysadmin,admin]/rl | POST /api/sysadmin/topology/manage — full control over EXISTING topology nodes.The add_surface (/api/sysadmin/topology) only creates. This e | `src/app/api/sysadmin/topology/manage/route.ts:124` |
| `/api/sysadmin/topology` | GET POST | GET:auth/role:[sysadmin,admin]/rl; POST:auth/role:[sysadmin,admin]/rl | POST /api/sysadmin/topology — 1click course / gate / hostelnetworkcreation + full hierarchy rebuild. A single transaction inserts the unit,s | `src/app/api/sysadmin/topology/route.ts:164` |
| `/api/sysadmin/usb-discovery` | — | EMPTY **EMPTY_FILE** |  | `src/app/api/sysadmin/usb-discovery/route.ts` |
| `/api/sysadmin/worker-jobs` | GET | GET:auth |  | `src/app/api/sysadmin/worker-jobs/route.ts:39` |
| `/api/sysadmin/workspace-presets` | GET POST | GET:auth/role:sysadmin; POST:auth/role:sysadmin | GET /api/sysadmin/workspacepresetsReturns the user's persisted workspace presets for the Mission Controlbento canvas. Three canonical preset | `src/app/api/sysadmin/workspace-presets/route.ts:185` |

### /api/admin (222 files, 317 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/admin/academic-automation` | GET POST | GET:auth; POST:auth | ADMB202 fix: this route was a raw demo stub with no auth — anyauthenticated user could hit it. Wrap it in withApiChain with the admintier so | `src/app/api/admin/academic-automation/route.ts:14` |
| `/api/admin/academic` | GET | GET:auth/role:[admin,sysadmin] |  | `src/app/api/admin/academic/route.ts:40` |
| `/api/admin/access/overview` | GET | GET:auth |  | `src/app/api/admin/access/overview/route.ts:66` |
| `/api/admin/achievements/verify` | POST | POST:auth/role:[admin,sysadmin]/rl | POST /api/admin/achievements/verifyAdmin / sysadmin only. Marks a user's achievement as verified:sets verified_by and verified_at on the mat | `src/app/api/admin/achievements/verify/route.ts:94` |
| `/api/admin/actions` | POST | POST:auth | placeholder utility | `src/app/api/admin/actions/route.ts:3` |
| `/api/admin/alerts/overview` | GET | GET:auth |  | `src/app/api/admin/alerts/overview/route.ts:71` |
| `/api/admin/alerts` | GET POST | GET:auth/role:[admin,sysadmin]/rl; POST:auth/role:[admin,sysadmin]/rl |  | `src/app/api/admin/alerts/route.ts:187` |
| `/api/admin/alerts/rules` | GET POST PATCH | GET:auth/role:[sysadmin,admin]; POST:auth/role:[sysadmin,admin]; PATCH:auth/role:[sysadmin] |  | `src/app/api/admin/alerts/rules/route.ts:64` |
| `/api/admin/alerts/runbooks/overview` | GET | GET:auth |  | `src/app/api/admin/alerts/runbooks/overview/route.ts:45` |
| `/api/admin/alerts/safety/overview` | GET | GET:auth |  | `src/app/api/admin/alerts/safety/overview/route.ts:51` |
| `/api/admin/alerts/stream` | GET | GET:auth/role:[sysadmin,admin]/rl | Self-hosted standalone runtime — long-lived SSE is correct here. 1h cap: | `src/app/api/admin/alerts/stream/route.ts:150` |
| `/api/admin/allocation-windows/[id]/toggle` | PATCH | PATCH:auth/role:[admin,sysadmin] |  | `src/app/api/admin/allocation-windows/[id]/toggle/route.ts:36` |
| `/api/admin/allocation-windows` | GET | GET:auth/role:[admin,sysadmin] |  | `src/app/api/admin/allocation-windows/route.ts:38` |
| `/api/admin/alumni/overview` | GET | GET:auth |  | `src/app/api/admin/alumni/overview/route.ts:22` |
| `/api/admin/alumni` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/alumni/route.ts:1` |
| `/api/admin/analytics/alyze` | GET | GET:auth/role:[admin,principal,vice_principal,sysadmin,supervisor,hod] | /api/admin/analytics/analyze — admin/principal/supervisor campus analytics.All KPI, funnel, and breakdown values are derived from real queri | `src/app/api/admin/analytics/alyze/route.ts:339` |
| `/api/admin/analytics/live` | GET | GET:auth/role:[admin,sysadmin]/rl | DB error on a single tick — skip this tick, keep the stream alive. | `src/app/api/admin/analytics/live/route.ts:66` |
| `/api/admin/analytics` | GET POST | GET:auth/role:[admin,sysadmin]/rl; POST:auth |  | `src/app/api/admin/analytics/route.ts:37` |
| `/api/admin/analytics/users/engagement` | GET | GET:auth/role:[admin,sysadmin] |  | `src/app/api/admin/analytics/users/engagement/route.ts:13` |
| `/api/admin/analytics/users/inactive` | GET | GET:auth/role:[admin,sysadmin] |  | `src/app/api/admin/analytics/users/inactive/route.ts:13` |
| `/api/admin/analytics/users/trends` | GET | GET:auth/role:[admin,sysadmin] |  | `src/app/api/admin/analytics/users/trends/route.ts:13` |
| `/api/admin/announcements/[id]` | GET DELETE PATCH | GET:auth/role:[admin,sysadmin]/rl; DELETE:auth/rl; PATCH:auth/rl |  | `src/app/api/admin/announcements/[id]/route.ts:25` |
| `/api/admin/announcements` | GET POST | GET:auth/role:[admin,sysadmin]/rl; POST:auth/role:[admin,sysadmin]/rl | Belt-and-suspenders: the schema already bounds title/message, but keep | `src/app/api/admin/announcements/route.ts:45` |
| `/api/admin/anti-ragging-alert-config` | GET PATCH | GET:auth; PATCH:auth |  | `src/app/api/admin/anti-ragging-alert-config/route.ts:54` |
| `/api/admin/anti-ragging-config` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/anti-ragging-config/route.ts:1` |
| `/api/admin/approval-password-status/[userId]` | GET | GET:auth |  | `src/app/api/admin/approval-password-status/[userId]/route.ts:43` |
| `/api/admin/assignment-tree` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/assignment-tree/route.ts:1` |
| `/api/admin/attendance/bulk-import` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/attendance/bulk-import/route.ts:1` |
| `/api/admin/attendance` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/attendance/route.ts:1` |
| `/api/admin/audit-logs` | GET | GET:auth/role:[admin,sysadmin]/rl | Verify the caller's DB role. "all" scope requires sysadmin; the role isread from the users table (not the JWT claim) so privilege is reconfi | `src/app/api/admin/audit-logs/route.ts:184` |
| `/api/admin/audit/export` | GET | GET:auth |  | `src/app/api/admin/audit/export/route.ts:71` |
| `/api/admin/audit` | GET | GET:auth/role:[admin,sysadmin]/rl | GET /api/admin/auditFetch audit logs with filtering & pagination | `src/app/api/admin/audit/route.ts:62` |
| `/api/admin/audit/stats` | GET | GET:auth/role:[admin,sysadmin]/rl | GET /api/admin/audit/stats — aggregated audit analytics.Powers the Audit mission infographics:byAction: top N actions by countbyActorRole: c | `src/app/api/admin/audit/stats/route.ts:118` |
| `/api/admin/auto-assign/apply` | POST | POST:auth/role:[admin,sysadmin] |  | `src/app/api/admin/auto-assign/apply/route.ts:48` |
| `/api/admin/automation/deployments/overview` | GET | GET:auth | ── last_deploy_at ───────────────────────────────────────── | `src/app/api/admin/automation/deployments/overview/route.ts:36` |
| `/api/admin/automation/jobs/overview` | GET | GET:auth | ── job names (REAL: scheduled_jobs, fallback to job_runs) ─── | `src/app/api/admin/automation/jobs/overview/route.ts:20` |
| `/api/admin/automation/maintenance/overview` | GET | GET:auth |  | `src/app/api/admin/automation/maintenance/overview/route.ts:11` |
| `/api/admin/backup` | GET POST | GET:auth/role:[admin,sysadmin]/rl; POST:auth/role:[sysadmin]/rl | GET /api/admin/backupList database backups | `src/app/api/admin/backup/route.ts:142` |
| `/api/admin/backup/stats` | GET | GET:auth/role:[sysadmin,admin] | GET /api/admin/backup/statsReturns backup stats and disk usage information | `src/app/api/admin/backup/stats/route.ts:62` |
| `/api/admin/backup/verify` | GET POST | GET:auth/role:[sysadmin]; POST:auth/role:[sysadmin] |  | `src/app/api/admin/backup/verify/route.ts:36` |
| `/api/admin/branch-regulation-bindings/[branchCode]/[regulationCode]/window` | PATCH | PATCH:auth/role:[admin,sysadmin] |  | `src/app/api/admin/branch-regulation-bindings/[branchCode]/[regulationCode]/window/route.ts:80` |
| `/api/admin/branches/[code]/assignment-mode` | PATCH | PATCH:auth/role:[admin,sysadmin] |  | `src/app/api/admin/branches/[code]/assignment-mode/route.ts:53` |
| `/api/admin/branches` | GET POST | GET:auth/role:[admin,sysadmin]; POST:auth/role:[admin,sysadmin] |  | `src/app/api/admin/branches/route.ts:97` |
| `/api/admin/cases` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/cases/route.ts:1` |
| `/api/admin/categories` | GET | GET:auth/role:[sysadmin,admin,principal,supervisor]/rl | GET /api/admin/categories — live, DBderived categories.The frontend must NEVER hardcode branch / hostelblock / gate / role lists:new branche | `src/app/api/admin/categories/route.ts:85` |
| `/api/admin/circulars` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/circulars/route.ts:1` |
| `/api/admin/classes` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/classes/route.ts:1` |
| `/api/admin/complaint-categories/[code]` | PATCH | PATCH:auth |  | `src/app/api/admin/complaint-categories/[code]/route.ts:50` |
| `/api/admin/complaint-categories` | GET | GET:auth |  | `src/app/api/admin/complaint-categories/route.ts:16` |
| `/api/admin/complaints/categories` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/complaints/categories/route.ts:1` |
| `/api/admin/complaints/chains` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/complaints/chains/route.ts:1` |
| `/api/admin/compliance/anonymize` | POST | POST:auth/role:[sysadmin] |  | `src/app/api/admin/compliance/anonymize/route.ts:25` |
| `/api/admin/compliance/export` | POST | POST:auth/role:[sysadmin] | Audit log for the export | `src/app/api/admin/compliance/export/route.ts:59` |
| `/api/admin/compliance/report` | GET | GET:auth/role:[admin,sysadmin,principal,dean,oie] |  | `src/app/api/admin/compliance/report/route.ts:32` |
| `/api/admin/config-center/overview` | GET | GET:auth |  | `src/app/api/admin/config-center/overview/route.ts:32` |
| `/api/admin/consent/stats` | GET | GET:auth |  | `src/app/api/admin/consent/stats/route.ts:10` |
| `/api/admin/curricula/parse-pdf` | POST | POST:auth/role:[admin,sysadmin] |  | `src/app/api/admin/curricula/parse-pdf/route.ts:46` |
| `/api/admin/curricula` | POST | POST:auth/role:[admin,sysadmin] |  | `src/app/api/admin/curricula/route.ts:39` |
| `/api/admin/dashboard` | GET | GET:auth/role:[admin,sysadmin]/rl |  | `src/app/api/admin/dashboard/route.ts:18` |
| `/api/admin/data/overview` | GET | GET:auth |  | `src/app/api/admin/data/overview/route.ts:49` |
| `/api/admin/delegation-rules/[id]` | DELETE PATCH | DELETE:auth; PATCH:auth |  | `src/app/api/admin/delegation-rules/[id]/route.ts:69` |
| `/api/admin/delegation-rules` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/delegation-rules/route.ts:83` |
| `/api/admin/departments/[id]` | GET | GET:auth |  | `src/app/api/admin/departments/[id]/route.ts:73` |
| `/api/admin/departments/bulk/commit` | POST | POST:auth/role:[admin,sysadmin] |  | `src/app/api/admin/departments/bulk/commit/route.ts:85` |
| `/api/admin/departments/bulk/validate` | POST | POST:auth/role:[admin,sysadmin] |  | `src/app/api/admin/departments/bulk/validate/route.ts:83` |
| `/api/admin/departments` | GET POST DELETE PATCH | GET:auth; POST:auth/role:[sysadmin,admin]/rl; DELETE:auth/role:[sysadmin,admin]/rl; PATCH:auth/role:[sysadmin,admin]/rl |  | `src/app/api/admin/departments/route.ts:15` |
| `/api/admin/deployments/overview` | GET | GET:auth |  | `src/app/api/admin/deployments/overview/route.ts:65` |
| `/api/admin/deployments` | POST | POST:auth/role:[admin,sysadmin]/rl |  | `src/app/api/admin/deployments/route.ts:50` |
| `/api/admin/device-settings/[id]` | PATCH | PATCH:auth/rl | Check if ID is UUID or device_type | `src/app/api/admin/device-settings/[id]/route.ts:113` |
| `/api/admin/device-settings` | GET | GET:auth/role:[sysadmin,admin]/rl | Proceed with service client fetching | `src/app/api/admin/device-settings/route.ts:56` |
| `/api/admin/digital-twin` | GET | GET:auth/role:[admin,sysadmin] | Query real gates from database | `src/app/api/admin/digital-twin/route.ts:57` |
| `/api/admin/disk-status` | GET | GET:auth/role:[sysadmin,admin] | GET /api/admin/diskstatusReturns disk usage information with alerts | `src/app/api/admin/disk-status/route.ts:78` |
| `/api/admin/equivalency-maps` | GET POST | GET:auth/role:[admin,sysadmin]; POST:auth/role:[admin,sysadmin] |  | `src/app/api/admin/equivalency-maps/route.ts:91` |
| `/api/admin/events` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/events/route.ts:1` |
| `/api/admin/exceptions` | GET | GET:auth/rl | Adminscoped view of today's gate movement exceptions (correction scans,flagged/denied/blocked/hold reasons, manual entries) across ALL gates | `src/app/api/admin/exceptions/route.ts:109` |
| `/api/admin/export` | GET POST | GET:auth/role:[sysadmin,admin]; POST:auth/role:[sysadmin,admin] | GET /api/admin/export?table=users&format=csvPOST /api/admin/exportbulk export with { tables: string[], format: 'csv' }Security: only tables  | `src/app/api/admin/export/route.ts:202` |
| `/api/admin/faculty-tracking/monthly` | GET | GET:auth/role:[admin,sysadmin,principal,hod]/rl | GET /api/admin/facultytracking/monthlyPerfaculty monthly/weekly summary: hours on campus, attendance disputesfrom students, timein/timeout s | `src/app/api/admin/faculty-tracking/monthly/route.ts:179` |
| `/api/admin/gate-device-configuration` | GET | GET:auth/role:[admin,sysadmin]/rl | GET /api/admin/gatedeviceconfigurationReadonly gate + device configuration: gate roster, gate schedules,geofence settings, and device verifi | `src/app/api/admin/gate-device-configuration/route.ts:72` |
| `/api/admin/gates/[id]/metrics` | GET | GET:auth/role:[admin,sysadmin]/rl | GET /api/admin/gates/[id]/metrics — pergate metrics (admin/sysadmin).Returns: status, active operator, scans today, entries/exits today,peak | `src/app/api/admin/gates/[id]/metrics/route.ts:172` |
| `/api/admin/gates/[id]` | GET PATCH | GET:auth/role:[sysadmin]/rl; PATCH:auth/role:[sysadmin]/rl | GET /api/admin/gates/[id] — fetch a single gate by id (sysadmin).PATCH /api/admin/gates/[id] — toggle is_active and/or update name/location/ | `src/app/api/admin/gates/[id]/route.ts:144` |
| `/api/admin/gates/devices/overview` | GET | GET:auth/role:[sysadmin,admin]/rl |  | `src/app/api/admin/gates/devices/overview/route.ts:54` |
| `/api/admin/gates` | GET POST | GET:auth/role:[admin,sysadmin]/rl; POST:auth/rl | GET /api/admin/gates — list all gates (admin/sysadmin).POST /api/admin/gates — create a gate (admin/sysadmin, audit GATE_CREATED). | `src/app/api/admin/gates/route.ts:160` |
| `/api/admin/gates/schedule` | GET POST PATCH | GET:auth/role:[admin,sysadmin]/rl; POST:auth/rl; PATCH:auth/rl | GET /api/admin/gates/schedule — gate open/close windows per dayofweek(public.gate_schedules joined with public.gates).POST /api/admin/gates/ | `src/app/api/admin/gates/schedule/route.ts:249` |
| `/api/admin/generic` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/generic/route.ts:2` |
| `/api/admin/governance/audit/overview` | GET | GET:auth | Highrisk action set defined from actual actions present in audit_logs:Privileged administrative mutations, security config changes, credenti | `src/app/api/admin/governance/audit/overview/route.ts:72` |
| `/api/admin/governance/compliance/overview` | GET | GET:auth |  | `src/app/api/admin/governance/compliance/overview/route.ts:53` |
| `/api/admin/health/full` | GET | GET:auth/role:[sysadmin,admin] |  | `src/app/api/admin/health/full/route.ts:70` |
| `/api/admin/health/overview` | GET | GET:auth |  | `src/app/api/admin/health/overview/route.ts:37` |
| `/api/admin/health` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/health/route.ts:1` |
| `/api/admin/holidays/bulk/commit` | POST | POST:auth |  | `src/app/api/admin/holidays/bulk/commit/route.ts:87` |
| `/api/admin/holidays/bulk/validate` | POST | POST:auth |  | `src/app/api/admin/holidays/bulk/validate/route.ts:82` |
| `/api/admin/holidays` | GET POST DELETE | GET:auth/role:[admin,sysadmin]/rl; POST:auth; DELETE:auth |  | `src/app/api/admin/holidays/route.ts:147` |
| `/api/admin/hostel-tickets` | GET | GET:auth/rl |  | `src/app/api/admin/hostel-tickets/route.ts:60` |
| `/api/admin/identity/people/overview` | GET | GET:auth | GENERATED by sysadmin-console-kit — do not edit by hand (re-run scaffold to regenerate). | `src/app/api/admin/identity/people/overview/route.ts:28` |
| `/api/admin/institutional-configuration` | GET | GET:auth/role:[admin,sysadmin]/rl | GET /api/admin/institutionalconfigurationCombined snapshot for the admin institutionalconfiguration hub:Editable (admin): collegeInfo, passT | `src/app/api/admin/institutional-configuration/route.ts:138` |
| `/api/admin/jobs/[id]` | PATCH | PATCH:auth/role:[sysadmin,admin] |  | `src/app/api/admin/jobs/[id]/route.ts:74` |
| `/api/admin/jobs/[id]/run` | POST | POST:auth/role:[sysadmin,admin] **NOT_IMPLEMENTED ** 501** | URL: /api/admin/jobs/[id]/run -> [id] is segments[3] | `src/app/api/admin/jobs/[id]/run/route.ts:85` |
| `/api/admin/jobs/overview` | GET | GET:auth |  | `src/app/api/admin/jobs/overview/route.ts:47` |
| `/api/admin/jobs` | GET | GET:auth/role:[admin,sysadmin] |  | `src/app/api/admin/jobs/route.ts:66` |
| `/api/admin/kb/documents` | POST | POST:auth/role:[admin,sysadmin] | Fail-closed: embedTexts now throws when the embedding service is | `src/app/api/admin/kb/documents/route.ts:69` |
| `/api/admin/kb` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/kb/route.ts:1` |
| `/api/admin/kiosk` | GET PATCH | GET:auth/role:[sysadmin]/rl; PATCH:auth/role:[sysadmin]/rl | GET /api/admin/kiosk — kiosk status: who is the default operator, which gatePATCH /api/admin/kiosk — { userId } designate kiosk default (ope | `src/app/api/admin/kiosk/route.ts:111` |
| `/api/admin/ldap/sync` | POST | POST:auth/role:[sysadmin] |  | `src/app/api/admin/ldap/sync/route.ts:26` |
| `/api/admin/lockdown/attempts` | GET | GET:auth/role:[sysadmin,admin,principal,supervisor,operator]/rl | GET /api/admin/lockdown/attempts — live blockedscan telemetry for theactive lockdown.Data sources (all real, no mocks):· Blocked attempts: a | `src/app/api/admin/lockdown/attempts/route.ts:156` |
| `/api/admin/lockdown/drill` | POST | POST:auth/role:[admin,sysadmin,supervisor,principal] |  | `src/app/api/admin/lockdown/drill/route.ts:37` |
| `/api/admin/lockdown` | GET POST DELETE PATCH | GET:auth/rl; POST:auth/role:[principal]/rl; DELETE:auth/rl; PATCH:auth/role:[principal]/rl | Rulebased lockdown engine API.Authority split (enforced inhandler, not just by rolelist):POST — create a rule.· principal → status ACTIVE im | `src/app/api/admin/lockdown/route.ts:267` |
| `/api/admin/lockdown/stream` | GET | GET:auth/role:[sysadmin,admin,operator,supervisor,oie] | GET /api/admin/lockdown/stream — Realtime SSE endpoint for lockdown status updates.Reconnect semantics: every event carries a monotonic `id: | `src/app/api/admin/lockdown/stream/route.ts:153` |
| `/api/admin/maintenance/overview` | GET | GET:auth |  | `src/app/api/admin/maintenance/overview/route.ts:57` |
| `/api/admin/maintenance` | GET POST DELETE PATCH | GET:auth/role:[sysadmin,admin]/rl; POST:auth/role:[sysadmin,admin]/rl; DELETE:auth/role:[sysadmin,admin]/rl; PATCH:auth/role:[sysadmin,admin]/rl |  | `src/app/api/admin/maintenance/route.ts:77` |
| `/api/admin/manual-binding/activate` | POST | POST:auth/role:[admin,sysadmin] |  | `src/app/api/admin/manual-binding/activate/route.ts:45` |
| `/api/admin/mess-finalize` | POST | POST:auth/rl | POST /api/admin/messfinalizeManually finalize a mess day as admin: records the final headcount,locks the day (tokens_locked_at) so no furthe | `src/app/api/admin/mess-finalize/route.ts:76` |
| `/api/admin/mess/analytics` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/mess/analytics/route.ts:1` |
| `/api/admin/mess/days` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/mess/days/route.ts:1` |
| `/api/admin/mess/items` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/mess/items/route.ts:1` |
| `/api/admin/mess/today` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/mess/today/route.ts:1` |
| `/api/admin/monitoring/health/overview` | GET | GET:auth |  | `src/app/api/admin/monitoring/health/overview/route.ts:32` |
| `/api/admin/monitoring` | GET | GET:auth/role:[sysadmin]/rl |  | `src/app/api/admin/monitoring/route.ts:48` |
| `/api/admin/navigation` | GET | GET:auth | GET /api/admin/navigation | `src/app/api/admin/navigation/route.ts:7` |
| `/api/admin/notification-settings` | GET | GET:auth/role:[admin,sysadmin]/rl | GET /api/admin/notificationsettingsReadonly notification channel + template configuration: active channels,queue depth, preference coverage, | `src/app/api/admin/notification-settings/route.ts:69` |
| `/api/admin/notifications` | GET POST DELETE PATCH | GET:auth/role:[sysadmin,admin]/rl; POST:auth/role:[sysadmin,admin]/rl; DELETE:auth/role:[sysadmin,admin]/rl; PATCH:auth/role:[sysadmin,admin]/rl |  | `src/app/api/admin/notifications/route.ts:86` |
| `/api/admin/occupancy` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/occupancy/route.ts:1` |
| `/api/admin/ops` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/ops/route.ts:1` |
| `/api/admin/overview` | GET | GET:auth |  | `src/app/api/admin/overview/route.ts:35` |
| `/api/admin/parents` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/parents/route.ts:1` |
| `/api/admin/passes` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/passes/route.ts:1` |
| `/api/admin/people/[id]` | GET | GET:auth |  | `src/app/api/admin/people/[id]/route.ts:38` |
| `/api/admin/people/overview` | GET | GET:auth |  | `src/app/api/admin/people/overview/route.ts:26` |
| `/api/admin/permission-policies` | GET | GET:auth/role:[admin,sysadmin]/rl | GET /api/admin/permissionpoliciesReadonly view of the permission workflow configuration: workflow types,stage definitions, SLA hints and per | `src/app/api/admin/permission-policies/route.ts:102` |
| `/api/admin/platform/feature-flags/[key]` | PATCH | PATCH:auth/role:[sysadmin]/rl | PATCH /api/admin/platform/featureflags/[key]Body: { enabled?: boolean, percent?: number, audience?: string, label?: string }Updates a single | `src/app/api/admin/platform/feature-flags/[key]/route.ts:94` |
| `/api/admin/platform/feature-flags/overview` | GET | GET:auth |  | `src/app/api/admin/platform/feature-flags/overview/route.ts:19` |
| `/api/admin/platform/feature-flags` | POST | POST:auth/role:[sysadmin,admin]/rl | POST /api/admin/platform/feature-flags — add a new feature flag. | `src/app/api/admin/platform/feature-flags/route.ts:72` |
| `/api/admin/platform/integrations/overview` | GET | GET:auth | Fallback to system_settings WHERE id = 'integrations' | `src/app/api/admin/platform/integrations/overview/route.ts:27` |
| `/api/admin/platform/notifications/overview` | GET | GET:auth | Prefer queue items; if queues are empty, fall back to recent notifications | `src/app/api/admin/platform/notifications/overview/route.ts:28` |
| `/api/admin/platform/reasons/overview` | GET | GET:auth |  | `src/app/api/admin/platform/reasons/overview/route.ts:18` |
| `/api/admin/platform/system/overview` | GET | GET:auth |  | `src/app/api/admin/platform/system/overview/route.ts:25` |
| `/api/admin/platform/webhooks/overview` | GET | GET:auth |  | `src/app/api/admin/platform/webhooks/overview/route.ts:20` |
| `/api/admin/presence` | GET | GET:auth/role:[sysadmin,admin,principal,vice_principal,hod,supervisor,hostel_manager]/rl | GET /api/admin/presence — live Inside vs. Outside headcount split for thesupervisory / executive dashboards, by branch and hostel block.Sour | `src/app/api/admin/presence/route.ts:205` |
| `/api/admin/profile/appearance` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/profile/appearance/route.ts:1` |
| `/api/admin/profile/personal` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/profile/personal/route.ts:1` |
| `/api/admin/profile` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/profile/route.ts:1` |
| `/api/admin/profile/security` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/profile/security/route.ts:1` |
| `/api/admin/promotions/overview` | GET | GET:auth |  | `src/app/api/admin/promotions/overview/route.ts:35` |
| `/api/admin/promotions` | POST | POST:auth/role:[sysadmin,admin]/rl | POST /api/admin/promotions — create a promotion request. | `src/app/api/admin/promotions/route.ts:49` |
| `/api/admin/reference/departments/overview` | GET | GET:auth/role:[sysadmin,admin]/rl |  | `src/app/api/admin/reference/departments/overview/route.ts:92` |
| `/api/admin/reference/hostel-tickets/overview` | GET | GET:auth/role:[sysadmin,admin]/rl |  | `src/app/api/admin/reference/hostel-tickets/overview/route.ts:103` |
| `/api/admin/registrations/verify` | POST | POST:auth/role:[oie,admin,sysadmin]/rl |  | `src/app/api/admin/registrations/verify/route.ts:116` |
| `/api/admin/regulations/clone` | POST | POST:auth/role:[admin,sysadmin] |  | `src/app/api/admin/regulations/clone/route.ts:55` |
| `/api/admin/reports` | GET POST | GET:auth/role:[admin,sysadmin]/rl; POST:auth/role:[admin,sysadmin]/rl |  | `src/app/api/admin/reports/route.ts:79` |
| `/api/admin/retention-policies` | GET PATCH | GET:auth/role:[sysadmin]; PATCH:auth/role:[sysadmin] | RLS write discipline: retention_policies is an RLS table; | `src/app/api/admin/retention-policies/route.ts:70` |
| `/api/admin/retention/run` | POST | POST:auth/role:[sysadmin] | Fetch active retention policies | `src/app/api/admin/retention/run/route.ts:106` |
| `/api/admin/role-requests/[id]` | PATCH | PATCH:auth/role:[admin,sysadmin] | Security check: Only sysadmin can approve promotion to sysadmin | `src/app/api/admin/role-requests/[id]/route.ts:131` |
| `/api/admin/role-requests` | GET POST | GET:auth/rl; POST:auth | RLS write discipline: role_change_requests may carry RLS; | `src/app/api/admin/role-requests/route.ts:156` |
| `/api/admin/roles/delegate` | GET POST | GET:auth/role:[admin,sysadmin]/rl; POST:auth/role:[admin,sysadmin]/rl | /api/admin/roles/delegate/route.ts | `src/app/api/admin/roles/delegate/route.ts:83` |
| `/api/admin/roles` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/roles/route.ts:1` |
| `/api/admin/roster/override` | POST | POST:auth/role:[hod,principal,admin,sysadmin]/rl |  | `src/app/api/admin/roster/override/route.ts:68` |
| `/api/admin/roster/rebalance` | POST | POST:auth/role:[admin,sysadmin,hod,principal]/rl |  | `src/app/api/admin/roster/rebalance/route.ts:65` |
| `/api/admin/rosters/assign` | POST | POST:auth/role:[admin,sysadmin] |  | `src/app/api/admin/rosters/assign/route.ts:41` |
| `/api/admin/rosters` | GET | GET:auth/role:[admin,sysadmin,principal,vice_principal,hod] |  | `src/app/api/admin/rosters/route.ts:58` |
| `/api/admin/safety/overview` | GET | GET:auth |  | `src/app/api/admin/safety/overview/route.ts:41` |
| `/api/admin/scheduled-jobs` | GET | GET:auth/role:[sysadmin,admin] | GET /api/admin/scheduledjobsReturns { rows, runs } for Scheduled Jobs.• `rows` come from public.scheduled_jobs when populated.• `runs` come  | `src/app/api/admin/scheduled-jobs/route.ts:45` |
| `/api/admin/scheduling/apply` | POST | POST:auth/role:[admin,sysadmin] | Client posts { suggestionId }, so read the field instead of the whole body. | `src/app/api/admin/scheduling/apply/route.ts:41` |
| `/api/admin/scheduling` | GET POST | GET:auth/rl; POST:auth/rl |  | `src/app/api/admin/scheduling/route.ts:31` |
| `/api/admin/scheduling/suggestions` | GET | GET:auth/role:[admin,sysadmin] |  | `src/app/api/admin/scheduling/suggestions/route.ts:13` |
| `/api/admin/security/ip-allowlist` | POST | POST:auth/role:[sysadmin] | M6: per-user allowlist update. { userId, cidrs: string[] \| null } | `src/app/api/admin/security/ip-allowlist/route.ts:53` |
| `/api/admin/security/lockout` | GET POST | GET:auth/role:[sysadmin]/rl; POST:auth/role:[sysadmin]/rl | GET /api/admin/security/lockout — list locked accounts (login_attempts + users)POST /api/admin/security/lockout — unlock a user: { identifie | `src/app/api/admin/security/lockout/route.ts:122` |
| `/api/admin/security/password-policy` | GET PATCH | GET:auth/role:[sysadmin]/rl; PATCH:auth/role:[sysadmin]/rl | GET /api/admin/security/passwordpolicy — read the stored password policyPATCH /api/admin/security/passwordpolicy — update the stored passwor | `src/app/api/admin/security/password-policy/route.ts:111` |
| `/api/admin/security/stats` | GET | GET:auth/role:[sysadmin,admin,principal,operator,worker,supervisor] |  | `src/app/api/admin/security/stats/route.ts:13` |
| `/api/admin/sessions/[id]` | DELETE | DELETE:auth/role:[sysadmin] | Bug 126: createAuthContext checks session_version, NOT handle — rotating | `src/app/api/admin/sessions/[id]/route.ts:62` |
| `/api/admin/sessions/geo` | GET | GET:auth |  | `src/app/api/admin/sessions/geo/route.ts:13` |
| `/api/admin/sessions/locations` | GET | GET:auth |  | `src/app/api/admin/sessions/locations/route.ts:24` |
| `/api/admin/sessions/revoke-all` | POST | POST:auth/role:[sysadmin] | M5: POST /api/admin/sessions/revokeall — creates a pendingoperator_action for a fleetwide session revocation. A differentsysadmin (not the r | `src/app/api/admin/sessions/revoke-all/route.ts:67` |
| `/api/admin/sessions` | GET | GET:auth/role:[admin,sysadmin] | Query active sessions with joined user record using raw SQL | `src/app/api/admin/sessions/route.ts:41` |
| `/api/admin/settings` | GET POST DELETE PATCH | GET:auth/role:[sysadmin,admin]/rl; POST:auth/role:[sysadmin,admin]/rl; DELETE:auth/role:[sysadmin,admin]/rl; PATCH:auth/role:[sysadmin,admin]/rl |  | `src/app/api/admin/settings/route.ts:67` |
| `/api/admin/shifts` | GET POST DELETE PATCH | GET:auth; POST:auth/role:[admin,sysadmin]/rl; DELETE:auth/role:[admin,sysadmin]/rl; PATCH:auth/role:[admin,sysadmin]/rl |  | `src/app/api/admin/shifts/route.ts:33` |
| `/api/admin/sms/compose` | POST | POST:auth | One bad row shouldn't stop the batch; the failed row stays out of the queue. | `src/app/api/admin/sms/compose/route.ts:76` |
| `/api/admin/sms/queue/[id]/retry` | POST | POST:auth |  | `src/app/api/admin/sms/queue/[id]/retry/route.ts:6` |
| `/api/admin/sms/queue/[id]` | GET DELETE | GET:auth; DELETE:auth |  | `src/app/api/admin/sms/queue/[id]/route.ts:12` |
| `/api/admin/sms/queue` | GET | GET:auth |  | `src/app/api/admin/sms/queue/route.ts:4` |
| `/api/admin/sms/stats` | GET | GET:auth |  | `src/app/api/admin/sms/stats/route.ts:4` |
| `/api/admin/sms/templates/[code]` | GET PATCH | GET:auth; PATCH:auth | Snapshot history row | `src/app/api/admin/sms/templates/[code]/route.ts:13` |
| `/api/admin/sms/templates` | GET | GET:auth |  | `src/app/api/admin/sms/templates/route.ts:4` |
| `/api/admin/staff-tracking/monthly` | GET | GET:auth/role:[admin,sysadmin]/rl | GET /api/admin/stafftracking/monthlyPerstaff monthly rollup: hours on campus, shift adherence, latearrivalreasons, lastmonth delta. Readonly | `src/app/api/admin/staff-tracking/monthly/route.ts:162` |
| `/api/admin/staff/harness` | POST | POST:auth |  | `src/app/api/admin/staff/harness/route.ts:17` |
| `/api/admin/staff` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/staff/route.ts:1` |
| `/api/admin/staff/state` | GET | GET:auth |  | `src/app/api/admin/staff/state/route.ts:23` |
| `/api/admin/staff/verify` | POST | POST:auth |  | `src/app/api/admin/staff/verify/route.ts:19` |
| `/api/admin/steward/circulars/issue-or-recall` | POST | POST:auth |  | `src/app/api/admin/steward/circulars/issue-or-recall/route.ts:14` |
| `/api/admin/steward/delegates/activate` | POST | POST:auth |  | `src/app/api/admin/steward/delegates/activate/route.ts:15` |
| `/api/admin/steward/drafts/lint-and-submit` | POST | POST:auth |  | `src/app/api/admin/steward/drafts/lint-and-submit/route.ts:17` |
| `/api/admin/steward/harness` | POST | POST:auth |  | `src/app/api/admin/steward/harness/route.ts:18` |
| `/api/admin/steward/state` | GET | GET:auth |  | `src/app/api/admin/steward/state/route.ts:25` |
| `/api/admin/student-representatives/[id]` | DELETE | DELETE:auth |  | `src/app/api/admin/student-representatives/[id]/route.ts:46` |
| `/api/admin/student-representatives` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/student-representatives/route.ts:82` |
| `/api/admin/students/import` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/students/import/route.ts:1` |
| `/api/admin/students` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/students/route.ts:1` |
| `/api/admin/subjects` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/subjects/route.ts:1` |
| `/api/admin/support/metrics` | GET | GET:auth/role:[sysadmin,admin] |  | `src/app/api/admin/support/metrics/route.ts:29` |
| `/api/admin/support` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/support/route.ts:1` |
| `/api/admin/support/tickets/[id]/comments` | GET POST | GET:auth/role:[admin,sysadmin,operator]/rl; POST:auth/role:[admin,sysadmin,operator]/rl |  | `src/app/api/admin/support/tickets/[id]/comments/route.ts:82` |
| `/api/admin/support/tickets/[id]` | PATCH | PATCH:auth/role:[sysadmin,admin] |  | `src/app/api/admin/support/tickets/[id]/route.ts:38` |
| `/api/admin/support/tickets` | GET | GET:auth/role:[sysadmin,admin]/rl |  | `src/app/api/admin/support/tickets/route.ts:39` |
| `/api/admin/sustainability/history` | GET | GET:auth/role:[admin,sysadmin] |  | `src/app/api/admin/sustainability/history/route.ts:13` |
| `/api/admin/sustainability` | GET | GET:auth/role:[admin,sysadmin] |  | `src/app/api/admin/sustainability/route.ts:13` |
| `/api/admin/tables` | GET | GET:auth/role:[sysadmin,admin] | GET /api/admin/tablesReturns list of all tables in the database for backup/export UI | `src/app/api/admin/tables/route.ts:34` |
| `/api/admin/test` | GET POST | GET:auth; POST:auth | GET admin/testAuth + ratelimit. Reads via service; returns ok<T> envelope. | `src/app/api/admin/test/route.ts:44` |
| `/api/admin/ueba` | GET POST | GET:auth/role:[sysadmin,admin]; POST:auth/role:[sysadmin,admin] | If concurrent refresh fails (e.g. first run), try standard refresh | `src/app/api/admin/ueba/route.ts:43` |
| `/api/admin/users/[id]/enrollment-code` | POST | POST:auth/role:[admin,sysadmin] | Invalidate any existing active codes for this user and purpose. | `src/app/api/admin/users/[id]/enrollment-code/route.ts:112` |
| `/api/admin/users/[id]/mobile-enrollment` | POST | POST:auth/role:[admin,sysadmin] | 8 chars from an unambiguous alphabet (no O/0/I/1/L) | `src/app/api/admin/users/[id]/mobile-enrollment/route.ts:83` |
| `/api/admin/users/[id]/reset-password` | POST | POST:auth/rl | M3: fetch the target's role first so the target's role-specific | `src/app/api/admin/users/[id]/reset-password/route.ts:147` |
| `/api/admin/users/[id]/roles` | GET POST | GET:auth/role:[admin,sysadmin]; POST:auth/role:[admin,sysadmin] | Wired into admin role-management (admin/sysadmin can grant/revoke these): | `src/app/api/admin/users/[id]/roles/route.ts:103` |
| `/api/admin/users/[id]` | GET PATCH | GET:auth/role:[admin,sysadmin]/rl; PATCH:auth/rl | Never leak credential hashes in admin responses. | `src/app/api/admin/users/[id]/route.ts:336` |
| `/api/admin/users/bulk/commit` | POST | POST:auth/rl | Roles an admin may grant through the admin bulkcommit path.The `user_roles` table lets an admin grant operational roles, but the`users.role` | `src/app/api/admin/users/bulk/commit/route.ts:129` |
| `/api/admin/users/bulk/validate` | POST | POST:auth/rl | POST /api/admin/users/bulk/validateLIVE: called by UserManagementPanel (admin console).(The parallel /api/users/bulk/set is used by CsvBulkI | `src/app/api/admin/users/bulk/validate/route.ts:322` |
| `/api/admin/users/enrollment-codes/[id]` | DELETE | DELETE:auth/role:[admin,sysadmin] | DELETE /api/admin/users/enrollmentcodes/[id]Mark a single enrollment code as used/invalidated immediately. | `src/app/api/admin/users/enrollment-codes/[id]/route.ts:52` |
| `/api/admin/users/enrollment-codes` | GET | GET:auth/role:[admin,sysadmin] | GET /api/admin/users/enrollmentcodesList recently issued enrollment codes joined with their owner.?active=true returns only unused, unexpire | `src/app/api/admin/users/enrollment-codes/route.ts:58` |
| `/api/admin/users` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/users/route.ts:38` |
| `/api/admin/visitors` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/visitors/route.ts:1` |
| `/api/admin/webhooks` | GET POST DELETE PATCH | GET:auth/role:[sysadmin,admin]/rl; POST:auth/role:[sysadmin,admin]/rl; DELETE:auth/role:[sysadmin,admin]/rl; PATCH:auth/role:[sysadmin,admin]/rl |  | `src/app/api/admin/webhooks/route.ts:77` |
| `/api/admin/worker-shifts/monthly` | GET | GET:auth/role:[admin,sysadmin]/rl | GET /api/admin/workershifts/monthlyMonthly rollup of worker shifts: hours, overtime, late count,contractorlevel summary, lastmonth compare.Q | `src/app/api/admin/worker-shifts/monthly/route.ts:185` |
| `/api/admin/workers` | GET POST | GET:auth; POST:auth |  | `src/app/api/admin/workers/route.ts:1` |
| `/api/admin/workflow-configuration` | GET | GET:auth/role:[admin,sysadmin]/rl | GET /api/admin/workflowconfigurationReadonly perpasstype workflow definitions: stages, documentrequirements, approvalflow hints, SLAs and vo | `src/app/api/admin/workflow-configuration/route.ts:99` |
| `/api/admin/workforce/attendance` | GET POST | GET:auth/role:[...ROLES]/rl; POST:auth/role:[...ROLES]/rl | /api/admin/workforce/attendance | `src/app/api/admin/workforce/attendance/route.ts:148` |

### /api/analytics (21 files, 22 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/analytics/advanced` | GET | GET:auth/role:[sysadmin,admin] | Honest summary: computed from the logs we actually have. When there are | `src/app/api/analytics/advanced/route.ts:90` |
| `/api/analytics/campus` | GET | GET:auth/role:[principal,vice_principal,admin,sysadmin,hod,supervisor,oie] | Top-dept breakdown — real counts from the query above, empty when no users. | `src/app/api/analytics/campus/route.ts:174` |
| `/api/analytics/daily-stats` | GET | GET:auth/role:[admin,sysadmin] |  | `src/app/api/analytics/daily-stats/route.ts:4` |
| `/api/analytics/daily` | GET | GET:auth/role:[admin,sysadmin,operator] |  | `src/app/api/analytics/daily/route.ts:76` |
| `/api/analytics/enhanced` | GET | GET:auth/role:[admin,sysadmin]/rl | Hourly distribution | `src/app/api/analytics/enhanced/route.ts:133` |
| `/api/analytics/export` | GET | GET:auth/role:[admin,sysadmin] |  | `src/app/api/analytics/export/route.ts:52` |
| `/api/analytics/occupancy/retrain` | POST | POST:auth/role:[admin,sysadmin]/rl |  | `src/app/api/analytics/occupancy/retrain/route.ts:17` |
| `/api/analytics/occupancy` | GET | GET:auth/role:[admin,sysadmin,operator] |  | `src/app/api/analytics/occupancy/route.ts:3` |
| `/api/analytics/predictions/history` | GET | GET:auth/role:[admin,sysadmin] |  | `src/app/api/analytics/predictions/history/route.ts:21` |
| `/api/analytics/predictions/retrain` | POST | POST:auth/role:[admin,sysadmin] |  | `src/app/api/analytics/predictions/retrain/route.ts:18` |
| `/api/analytics/predictions` | GET | GET:auth |  | `src/app/api/analytics/predictions/route.ts:3` |
| `/api/analytics/reports/[id]` | DELETE | DELETE:auth/role:[sysadmin,admin] |  | `src/app/api/analytics/reports/[id]/route.ts:20` |
| `/api/analytics/reports/[id]/run` | POST | POST:auth/role:[sysadmin,admin] | Fetch the report definition if available | `src/app/api/analytics/reports/[id]/run/route.ts:79` |
| `/api/analytics/reports` | GET POST | GET:auth/role:[sysadmin,admin]; POST:auth/role:[sysadmin,admin] |  | `src/app/api/analytics/reports/route.ts:58` |
| `/api/analytics/sustainability/retrain` | POST | POST:auth/role:[admin,sysadmin]/rl |  | `src/app/api/analytics/sustainability/retrain/route.ts:17` |
| `/api/analytics/sustainability` | GET | GET:auth/role:[admin,sysadmin]/rl | Real production source: sustainability_metrics (non-synthetic rows only). | `src/app/api/analytics/sustainability/route.ts:31` |
| `/api/analytics/traffic/retrain` | POST | POST:auth/role:[admin,sysadmin]/rl |  | `src/app/api/analytics/traffic/retrain/route.ts:17` |
| `/api/analytics/traffic` | GET | GET:auth/role:[admin,sysadmin]/rl | Real production source: gate_exceptions. When there is no real data in | `src/app/api/analytics/traffic/route.ts:31` |
| `/api/analytics/visitors` | GET | GET:auth |  | `src/app/api/analytics/visitors/route.ts:4` |
| `/api/analytics/webhooks/retrain` | POST | POST:auth/role:[admin,sysadmin]/rl |  | `src/app/api/analytics/webhooks/retrain/route.ts:17` |
| `/api/analytics/webhooks` | GET | GET:auth/role:[admin,sysadmin]/rl | Real production source: domain_outbox. When there is no real data in | `src/app/api/analytics/webhooks/route.ts:29` |

### /api/cron (32 files, 32 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/cron/academic-automation` | POST | POST:auth |  | `src/app/api/cron/academic-automation/route.ts:30` |
| `/api/cron/alerts-eval` | POST | POST:auth |  | `src/app/api/cron/alerts-eval/route.ts:81` |
| `/api/cron/assignment-due-reminders` | POST | POST:auth | /api/cron/assignment-due-reminders | `src/app/api/cron/assignment-due-reminders/route.ts:20` |
| `/api/cron/audit-chain` | POST | POST:auth | /api/cron/audit-chain/route.ts | `src/app/api/cron/audit-chain/route.ts:20` |
| `/api/cron/audit-rotate` | POST | POST:auth |  | `src/app/api/cron/audit-rotate/route.ts:15` |
| `/api/cron/birthday-check` | POST | POST:auth | /api/cron/birthday-check/route.ts | `src/app/api/cron/birthday-check/route.ts:14` |
| `/api/cron/class-confirmation-prompts` | POST | POST:auth | /api/cron/class-confirmation-prompts | `src/app/api/cron/class-confirmation-prompts/route.ts:29` |
| `/api/cron/class-issue-aggregation` | POST | POST:auth |  | `src/app/api/cron/class-issue-aggregation/route.ts:21` |
| `/api/cron/class-message-release` | POST | POST:auth | /api/cron/class-message-release/route.ts | `src/app/api/cron/class-message-release/route.ts:19` |
| `/api/cron/class-reminders` | POST | POST:auth | /api/cron/class-reminders | `src/app/api/cron/class-reminders/route.ts:18` |
| `/api/cron/class-review-prompt` | POST | POST:auth | /api/cron/class-review-prompt | `src/app/api/cron/class-review-prompt/route.ts:22` |
| `/api/cron/complaint-sla-sweep` | POST | POST:auth |  | `src/app/api/cron/complaint-sla-sweep/route.ts:8` |
| `/api/cron/complaint-triage` | POST | POST:auth | /api/cron/complaint-triage/route.ts | `src/app/api/cron/complaint-triage/route.ts:48` |
| `/api/cron/dispatch-notifications` | POST | POST:auth | Real Twilio REST send for the cron path — same transport the workerdispatch job (worker/jobs/dispatch_notifications.js) and the web client(s | `src/app/api/cron/dispatch-notifications/route.ts:85` |
| `/api/cron/exam-eligibility-manifest` | POST | POST:auth | /api/cron/exam-eligibility-manifest/route.ts | `src/app/api/cron/exam-eligibility-manifest/route.ts:43` |
| `/api/cron/expire-passes` | POST | POST:auth |  | `src/app/api/cron/expire-passes/route.ts:7` |
| `/api/cron/face-time-reconcile` | GET | GET:auth | GET /api/cron/facetimereconcile — 1minute sweep.Reevaluates active facetime ledger rows against the catalogfacetime policy and flags ON_CAMP | `src/app/api/cron/face-time-reconcile/route.ts:14` |
| `/api/cron/faculty-review` | POST | POST:auth | /api/cron/faculty-review/route.ts | `src/app/api/cron/faculty-review/route.ts:22` |
| `/api/cron/gate-reconcile` | POST | POST:auth | /api/cron/gate-reconcile/route.ts | `src/app/api/cron/gate-reconcile/route.ts:19` |
| `/api/cron/leave-chain` | POST | POST:auth | /api/cron/leave-chain/route.ts | `src/app/api/cron/leave-chain/route.ts:20` |
| `/api/cron/mess-event-tokens` | POST | POST:auth | POST /api/cron/messeventtokensFor special events whose interest deadline has passed and whose servingwindow has started (or will start withi | `src/app/api/cron/mess-event-tokens/route.ts:14` |
| `/api/cron/mess-finalize` | POST | POST:auth | POST /api/cron/messfinalizeFinds active mess days whose selection window has closed (window_closes_at+ 5 minutes) and locks tokens:1. Sets t | `src/app/api/cron/mess-finalize/route.ts:32` |
| `/api/cron/mess-no-show-check` | POST | POST:auth | POST /api/cron/messnoshowcheckFor today's meal day, flags students who declared will_be_present = TRUEbut have no mess_meal_served row. Logs | `src/app/api/cron/mess-no-show-check/route.ts:11` |
| `/api/cron/mess-reconcile` | POST | POST:auth | /api/cron/mess-reconcile/route.ts | `src/app/api/cron/mess-reconcile/route.ts:14` |
| `/api/cron/mess-reminder` | POST | POST:auth | POST /api/cron/messreminderFinds eligible hostellers without a selection for active mess days whosewindow is open, and logs a REMINDER notif | `src/app/api/cron/mess-reminder/route.ts:11` |
| `/api/cron/mess-review-digest` | POST | POST:auth |  | `src/app/api/cron/mess-review-digest/route.ts:11` |
| `/api/cron/mess-review-retention` | POST | POST:auth |  | `src/app/api/cron/mess-review-retention/route.ts:11` |
| `/api/cron/mess-token-cleanup` | POST | POST:auth |  | `src/app/api/cron/mess-token-cleanup/route.ts:7` |
| `/api/cron/register-open` | POST | POST:auth | /api/cron/register-open/route.ts | `src/app/api/cron/register-open/route.ts:17` |
| `/api/cron/reports` | GET | GET:auth | GET /api/cron/reports — Cron runner for scheduled report generation | `src/app/api/cron/reports/route.ts:10` |
| `/api/cron/silence-ticker` | GET | GET:auth |  | `src/app/api/cron/silence-ticker/route.ts:5` |
| `/api/cron/sla-breach` | POST | POST:auth |  | `src/app/api/cron/sla-breach/route.ts:7` |

### /api/student (36 files, 45 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/student/academic-plan` | GET POST | GET:auth/role:[student]/rl; POST:auth/role:[student]/rl | GET /api/student/academicplan — this student's active academic plan.POST /api/student/academicplan — upsert (one active plan per student+sem | `src/app/api/student/academic-plan/route.ts:62` |
| `/api/student/assignments` | GET | GET:auth | /api/student/assignments | `src/app/api/student/assignments/route.ts:74` |
| `/api/student/attendance-calendar` | GET | GET:auth/role:[student,parent,guardian]/rl | GET /api/student/attendancecalendarThin readonly endpoint returning the student's attendance_records rowsfor the current month (Asia/Kolkata | `src/app/api/student/attendance-calendar/route.ts:137` |
| `/api/student/attendance/condonation` | GET POST | GET:auth/role:[student]/rl; POST:auth/role:[student]/rl | /api/student/attendance/condonationGET — the student's own most recent condonation application (if any).POST — submit a new condonation appl | `src/app/api/student/attendance/condonation/route.ts:123` |
| `/api/student/attendance/dispute` | POST | POST:auth/role:[student]/rl | POST /api/student/attendance/disputeRaise an attendance dispute ("I was present" / "mark was wrong").Studenttier only. Creates a row in atte | `src/app/api/student/attendance/dispute/route.ts:52` |
| `/api/student/attendance/live` | GET POST | GET:auth/role:[student]/rl; POST:auth/role:[student]/rl | Studentfacing live attendance.GET /api/student/attendance/live→ { open, recent, pendingCount, unreadResults }open : live sessions the studen | `src/app/api/student/attendance/live/route.ts:60` |
| `/api/student/attendance/overview` | GET | GET:auth/role:[student]/rl | GET /api/student/attendance/overviewRich attendance overview: current period + previous period + 30day dailyseries + next classes (from clas | `src/app/api/student/attendance/overview/route.ts:244` |
| `/api/student/attendance` | GET | GET:auth/role:[student]/rl | GET /api/student/attendanceStudent's attendance with period selector, persubject breakdown,disputes, next schedule, and lastmonth comparison | `src/app/api/student/attendance/route.ts:210` |
| `/api/student/attendance/threshold` | GET | GET:auth/role:[student]/rl | GET /api/student/attendance/thresholdJJRagnostic, configdriven attendance verdict. Reads the threshold +condonation floor from config_exam_e | `src/app/api/student/attendance/threshold/route.ts:74` |
| `/api/student/capabilities` | GET | GET:auth/role:[student]/rl | Student capabilities + quick metrics for the caller's own record.Security (STUS2 fix): this previously returned hardcoded demo data andignor | `src/app/api/student/capabilities/route.ts:64` |
| `/api/student/curfew-acknowledge` | POST | POST:auth/role:[student]/rl | POST /api/student/curfew-acknowledge — a student acknowledges a curfew | `src/app/api/student/curfew-acknowledge/route.ts:61` |
| `/api/student/dashboard` | GET | GET:auth/role:[student] | Every loader is individually nulltolerant: a missing row (e.g. nostudent_details, no curfew score yet, no movement log) must never take thew | `src/app/api/student/dashboard/route.ts:234` |
| `/api/student/emergency-alert` | POST | POST:auth/rl |  | `src/app/api/student/emergency-alert/route.ts:74` |
| `/api/student/facility-feedback` | GET POST | GET:auth/role:[student]/rl; POST:auth/role:[student]/rl | POST /api/student/facilityfeedback — submit a facility rating + comment.GET /api/student/facilityfeedback — list this student's own feedback | `src/app/api/student/facility-feedback/route.ts:55` |
| `/api/student/fees` | GET POST | GET:auth/role:[student,parent,guardian,admin,sysadmin]/rl; POST:auth/role:[student,admin,sysadmin]/rl | /api/student/fees/route.ts | `src/app/api/student/fees/route.ts:79` |
| `/api/student/guardian-link` | GET POST | GET:auth; POST:auth/rl |  | `src/app/api/student/guardian-link/route.ts:97` |
| `/api/student/guardian` | GET | GET:auth |  | `src/app/api/student/guardian/route.ts:24` |
| `/api/student/insights` | GET | GET:auth/role:[student,admin,sysadmin]/rl | GET /api/student/insightsAcademic Command Center aggregate. One authenticated call returns thestudent's own, real academic signals:• attenda | `src/app/api/student/insights/route.ts:777` |
| `/api/student/library` | GET | GET:auth/role:[student,admin,sysadmin]/rl | /api/student/library/route.ts | `src/app/api/student/library/route.ts:37` |
| `/api/student/marks` | GET | GET:auth/role:[student,parent,guardian,hod,admin,sysadmin]/rl | /api/student/marks/route.ts | `src/app/api/student/marks/route.ts:134` |
| `/api/student/me/class` | GET | GET:auth |  | `src/app/api/student/me/class/route.ts:39` |
| `/api/student/meal-opt-out/[id]` | DELETE | DELETE:auth |  | `src/app/api/student/meal-opt-out/[id]/route.ts:48` |
| `/api/student/meal-opt-out` | GET POST | GET:auth; POST:auth/rl |  | `src/app/api/student/meal-opt-out/route.ts:117` |
| `/api/student/mentor` | GET | GET:auth/role:[student]/rl | GET /api/student/mentor | `src/app/api/student/mentor/route.ts:98` |
| `/api/student/mess-bill` | GET | GET:auth |  | `src/app/api/student/mess-bill/route.ts:44` |
| `/api/student/next-exam` | GET | GET:auth | GET /api/student/next-exam — next upcoming exam from the admin-managed | `src/app/api/student/next-exam/route.ts:18` |
| `/api/student/parent-visits` | GET POST | GET:auth/role:[student]/rl; POST:auth/role:[student]/rl | GET /api/student/parentvisits — list this student's parentvisit bookings.POST /api/student/parentvisits — request a new visit slot.Backed by | `src/app/api/student/parent-visits/route.ts:62` |
| `/api/student/registration` | GET POST | GET:auth/role:[student]; POST:auth/role:[student] | Idempotency: deterministic key so a re-submission is a no-op, not a | `src/app/api/student/registration/route.ts:172` |
| `/api/student/registration/upload` | POST | POST:auth/role:[student]/rl |  | `src/app/api/student/registration/upload/route.ts:169` |
| `/api/student/scholarships` | GET | GET:auth/role:[student,parent,guardian,admin,sysadmin]/rl | /api/student/scholarships/route.ts | `src/app/api/student/scholarships/route.ts:30` |
| `/api/student/security-presence` | POST | POST:auth/role:[student] | Find nearest active guard within radius (Haversine approx) | `src/app/api/student/security-presence/route.ts:40` |
| `/api/student/session-distribution` | GET | GET:auth/role:[student]/rl |  | `src/app/api/student/session-distribution/route.ts:184` |
| `/api/student/session-overview` | GET | GET:auth/role:[student]/rl |  | `src/app/api/student/session-overview/route.ts:158` |
| `/api/student/state` | GET | GET:auth/role:[student,admin,sysadmin]/rl | GET /api/student/state — the single, zerohardcoding state endpoint for thecatalogdriven Student OS. One call returns everything the student  | `src/app/api/student/state/route.ts:339` |
| `/api/student/subject-detail` | GET | GET:auth/role:[student]/rl |  | `src/app/api/student/subject-detail/route.ts:168` |
| `/api/student/timetable` | GET | GET:auth | /api/student/timetable | `src/app/api/student/timetable/route.ts:116` |

### /api/faculty (31 files, 38 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/faculty/assignments` | GET POST | GET:auth/role:[faculty,student,hod,admin,sysadmin]/rl; POST:auth/role:[faculty] | /api/faculty/assignments/route.ts | `src/app/api/faculty/assignments/route.ts:66` |
| `/api/faculty/attendance/amend` | POST | POST:auth/role:[faculty,hod,admin,sysadmin]/rl | POST /api/faculty/attendance/amend — postlock register amendment(selfhealing). Commits a periodcredit amendment on a LOCKED register,recalcu | `src/app/api/faculty/attendance/amend/route.ts:157` |
| `/api/faculty/attendance/confirm` | POST | POST:auth/role:[faculty,hod,principal,vice_principal,admin,sysadmin] | /api/faculty/attendance/confirm | `src/app/api/faculty/attendance/confirm/route.ts:141` |
| `/api/faculty/attendance/export` | GET | GET:auth/role:[faculty,hod,deputy_warden,oie,exam_superintendent,vice_principal,principal,admin,sysadmin,supervisor,dean] | GET /api/faculty/attendance/export/csv — self-scoped CSV export for faculty. | `src/app/api/faculty/attendance/export/route.ts:206` |
| `/api/faculty/attendance/lock` | POST | POST:auth/role:[faculty,hod,admin,sysadmin]/rl | POST /api/faculty/attendance/lock — seal a fortnightly register.Body: { classId, periodLabel, periodStart, periodEnd, totalPeriods, midTermB | `src/app/api/faculty/attendance/lock/route.ts:96` |
| `/api/faculty/attendance/roster/[studentId]` | PATCH | PATCH:auth |  | `src/app/api/faculty/attendance/roster/[studentId]/route.ts:100` |
| `/api/faculty/attendance/roster` | GET | GET:auth/role:[faculty,hod,admin,sysadmin]/rl | GET /api/faculty/attendance/rosterPerclass roster with perstudent attendance, period selector,lastmonth delta, dispute queue, and upcoming c | `src/app/api/faculty/attendance/roster/route.ts:194` |
| `/api/faculty/attendance` | GET | GET:auth/role:[admin,sysadmin,hod,faculty,staff,principal] | Fallback to anon client if service role key is not available | `src/app/api/faculty/attendance/route.ts:346` |
| `/api/faculty/attendance/session` | GET POST | GET:auth/role:[faculty,hod,admin,sysadmin]/rl; POST:auth/role:[faculty,hod,admin,sysadmin]/rl | Persist a closed session's roster to `attendance_records`.The live session store is inmemory by design, but a finalised session isan attenda | `src/app/api/faculty/attendance/session/route.ts:280` |
| `/api/faculty/attendance/student-disputes` | GET | GET:auth/rl | GET /api/faculty/attendance/studentdisputesDisputes raised by a specific student (attendance_disputes).Facultyscoped: the caller must be ass | `src/app/api/faculty/attendance/student-disputes/route.ts:71` |
| `/api/faculty/attendance/take` | POST | POST:auth | /api/faculty/attendance/take — POST bulk-record today's attendance for a class. | `src/app/api/faculty/attendance/take/route.ts:129` |
| `/api/faculty/attendance/upcoming` | GET | GET:auth/role:[faculty,staff,hod,principal,vice_principal,admin,sysadmin]/rl |  | `src/app/api/faculty/attendance/upcoming/route.ts:334` |
| `/api/faculty/bridge/reply` | POST | POST:auth/role:[faculty,hod,admin,sysadmin]/rl | POST /api/faculty/bridge/reply — publish an official answer to a clusteredKnowledge Gap Card and/or resolve a privatevault dispute.Body: {cl | `src/app/api/faculty/bridge/reply/route.ts:177` |
| `/api/faculty/class/[id]` | GET POST | GET:auth/rl; POST:auth/rl | GET /api/faculty/class/[id] — read class schedule detailsPOST /api/faculty/class/[id] — adjust class times OR cancel classBody for adjust:{  | `src/app/api/faculty/class/[id]/route.ts:200` |
| `/api/faculty/evaluations/save` | POST | POST:auth/role:[faculty,hod,admin,sysadmin]/rl | POST /api/faculty/evaluations/save — persist CIE marks against thecatalog evaluation_schema.Body: { classId, examType: "INTERNAL"\|"EXTERNAL" | `src/app/api/faculty/evaluations/save/route.ts:133` |
| `/api/faculty/forms/submit` | POST | POST:auth/role:[faculty,hod,admin,sysadmin]/rl | POST /api/faculty/forms/submit — compiletimevalidated faculty form.Body: { formKey, values }formKey is one of the catalog form registry (att | `src/app/api/faculty/forms/submit/route.ts:121` |
| `/api/faculty/internal-exam/propose` | GET POST | GET:auth/role:[faculty,hod,admin,sysadmin]/rl; POST:auth/role:[faculty] | /api/faculty/internal-exam/propose | `src/app/api/faculty/internal-exam/propose/route.ts:102` |
| `/api/faculty/marks/correct` | POST | POST:auth/role:[addl_controller_academic,admin,sysadmin]/rl | /api/faculty/marks/correct/route.ts | `src/app/api/faculty/marks/correct/route.ts:47` |
| `/api/faculty/marks` | GET POST | GET:auth/role:[faculty,hod,admin,sysadmin]/rl; POST:auth/role:[faculty] | /api/faculty/marks/route.ts | `src/app/api/faculty/marks/route.ts:120` |
| `/api/faculty/marks/submit` | POST | POST:auth/role:[faculty,hod]/rl | /api/faculty/marks/submit/route.ts | `src/app/api/faculty/marks/submit/route.ts:48` |
| `/api/faculty/materials` | GET POST | GET:auth/role:[faculty,student,parent,guardian,hod,admin,sysadmin]/rl; POST:auth/role:[faculty] | /api/faculty/materials/route.ts | `src/app/api/faculty/materials/route.ts:72` |
| `/api/faculty/mentees/act` | POST | POST:auth/role:[faculty,hod,admin,sysadmin]/rl | POST /api/faculty/mentees/act — mentor actions (approve/return/append note).Body: { menteeId, action: "APPROVE" \| "RETURN" \| "NOTE", note? } | `src/app/api/faculty/mentees/act/route.ts:77` |
| `/api/faculty/mentees` | GET | GET:auth/role:[faculty,hod,admin,sysadmin]/rl | /api/faculty/mentees/route.ts | `src/app/api/faculty/mentees/route.ts:47` |
| `/api/faculty/my-class/[id]` | GET | GET:auth/role:[faculty]/rl | Contract: src/contracts/classes.ts  (faculty scope) | `src/app/api/faculty/my-class/[id]/route.ts:275` |
| `/api/faculty/my-classes` | GET | GET:auth/role:[faculty]/rl | Contract: src/contracts/classes.ts  (faculty scope) | `src/app/api/faculty/my-classes/route.ts:165` |
| `/api/faculty/profile` | GET | GET:auth/role:[faculty,admin,sysadmin] | GET /api/faculty/profile — the selffacing faculty profile BFF.One call returns everything a faculty sees on /faculty/profile:identity (from  | `src/app/api/faculty/profile/route.ts:264` |
| `/api/faculty/registrations/advise` | POST | POST:auth/role:[faculty,hod,admin,sysadmin]/rl |  | `src/app/api/faculty/registrations/advise/route.ts:92` |
| `/api/faculty` | GET | GET:auth/role:[admin,sysadmin,hod,faculty,staff]/rl | GET /api/faculty — list all faculty members (id, name, role, department,employee_details) for admin/sysadmin roster & assignment pickers.Mir | `src/app/api/faculty/route.ts:40` |
| `/api/faculty/state/gatekeeper` | GET | GET:auth/role:[faculty,hod,admin,sysadmin]/rl | GET /api/faculty/state — Stage1 Gatekeeper state for the faculty shell.Extends the existing /api/faculty/state surface with: register locks( | `src/app/api/faculty/state/gatekeeper/route.ts:303` |
| `/api/faculty/state` | GET | GET:auth/role:[faculty,hod,admin,sysadmin,principal]/rl | GET /api/faculty/state — the single, zerohardcoding state endpoint for thecatalogdriven Faculty OS hub. One call returns everything the facu | `src/app/api/faculty/state/route.ts:358` |
| `/api/faculty/study-materials` | GET POST | GET:auth/role:[student,faculty,hod,dean,principal,admin,sysadmin]/rl; POST:auth/role:[faculty,hod,admin,sysadmin]/rl | /api/faculty/study-materials | `src/app/api/faculty/study-materials/route.ts:122` |

### /api/principal (40 files, 43 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/principal/attention/[id]/resolve` | POST | POST:auth | PR-12 — /api/principal/attention/:id/resolve | `src/app/api/principal/attention/[id]/resolve/route.ts:24` |
| `/api/principal/attention` | GET POST | GET:auth; POST:auth |  | `src/app/api/principal/attention/route.ts:167` |
| `/api/principal/audit` | GET | GET:auth/role:[principal,sysadmin]/rl | Fetch audit logs relevant to principal-level oversight: anything a | `src/app/api/principal/audit/route.ts:34` |
| `/api/principal/catch-up` | GET | GET:auth/role:[principal,admin,sysadmin]/rl | GET /api/principal/catchup — what has happened since your last visit.Returns:approvalsCleared: count of PENDING → APPROVED/REJECTED in the l | `src/app/api/principal/catch-up/route.ts:103` |
| `/api/principal/class-attendance` | GET | GET:auth/role:[principal,admin,sysadmin,hod]/rl | /api/principal/class-attendance?classId=<uuid>&date=<YYYY-MM-DD> | `src/app/api/principal/class-attendance/route.ts:101` |
| `/api/principal/contents` | GET POST | GET:auth; POST:auth | Fetch announcements, circulars, notifications or documents as institutional contents | `src/app/api/principal/contents/route.ts:3` |
| `/api/principal/csvvalidationpreview` | GET | GET:auth |  | `src/app/api/principal/csvvalidationpreview/route.ts:1` |
| `/api/principal/dashboard` | GET | GET:auth/role:[principal,vice_principal,admin,sysadmin] | Counts by state | `src/app/api/principal/dashboard/route.ts:214` |
| `/api/principal/decisions` | GET | GET:auth | PR-12 — /api/principal/decisions (the decision ledger, PR-06) | `src/app/api/principal/decisions/route.ts:32` |
| `/api/principal/delegations` | GET POST | GET:auth/role:[principal,admin,sysadmin]/rl; POST:auth/role:[principal,admin,sysadmin]/rl | Delegationofauthority endpoint for the principal role.GET /api/principal/delegations?status=ACTIVE — list delegations where thecaller is the | `src/app/api/principal/delegations/route.ts:196` |
| `/api/principal/digest` | GET | GET:auth/role:[principal,vice_principal,admin,sysadmin]/rl | GET /api/principal/digest?range=weekWeekly digest for the principal's command center: approvals landed,delegations active, average decision  | `src/app/api/principal/digest/route.ts:66` |
| `/api/principal/emergency` | GET | GET:auth | PR-12 — /api/principal/emergency (current state + latest commands, PR-10) | `src/app/api/principal/emergency/route.ts:25` |
| `/api/principal/escalations/[id]/resolve` | POST | POST:auth | PR-12 — /api/principal/escalations/:id/resolve | `src/app/api/principal/escalations/[id]/resolve/route.ts:31` |
| `/api/principal/escalations` | GET | GET:auth | PR-12 — /api/principal/escalations (GET open escalations, PR-05) | `src/app/api/principal/escalations/route.ts:36` |
| `/api/principal/harness` | POST | POST:auth/role:[principal,sysadmin,admin,vice_principal] | POST /api/principal/harness — the 6 live DevHarness mutations for thePrincipal dashboard. Each one writes a REAL row (reversible) so the UI' | `src/app/api/principal/harness/route.ts:243` |
| `/api/principal/healthdashboard` | GET | GET:auth |  | `src/app/api/principal/healthdashboard/route.ts:1` |
| `/api/principal/inbound/[flagId]/respond` | POST | POST:auth/role:[principal,admin,sysadmin] |  | `src/app/api/principal/inbound/[flagId]/respond/route.ts:87` |
| `/api/principal/inbound` | GET | GET:auth/role:[principal,admin,sysadmin] |  | `src/app/api/principal/inbound/route.ts:52` |
| `/api/principal/inbox/review` | GET | GET:auth/role:[principal,admin,sysadmin]/rl | GET /api/principal/inbox/reviewMonthly review of principal decisions: count, approval rate, avg resolutiontime, and lastmonth delta. Readonl | `src/app/api/principal/inbox/review/route.ts:109` |
| `/api/principal/minicountpills` | GET | GET:auth |  | `src/app/api/principal/minicountpills/route.ts:1` |
| `/api/principal/minidotcluster` | GET | GET:auth |  | `src/app/api/principal/minidotcluster/route.ts:1` |
| `/api/principal/minidriftpill` | GET | GET:auth |  | `src/app/api/principal/minidriftpill/route.ts:1` |
| `/api/principal/minigauge` | GET | GET:auth |  | `src/app/api/principal/minigauge/route.ts:1` |
| `/api/principal/miniheatstrip` | GET | GET:auth |  | `src/app/api/principal/miniheatstrip/route.ts:1` |
| `/api/principal/miniseveritychips` | GET | GET:auth |  | `src/app/api/principal/miniseveritychips/route.ts:1` |
| `/api/principal/minisparkline` | GET | GET:auth |  | `src/app/api/principal/minisparkline/route.ts:1` |
| `/api/principal/ministackedbar` | GET | GET:auth |  | `src/app/api/principal/ministackedbar/route.ts:1` |
| `/api/principal/operations` | GET | GET:auth/role:[principal,admin,sysadmin]/rl |  | `src/app/api/principal/operations/route.ts:145` |
| `/api/principal/policy/lint-and-dryrun` | POST | POST:auth/role:[principal,admin,sysadmin] | POST /api/principal/policy/lintanddryrunThe mandatory gate: no policy draft can move DRAFT → ACTIVE until (a) thePolicy Linter passes (zero  | `src/app/api/principal/policy/lint-and-dryrun/route.ts:185` |
| `/api/principal/policy/publish-or-rollback` | POST | POST:auth/role:[principal,admin,sysadmin,vice_principal] | POST /api/principal/policy/publishorrollbackThe publish / rollback primitive. Publishing a `DRY_RUN_VERIFIED` policy to`ACTIVE` and a 1click | `src/app/api/principal/policy/publish-or-rollback/route.ts:184` |
| `/api/principal/quorum/sign` | POST | POST:auth/role:[principal,admin,sysadmin] | POST /api/principal/quorum/signThe twoperson quorum signoff. Used for DEBARRED edits, midsemesterretroactive overrides, governance_matrix ed | `src/app/api/principal/quorum/sign/route.ts:87` |
| `/api/principal/retention` | GET | GET:auth/role:[principal,vice_principal,admin,sysadmin] | approximate — could be enriched later | `src/app/api/principal/retention/route.ts:72` |
| `/api/principal/role-activity` | GET | GET:auth | Active users per role from users table | `src/app/api/principal/role-activity/route.ts:14` |
| `/api/principal/role-context` | GET | GET:auth/role:[principal,admin,sysadmin] | /api/principal/role-context | `src/app/api/principal/role-context/route.ts:132` |
| `/api/principal/rollover/execute` | POST | POST:auth/role:[principal,admin] | POST /api/principal/rollover/executeThe 1Click Annual Rollover Wizard execution. Runs AFTER a DryRun +Principal signoff (StepUpModal). LiveD | `src/app/api/principal/rollover/execute/route.ts:73` |
| `/api/principal/sla-heatmap` | GET | GET:auth/role:[principal,admin,sysadmin]/rl | GET /api/principal/slaheatmap — SLA compliance heatmap by stage.Returns:cells: array of { stage, total, withinSla, breached, rate }byWorkflo | `src/app/api/principal/sla-heatmap/route.ts:67` |
| `/api/principal/state` | GET | GET:auth/role:[principal,admin,sysadmin,vice_principal] | GET /api/principal/state — the single, zerohardcoding state endpoint for thePrincipal (Data Owner / CAC Chair) dashboard. One call returns e | `src/app/api/principal/state/route.ts:704` |
| `/api/principal/student-overview/matrix` | GET | GET:auth |  | `src/app/api/principal/student-overview/matrix/route.ts:6` |
| `/api/principal/student-overview` | GET | GET:auth |  | `src/app/api/principal/student-overview/route.ts:7` |
| `/api/principal/week-digest` | GET | GET:auth/role:[principal,admin,sysadmin]/rl | GET /api/principal/weekdigest — summary of campus activity for the last 7 days.Returns:totalPending: pending ticketstotalApproved: approvals | `src/app/api/principal/week-digest/route.ts:85` |

### /api/hod (22 files, 25 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/hod/attendance/performance` | GET | GET:auth/role:[hod,dean,principal,vice_principal,supervisor,admin,sysadmin] | /api/hod/attendance/performance | `src/app/api/hod/attendance/performance/route.ts:124` |
| `/api/hod/class/[id]/set-cr` | POST | POST:auth/role:[hod,dean,admin,sysadmin] |  | `src/app/api/hod/class/[id]/set-cr/route.ts:25` |
| `/api/hod/classes/[id]/attendance` | GET | GET:auth/role:[hod,dean,principal,vice_principal,supervisor,admin,sysadmin] | /api/hod/classes/[id]/attendance | `src/app/api/hod/classes/[id]/attendance/route.ts:184` |
| `/api/hod/contents` | GET POST | GET:auth; POST:auth | @ts-nocheck | `src/app/api/hod/contents/route.ts:4` |
| `/api/hod/dashboard` | GET | GET:auth/role:[hod,principal,admin,sysadmin] | Approval counts for this department | `src/app/api/hod/dashboard/route.ts:340` |
| `/api/hod/exam-review` | GET POST | GET:auth/role:[hod,controller_examinations,admin,sysadmin]/rl; POST:auth/role:[hod,controller_examinations,admin,sysadmin] | /api/hod/exam-review/route.ts | `src/app/api/hod/exam-review/route.ts:70` |
| `/api/hod/faculty/[id]/classes` | GET | GET:auth/role:[hod,admin,sysadmin,principal,vice_principal] | /api/hod/faculty/[id]/classes | `src/app/api/hod/faculty/[id]/classes/route.ts:108` |
| `/api/hod/faculty` | GET | GET:auth/role:[admin,sysadmin,faculty,hod,staff]/rl | Force strict scoping to caller's department | `src/app/api/hod/faculty/route.ts:47` |
| `/api/hod/flexible-class/[id]` | PATCH | PATCH:auth/role:[hod,principal,admin,sysadmin,vice_principal,dean]/rl | /api/hod/flexible-class/[id]/route.ts | `src/app/api/hod/flexible-class/[id]/route.ts:98` |
| `/api/hod/os/approvals/1click` | POST | POST:auth/role:[hod,principal,admin,sysadmin]/rl | POST /api/hod/os/approvals/1click — approve a routine faculty request.Only the governancematrix actions that list 'hod' with a single approv | `src/app/api/hod/os/approvals/1click/route.ts:73` |
| `/api/hod/os/bridge/escalate-oie` | POST | POST:auth/role:[hod,principal,admin,sysadmin]/rl | POST /api/hod/os/bridge/escalateoie — formally escalate an unresolvedacademic / exam thread to OIE / Exam Branch (protected topbrass path).T | `src/app/api/hod/os/bridge/escalate-oie/route.ts:65` |
| `/api/hod/os/bridge/reply` | POST | POST:auth/role:[hod,principal,admin,sysadmin]/rl | POST /api/hod/os/bridge/reply — publish a constrainttagged HOD reply.The reply is stamped `[JJR23 · CSE · HOD Official]` (regulation + dept  | `src/app/api/hod/os/bridge/reply/route.ts:128` |
| `/api/hod/os/circular/recall` | POST | POST:auth/role:[hod,principal,admin,sysadmin]/rl | POST /api/hod/os/circular/recall — recall a published department circular.Stamps SUPERSEDED on the circular (operational_announcements.state | `src/app/api/hod/os/circular/recall/route.ts:68` |
| `/api/hod/os/courses/action` | POST | POST:auth/role:[hod,principal,admin,sysadmin]/rl | POST /api/hod/os/courses/action — transactional courseoffering actions.Executes SPLIT_SECTION / REALLOCATE_DROPPED_COURSE / COUNTERSIGN_REGI | `src/app/api/hod/os/courses/action/route.ts:219` |
| `/api/hod/os/forms/submit` | POST | POST:auth/role:[hod,principal,admin,sysadmin]/rl | POST /api/hod/os/forms/submit — schemadriven HOD form submission.Validates the payload against the catalog's `hodFormSchemas[formKey]`JSON S | `src/app/api/hod/os/forms/submit/route.ts:88` |
| `/api/hod/os/state` | GET | GET:auth/role:[hod,principal,admin,sysadmin]/rl | GET /api/hod/os/state — the single, zerohardcoding state endpoint for thecatalogdriven HOD OS hub. One call returns everything the HOD shell | `src/app/api/hod/os/state/route.ts:760` |
| `/api/hod/pulse` | GET | GET:auth/role:[hod,faculty,principal,admin,sysadmin] |  | `src/app/api/hod/pulse/route.ts:71` |
| `/api/hod/registrations/approve` | POST | POST:auth/role:[hod,principal,admin,sysadmin]/rl |  | `src/app/api/hod/registrations/approve/route.ts:92` |
| `/api/hod/retention` | GET | GET:auth/role:[hod,principal,admin,sysadmin] |  | `src/app/api/hod/retention/route.ts:82` |
| `/api/hod/schedule` | GET POST | GET:auth/role:[hod,faculty,admin,sysadmin]; POST:auth/role:[hod,admin,sysadmin] | 0=Sun | `src/app/api/hod/schedule/route.ts:169` |
| `/api/hod/students/attendance` | GET | GET:auth/role:[hod,dean,principal,vice_principal,supervisor,admin,sysadmin] | /api/hod/students/attendance | `src/app/api/hod/students/attendance/route.ts:176` |
| `/api/hod/workforce` | GET | GET:auth/role:[hod,admin,sysadmin,principal,vice_principal]/rl | GET /api/hod/workforce | `src/app/api/hod/workforce/route.ts:117` |

### /api/mess (68 files, 84 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/mess/analytics` | GET | GET:auth/rl | No active mess day: return a graceful empty payload instead of a | `src/app/api/mess/analytics/route.ts:132` |
| `/api/mess/arrivals` | GET POST | GET:auth/rl; POST:auth/rl | Bulk no-show flag: POST { dayId, flagNoShow: true } | `src/app/api/mess/arrivals/route.ts:160` |
| `/api/mess/attendance` | GET | GET:auth/rl | GET /api/mess/attendance?dayId=<uuid>Meal attendance for the Mess Incharge: pergenderblock declared vsconfirmed attendance, with a perstuden | `src/app/api/mess/attendance/route.ts:146` |
| `/api/mess/bills` | GET | GET:auth/role:[mess_incharge,admin,sysadmin]/rl | /api/mess/bills/route.ts | `src/app/api/mess/bills/route.ts:37` |
| `/api/mess/consumption` | GET | GET:auth/rl | GET /api/mess/consumption?days=14Consumption report for the Mess Incharge: permessday serving totals,by primary item, by serving method, and | `src/app/api/mess/consumption/route.ts:82` |
| `/api/mess/days/[id]` | DELETE PATCH | DELETE:auth/rl; PATCH:auth/rl |  | `src/app/api/mess/days/[id]/route.ts:116` |
| `/api/mess/days` | GET POST | GET:auth/rl; POST:auth/rl |  | `src/app/api/mess/days/route.ts:111` |
| `/api/mess/default` | GET PUT | GET:auth/role:[student]/rl; PUT:auth/role:[student]/rl | Sub items (if any) must be valid catalog entries. | `src/app/api/mess/default/route.ts:87` |
| `/api/mess/events/[id]/token/[tokenId]/regenerate-code` | POST | POST:auth |  | `src/app/api/mess/events/[id]/token/[tokenId]/regenerate-code/route.ts:52` |
| `/api/mess/events/[id]/token/[tokenId]/unlock` | POST | POST:auth |  | `src/app/api/mess/events/[id]/token/[tokenId]/unlock/route.ts:49` |
| `/api/mess/events/[id]/tokens` | GET | GET:auth |  | `src/app/api/mess/events/[id]/tokens/route.ts:45` |
| `/api/mess/history` | GET | GET:auth/role:[student]/rl | Group into per-day entries. | `src/app/api/mess/history/route.ts:75` |
| `/api/mess/interest-polls/[id]/close` | POST | POST:auth/role:[mess_incharge,admin,sysadmin] |  | `src/app/api/mess/interest-polls/[id]/close/route.ts:34` |
| `/api/mess/interest-polls/[id]/result` | GET | GET:auth/role:[mess_incharge,hostel_manager,admin,sysadmin] |  | `src/app/api/mess/interest-polls/[id]/result/route.ts:15` |
| `/api/mess/interest-polls/[id]/vote` | POST | POST:auth/role:[student,staff,admin,sysadmin] |  | `src/app/api/mess/interest-polls/[id]/vote/route.ts:40` |
| `/api/mess/interest-polls` | GET POST | GET:auth/role:[student,staff,mess_incharge,hostel_manager,admin,sysadmin]; POST:auth/role:[mess_incharge,admin,sysadmin] |  | `src/app/api/mess/interest-polls/route.ts:75` |
| `/api/mess/inventory` | GET | GET:auth/rl | GET /api/mess/inventoryActive menuitem catalog stock state for the Mess Incharge:every active mess_menu_item with its global availability, p | `src/app/api/mess/inventory/route.ts:50` |
| `/api/mess/issues` | GET POST | GET:auth/rl; POST:auth/rl | GET /api/mess/issuesMess issues / exception feed for the Mess Incharge: the latestmess_notifications_log events (noshow flags, token revokes | `src/app/api/mess/issues/route.ts:91` |
| `/api/mess/live` | GET | GET:auth/role:[mess_incharge,hostel_manager,caretaker,admin,sysadmin] | Caretaker is strictly block-scoped; a shared scan link (?block=) can also | `src/app/api/mess/live/route.ts:116` |
| `/api/mess/meal-counts` | GET | GET:auth/rl | GET /api/mess/mealcounts?dayId=<uuid>Daily meal counts for the Mess Incharge: total preferences declared(will_be_present), confirmed serving | `src/app/api/mess/meal-counts/route.ts:92` |
| `/api/mess/meal-tokens/[mealDayId]` | GET | GET:auth |  | `src/app/api/mess/meal-tokens/[mealDayId]/route.ts:41` |
| `/api/mess/menu-items/[id]/interest-poll/results` | GET | GET:auth | GET /api/mess/menu-items/[id]/interest-poll/results — aggregate vote counts | `src/app/api/mess/menu-items/[id]/interest-poll/results/route.ts:52` |
| `/api/mess/menu-items/[id]/interest-poll` | POST | POST:auth | POST /api/mess/menu-items/[id]/interest-poll — open an interest poll for a | `src/app/api/mess/menu-items/[id]/interest-poll/route.ts:65` |
| `/api/mess/menu-items/[id]/interest` | POST | POST:auth | POST /api/mess/menu-items/[id]/interest — a resident/staff casts a vote on | `src/app/api/mess/menu-items/[id]/interest/route.ts:41` |
| `/api/mess/menu-items/[id]` | DELETE PATCH | DELETE:auth/rl; PATCH:auth/rl |  | `src/app/api/mess/menu-items/[id]/route.ts:109` |
| `/api/mess/menu-items` | GET POST | GET:auth/rl; POST:auth/rl |  | `src/app/api/mess/menu-items/route.ts:105` |
| `/api/mess/menu/[id]/publish` | POST | POST:auth |  | `src/app/api/mess/menu/[id]/publish/route.ts:70` |
| `/api/mess/menu/catalog` | GET | GET:auth | GET /api/mess/menu/catalog — the mess_menu_items catalog (dish codes/labels) | `src/app/api/mess/menu/catalog/route.ts:14` |
| `/api/mess/menu` | GET | GET:auth/role:[student,admin,sysadmin,mess_incharge]/rl | Determine which student types the items apply to: for students, scope by | `src/app/api/mess/menu/route.ts:82` |
| `/api/mess/menus/[id]/items` | POST | POST:auth | POST /api/mess/menus/[id]/items — schedule a catalog dish into a weekly | `src/app/api/mess/menus/[id]/items/route.ts:65` |
| `/api/mess/menus` | GET | GET:auth | GET /api/mess/menus?week_start=YYYY-MM-DD — read a weekly menu (mess_menus + | `src/app/api/mess/menus/route.ts:51` |
| `/api/mess/my-qr` | GET | GET:auth/role:[student,staff,admin,sysadmin] | GET /api/mess/myqr?session_id=Returns the student's rotating 30s TOTP QR for the active (or requested) meal session. | `src/app/api/mess/my-qr/route.ts:75` |
| `/api/mess/my-token` | GET | GET:auth |  | `src/app/api/mess/my-token/route.ts:87` |
| `/api/mess/operational-requests` | GET POST | GET:auth/rl; POST:auth/rl | GET /api/mess/operationalrequestsMess operational requests queue for the Mess Incharge: operationalrequests (supply, equipment, staffing, et | `src/app/api/mess/operational-requests/route.ts:108` |
| `/api/mess/preference` | GET POST | GET:auth/role:[student,admin,sysadmin]/rl; POST:auth/role:[student,admin,sysadmin]/rl |  | `src/app/api/mess/preference/route.ts:207` |
| `/api/mess/reconcile` | GET POST | GET:auth/role:[mess_incharge,admin,sysadmin]/rl; POST:auth/role:[mess_incharge,chief_warden,admin,sysadmin] | /api/mess/reconcile/route.ts | `src/app/api/mess/reconcile/route.ts:92` |
| `/api/mess/register` | POST | POST:auth | POST /api/mess/registerStudent registers for a mess day BEFORE their token becomes scannable.A caretaker can call this on the student's beha | `src/app/api/mess/register/route.ts:122` |
| `/api/mess/reviews/[id]/reply` | POST | POST:auth |  | `src/app/api/mess/reviews/[id]/reply/route.ts:61` |
| `/api/mess/reviews/[id]` | DELETE PATCH | DELETE:auth; PATCH:auth |  | `src/app/api/mess/reviews/[id]/route.ts:120` |
| `/api/mess/reviews/aggregate` | GET | GET:auth | GET /api/mess/reviews/aggregateMonthly / lastmonth / overall review aggregation for mess incharge + admin dashboards.Query params:period — " | `src/app/api/mess/reviews/aggregate/route.ts:166` |
| `/api/mess/reviews/export` | GET | GET:auth |  | `src/app/api/mess/reviews/export/route.ts:54` |
| `/api/mess/reviews` | GET POST | GET:auth; POST:auth | Review data is retained for 7 days (see cron retention + staff window). | `src/app/api/mess/reviews/route.ts:189` |
| `/api/mess/reviews/summary` | GET | GET:auth | R9: anonymity is enforced at the API layer. The mess-incharge dashboard keeps | `src/app/api/mess/reviews/summary/route.ts:93` |
| `/api/mess/reviews/today` | GET | GET:auth |  | `src/app/api/mess/reviews/today/route.ts:65` |
| `/api/mess/reviews/trends` | GET | GET:auth |  | `src/app/api/mess/reviews/trends/route.ts:42` |
| `/api/mess/revoke` | POST | POST:auth/rl | Log one notification event per revoked token. | `src/app/api/mess/revoke/route.ts:64` |
| `/api/mess/serve` | POST | POST:auth/role:[operator,mess_incharge,admin,sysadmin]/rl | CASconsume a mess meal token.The single UPDATE ... WHERE used_at IS NULL ... RETURNING is the race guard:two concurrent scans of the same to | `src/app/api/mess/serve/route.ts:197` |
| `/api/mess/special-events/[id]/interests/counts` | GET | GET:auth |  | `src/app/api/mess/special-events/[id]/interests/counts/route.ts:61` |
| `/api/mess/special-events/[id]/interests` | POST | POST:auth/rl |  | `src/app/api/mess/special-events/[id]/interests/route.ts:72` |
| `/api/mess/special-events/[id]` | PATCH | PATCH:auth | Only allow item replacement before the announcement goes live and if | `src/app/api/mess/special-events/[id]/route.ts:110` |
| `/api/mess/special-events/[id]/token/audit` | GET | GET:auth |  | `src/app/api/mess/special-events/[id]/token/audit/route.ts:50` |
| `/api/mess/special-events/[id]/token/revoke` | POST | POST:auth/rl |  | `src/app/api/mess/special-events/[id]/token/revoke/route.ts:44` |
| `/api/mess/special-events/[id]/token` | GET | GET:auth | Hostel-only gate — the most important security check for the token flow. | `src/app/api/mess/special-events/[id]/token/route.ts:128` |
| `/api/mess/special-events/[id]/token/verify` | POST | POST:auth/rl | Verify succeeded; if caller wants to consume, do it atomically. | `src/app/api/mess/special-events/[id]/token/verify/route.ts:85` |
| `/api/mess/special-events` | GET POST | GET:auth; POST:auth | computed on the client via canIssueToken() | `src/app/api/mess/special-events/route.ts:269` |
| `/api/mess/special-items/[id]/close` | POST | POST:auth/role:[mess_incharge,admin,sysadmin] |  | `src/app/api/mess/special-items/[id]/close/route.ts:34` |
| `/api/mess/special-items` | GET POST | GET:auth/role:[mess_incharge,caretaker,hostel_manager,admin,sysadmin]; POST:auth/role:[mess_incharge,admin,sysadmin] |  | `src/app/api/mess/special-items/route.ts:74` |
| `/api/mess/token/[code]/regenerate` | POST | POST:auth |  | `src/app/api/mess/token/[code]/regenerate/route.ts:45` |
| `/api/mess/token/[code]/revoke` | POST | POST:auth |  | `src/app/api/mess/token/[code]/revoke/route.ts:46` |
| `/api/mess/token/[code]` | GET | GET:auth/rl | /api/mess/token/:code -> last segment | `src/app/api/mess/token/[code]/route.ts:74` |
| `/api/mess/token/[code]/send-sms` | POST | POST:auth/rl |  | `src/app/api/mess/token/[code]/send-sms/route.ts:110` |
| `/api/mess/token/bulk-revoke` | POST | POST:auth |  | `src/app/api/mess/token/bulk-revoke/route.ts:42` |
| `/api/mess/token/verify` | GET | GET:auth |  | `src/app/api/mess/token/verify/route.ts:89` |
| `/api/mess/tokens/[block]` | GET | GET:auth/rl | GET /api/mess/tokens/[block]?dayId=<uuid>Standalone perhostelblock tokenconsumption overview. Every token recordis linked to its student's r | `src/app/api/mess/tokens/[block]/route.ts:164` |
| `/api/mess/tokens/anomaly` | GET | GET:auth/role:[mess_incharge,admin,sysadmin]/rl | /api/mess/tokens/anomaly/route.ts | `src/app/api/mess/tokens/anomaly/route.ts:33` |
| `/api/mess/tokens/id` | GET | GET:auth |  | `src/app/api/mess/tokens/id/route.ts:39` |
| `/api/mess/tokens/redeem` | POST | POST:auth |  | `src/app/api/mess/tokens/redeem/route.ts:79` |
| `/api/mess/violations` | GET POST | GET:auth/role:[mess_incharge,caretaker,deputy_warden,hostel_manager,principal,admin,sysadmin]; POST:auth/role:[mess_incharge,caretaker,deputy_warden,hostel_manager,admin,sysadmin] |  | `src/app/api/mess/violations/route.ts:37` |

### /api/chat (15 files, 19 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/chat/announcements/dispatch` | POST | POST:auth/role:[...SENDER_ROLES] |  | `src/app/api/chat/announcements/dispatch/route.ts:95` |
| `/api/chat/announcements/prepare` | POST | POST:auth/role:[...SENDER_ROLES] |  | `src/app/api/chat/announcements/prepare/route.ts:46` |
| `/api/chat/capabilities` | GET | GET:auth/role:[...ALL_ROLES] |  | `src/app/api/chat/capabilities/route.ts:25` |
| `/api/chat/doubts/[doubtId]/reply` | POST | POST:auth/role:[...AUTHORITY_ROLES] |  | `src/app/api/chat/doubts/[doubtId]/reply/route.ts:96` |
| `/api/chat/doubts/[doubtId]/route` | POST | POST:auth/role:[...ALL_CHAT_ROLES] |  | `src/app/api/chat/doubts/[doubtId]/route/route.ts:96` |
| `/api/chat/groups/[groupId]/doubts` | GET POST | GET:auth/role:[...ALL_CHAT_ROLES]; POST:auth/role:[...ALL_CHAT_ROLES] |  | `src/app/api/chat/groups/[groupId]/doubts/route.ts:122` |
| `/api/chat/groups/[groupId]/messages` | GET POST | GET:auth/role:[...ALL_CHAT_ROLES]; POST:auth/role:[...ALL_CHAT_ROLES] | Knowledge Gap clustering. When the bot/agent cannot verify a class question(matchType === 'none' or a deterministic fallback), log an absten | `src/app/api/chat/groups/[groupId]/messages/route.ts:440` |
| `/api/chat/groups/[groupId]/settings` | PATCH | PATCH:auth/role:[...ALL_CHAT_ROLES] |  | `src/app/api/chat/groups/[groupId]/settings/route.ts:75` |
| `/api/chat/groups/[groupId]/stream` | GET | GET:auth/role:[student,faculty,staff,hod,oie,admin,sysadmin,supervisor,exam_superintendent,vice_principal,principal] | GET /api/chat/groups/[groupId]/stream — realtime group chat SSE.Browser EventSource cannot set Authorization, so this route reads theBFF's o | `src/app/api/chat/groups/[groupId]/stream/route.ts:144` |
| `/api/chat/groups` | GET POST | GET:auth/role:[...ALL_CHAT_ROLES]; POST:auth/role:[...ALL_CHAT_ROLES] |  | `src/app/api/chat/groups/route.ts:111` |
| `/api/chat/knowledge` | GET POST | GET:auth/role:[...ALL_CHAT_ROLES]; POST:auth/role:[...ALL_CHAT_ROLES] | ?gaps=1 → open Knowledge Gap Cards (clustered @bot/@agent abstentions) | `src/app/api/chat/knowledge/route.ts:135` |
| `/api/chat/messages/[messageId]/noted` | POST | POST:auth/role:[...ALL_CHAT_ROLES] | Sync with campus_feed_receipts when linked to a circular | `src/app/api/chat/messages/[messageId]/noted/route.ts:87` |
| `/api/chat/messages/[messageId]/reactions` | POST | POST:auth/role:[student,faculty,hod,admin,sysadmin,supervisor,oie,exam_superintendent,vice_principal,principal] | POST /api/chat/messages/[messageId]/reactions { emoji }Unlimited, WhatsAppstyle reactions. Toggle semantics: inserting the(message_id, user_ | `src/app/api/chat/messages/[messageId]/reactions/route.ts:97` |
| `/api/chat/messages/[messageId]/recall` | POST | POST:auth/role:[...RECALL_ROLES] |  | `src/app/api/chat/messages/[messageId]/recall/route.ts:82` |
| `/api/chat/messages/[messageId]/redact` | POST | POST:auth/role:[...ALL_CHAT_ROLES] |  | `src/app/api/chat/messages/[messageId]/redact/route.ts:75` |

### /api/campus (20 files, 23 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/campus/achievements` | GET | GET:auth/rl | GET /api/campus/achievementsThe user's earned achievements (real rows from user_achievements,joined to achievement_definitions) plus the cur | `src/app/api/campus/achievements/route.ts:81` |
| `/api/campus/assistant` | POST | POST:auth/role:[sysadmin,admin,operator,faculty,student,parent,principal,staff,supervisor,guardian,worker]/rl | POST /api/campus/assistantDeterministic, readonly, permissionbound campus assistant.Accepts a plainlanguage `question`, matches it against a | `src/app/api/campus/assistant/route.ts:161` |
| `/api/campus/communities/[id]/join` | POST | POST:auth/role:[...READ_ROLES]/rl | POST /api/campus/communities/[id]/joinJoin a community as a plain 'member'. Idempotent — rejoining anexisting membership returns success wit | `src/app/api/campus/communities/[id]/join/route.ts:96` |
| `/api/campus/communities/[id]/leave` | POST | POST:auth/role:[...READ_ROLES]/rl | POST /api/campus/communities/[id]/leaveLeave a community (drops the membership row). Members may always leave.A moderator/admin of the commu | `src/app/api/campus/communities/[id]/leave/route.ts:105` |
| `/api/campus/communities/[id]/moderate` | POST | POST:auth/role:[admin,sysadmin,faculty,student]/rl | POST /api/campus/communities/[id]/moderateBody: { postId, action: "approve" \| "hide" \| "unhide" }Only moderators/admins of the community (or | `src/app/api/campus/communities/[id]/moderate/route.ts:102` |
| `/api/campus/communities/[id]/posts` | GET POST | GET:auth/role:[...READ_ROLES]/rl; POST:auth/role:[...READ_ROLES]/rl | /api/campus/communities/[id]/postsGET — posts for the community. Status filter via ?status=pending\|approved\|hidden\|all. Visibility is enforc | `src/app/api/campus/communities/[id]/posts/route.ts:274` |
| `/api/campus/communities/[id]/report` | POST | POST:auth/role:[...READ_ROLES]/rl | POST /api/campus/communities/[id]/reportBody: { postId, reason }Any member of the community may report a post. Upserts intocommunity_reports | `src/app/api/campus/communities/[id]/report/route.ts:151` |
| `/api/campus/communities/[id]` | GET | GET:auth/role:[...READ_ROLES]/rl | GET /api/campus/communities/[id]One community: its metadata, membership count, the caller's ownmembership state, and the latest approved pos | `src/app/api/campus/communities/[id]/route.ts:125` |
| `/api/campus/communities` | GET POST | GET:auth/role:[...READ_ROLES]/rl; POST:auth/role:[admin,sysadmin]/rl | /api/campus/communitiesGET — list all communities with member counts; includes the caller's ownmembership flag per community. Open to any au | `src/app/api/campus/communities/route.ts:247` |
| `/api/campus/events/[id]/attend` | POST | POST:auth/role:[...ATTEND_ROLES]/rl | POST /api/campus/events/[id]/attendMarks an event registration as attended. Body may include`{ registrationId? }`; when omitted the caller's | `src/app/api/campus/events/[id]/attend/route.ts:137` |
| `/api/campus/events/[id]/feedback` | POST | POST:auth/role:[student,guardian,parent,admin,sysadmin]/rl | /api/campus/events/[id]/feedback/route.ts | `src/app/api/campus/events/[id]/feedback/route.ts:65` |
| `/api/campus/events/[id]/register` | POST | POST:auth/rl | Atomic insert with subquery capacity check to eliminate TOCTOU race conditions | `src/app/api/campus/events/[id]/register/route.ts:136` |
| `/api/campus/events/[id]` | GET | GET:auth/rl | /api/campus/events/[id] | `src/app/api/campus/events/[id]/route.ts:104` |
| `/api/campus/events/me/registrations` | GET | GET:auth/role:[student,guardian,parent,admin]/rl | /api/campus/events/me/registrations/route.ts | `src/app/api/campus/events/me/registrations/route.ts:38` |
| `/api/campus/events` | GET | GET:auth/rl | GET /api/campus/eventsUpcoming published public campus events with live registration countsand the caller's own registration state (idempote | `src/app/api/campus/events/route.ts:80` |
| `/api/campus/feed` | GET | GET:auth/rl | GET /api/campus/feed?filter=all\|announcements\|events\|followedMerged campus feed: official announcements + campus events, each withpublisher  | `src/app/api/campus/feed/route.ts:212` |
| `/api/campus/goals/[id]/complete` | POST | POST:auth/rl | POST /api/campus/goals/[id]/completeMarks the user's own goal as completed. Ownership is enforced:only the goal's creator can complete it. I | `src/app/api/campus/goals/[id]/complete/route.ts:98` |
| `/api/campus/goals` | GET POST | GET:auth/rl; POST:auth/rl | GET /api/campus/goals — the user's own personal goals + progress. | `src/app/api/campus/goals/route.ts:92` |
| `/api/campus/me` | GET | GET:auth/rl | GET /api/campus/meThe authenticated user's personalized campus snapshot:identity, pending permission requests, upcoming events, completedtas | `src/app/api/campus/me/route.ts:156` |
| `/api/campus/recap` | GET | GET:auth/rl | GET /api/campus/recapA semester recap for the caller: completed events, earnedachievements, and completed goals. Deliberately excludes anyse | `src/app/api/campus/recap/route.ts:109` |

### /api/integrations (9 files, 12 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/integrations/[id]` | DELETE PATCH | DELETE:auth/role:[sysadmin,admin]; PATCH:auth/role:[sysadmin,admin] | ── DELETE: remove an integration config (cascades logs) ───────────────────── | `src/app/api/integrations/[id]/route.ts:60` |
| `/api/integrations/[id]/sync` | POST | POST:auth/role:[sysadmin,admin] | RLS write discipline: integration_configs/integration_logs are RLS; write through withTransaction. | `src/app/api/integrations/[id]/sync/route.ts:64` |
| `/api/integrations/lms/attendance` | POST | POST:auth/role:[admin,sysadmin,operator] |  | `src/app/api/integrations/lms/attendance/route.ts:14` |
| `/api/integrations/lms/configure` | POST | POST:auth/role:[admin,sysadmin] |  | `src/app/api/integrations/lms/configure/route.ts:14` |
| `/api/integrations/lms/status` | GET | GET:auth/role:[admin,sysadmin] |  | `src/app/api/integrations/lms/status/route.ts:13` |
| `/api/integrations/lms/sync` | POST | POST:auth/role:[admin,sysadmin] |  | `src/app/api/integrations/lms/sync/route.ts:17` |
| `/api/integrations/logs` | GET | GET:auth/role:[sysadmin,admin] |  | `src/app/api/integrations/logs/route.ts:23` |
| `/api/integrations` | GET POST PUT | GET:auth/role:[sysadmin,admin]; POST:auth/role:[sysadmin,admin]; PUT:auth/role:[sysadmin,admin] | Return empty configuration list when table is empty or unpopulated | `src/app/api/integrations/route.ts:80` |
| `/api/integrations/test` | POST | POST:auth/role:[sysadmin,admin] |  | `src/app/api/integrations/test/route.ts:24` |

### /api/health (2 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/health/public` | GET | GET:auth | GET /api/health/public — the single cached aggregator that powers the entireunauthenticated ORCHESTRATED. homepage. Zero PII, zero raw UUIDs | `src/app/api/health/public/route.ts:89` |
| `/api/health` | GET | GET:auth | Public health endpoint.Returns exactly one field: `status`. This is what external uptimemonitors, Cloudflare health checks, and the dockerco | `src/app/api/health/route.ts:29` |

### /api/dev (1 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/dev/contact` | GET POST | GET:auth/role:[sysadmin,admin]; POST:auth | /api/dev/contactPOST (any authenticated user): send a direct message to the developer.Message + the sender's identity (name, role, email, us | `src/app/api/dev/contact/route.ts:206` |

### /api/docs (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/docs` | GET | GET:auth/role:sysadmin | unpkg.com/swagger-ui-dist@4/swagger-ui.css" /> | `src/app/api/docs/route.ts:68` |

### /api/academic (4 files, 9 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/academic/catalogs` | GET POST PATCH | GET:auth/role:[student,faculty,hod,dean,oie,vice_principal,principal,admin,sysadmin]; POST:auth/role:[admin,sysadmin,principal,oie]; PATCH:auth/role:[admin,sysadmin,principal,oie] |  | `src/app/api/academic/catalogs/route.ts:107` |
| `/api/academic/deadlines` | GET POST PATCH | GET:auth/role:[student,faculty,staff,hod,dean,oie,vice_principal,principal,admin,sysadmin]; POST:auth/role:[hod,dean,oie,vice_principal,principal,admin,sysadmin]; PATCH:auth/role:[hod,dean,oie,vice_principal,principal,admin,sysadmin] |  | `src/app/api/academic/deadlines/route.ts:76` |
| `/api/academic/promote` | POST | POST:auth/role:[oie,principal,admin,sysadmin] |  | `src/app/api/academic/promote/route.ts:78` |
| `/api/academic/students/[id]/history` | GET POST | GET:auth/role:[faculty,hod,dean,oie,vice_principal,principal,admin,sysadmin]; POST:auth/role:[hod,dean,oie,vice_principal,principal,admin,sysadmin] |  | `src/app/api/academic/students/[id]/history/route.ts:56` |

### /api/academic-automation (1 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/academic-automation` | GET POST | GET:auth; POST:auth |  | `src/app/api/academic-automation/route.ts:147` |

### /api/academic-status (2 files, 4 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/academic-status/pending` | GET POST | GET:auth/rl; POST:auth | /api/academic-status/pending/route.ts | `src/app/api/academic-status/pending/route.ts:131` |
| `/api/academic-status` | GET POST | GET:auth/role:[hod,admin,sysadmin]/rl; POST:auth/role:[hod,dean,principal,vice_principal,chief_warden,admin,sysadmin]/rl |  | `src/app/api/academic-status/route.ts:289` |

### /api/access-requests (2 files, 3 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/access-requests/[id]/decide` | POST | POST:auth/role:[admin,sysadmin,principal] |  | `src/app/api/access-requests/[id]/decide/route.ts:36` |
| `/api/access-requests` | GET POST | GET:auth/role:[student,faculty,staff,operator,worker,hod,supervisor,principal,admin,sysadmin]; POST:auth/role:[student,faculty,staff,operator,worker,hod,supervisor,principal,admin,sysadmin] |  | `src/app/api/access-requests/route.ts:44` |

### /api/achievements (5 files, 5 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/achievements/[id]/share` | POST | POST:auth/role:[student,admin,sysadmin] |  | `src/app/api/achievements/[id]/share/route.ts:23` |
| `/api/achievements/award` | POST | POST:auth/role:[faculty,hod,dean,principal,admin,sysadmin] |  | `src/app/api/achievements/award/route.ts:29` |
| `/api/achievements/me` | GET | GET:auth/role:[student,admin,sysadmin] |  | `src/app/api/achievements/me/route.ts:17` |
| `/api/achievements/share/[token]` | GET | GET:auth/role:[student,faculty,hod,dean,principal,admin,sysadmin] |  | `src/app/api/achievements/share/[token]/route.ts:13` |
| `/api/achievements/templates` | GET | GET:auth/role:[student,faculty,hod,dean,principal,admin,sysadmin] |  | `src/app/api/achievements/templates/route.ts:8` |

### /api/actions (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/actions` | POST | POST:auth |  | `src/app/api/actions/route.ts:87` |

### /api/activity (5 files, 5 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/activity/authority-add` | POST | POST:auth/role:[hod,faculty,deputy_warden,dean,admin,sysadmin] |  | `src/app/api/activity/authority-add/route.ts:30` |
| `/api/activity/me/[id]/read` | POST | POST:auth/role:[student,admin,sysadmin] |  | `src/app/api/activity/me/[id]/read/route.ts:16` |
| `/api/activity/me/archive` | POST | POST:auth/role:[student,admin,sysadmin] |  | `src/app/api/activity/me/archive/route.ts:18` |
| `/api/activity/me` | GET | GET:auth/role:[student,admin,sysadmin] |  | `src/app/api/activity/me/route.ts:15` |
| `/api/activity/me/summary` | GET | GET:auth/role:[student,admin,sysadmin] |  | `src/app/api/activity/me/summary/route.ts:11` |

### /api/agent (3 files, 3 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/agent/circular-workflow` | POST | POST:auth/role:[...UNIVERSAL_ROLES,...COMMITTEE_VIEWS] |  | `src/app/api/agent/circular-workflow/route.ts:340` |
| `/api/agent/llm-circuit` | GET | GET:auth/rl | GET /api/agent/llmcircuit — exposes the LLM circuitbreaker state.The Authority Bridge UI uses this to show "Fastlookup mode" when thecircuit | `src/app/api/agent/llm-circuit/route.ts:24` |
| `/api/agent/vision` | POST | POST:auth |  | `src/app/api/agent/vision/route.ts:20` |

### /api/ai (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/ai/documents` | POST | POST:auth/role:[ROLES.STUDENT,ROLES.FACULTY,ROLES.ADMIN,ROLES.SYSADMIN,ROLES.PRINCIPAL,] | POST /api/ai/documentsBody: { base64: string; schemaFields?: string[]; metadata?: Record<string,unknown> }base64: the PDF file contentsschem | `src/app/api/ai/documents/route.ts:101` |

### /api/alerts (3 files, 4 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/alerts/[id]` | GET PATCH | GET:auth/role:[admin,sysadmin,supervisor,principal,vice_principal,dean,hod]/rl; PATCH:auth/role:[admin,sysadmin,principal]/rl | GET /api/alerts/[id]Single alert for the detail page at /alerts/[id]. Applies the sametier/role visibility gates as the list route so a call | `src/app/api/alerts/[id]/route.ts:137` |
| `/api/alerts/assign` | POST | POST:auth/role:[sysadmin,admin,supervisor,principal]/rl | 1.16 — alerts are operational-response work: only approver-tier roles may be | `src/app/api/alerts/assign/route.ts:98` |
| `/api/alerts` | GET | GET:auth/role:[admin,sysadmin,supervisor,principal,vice_principal,dean,hod]/rl | Resolve the caller's effective tier from the trusted auth context.Multirole users get the highest tier among their roles so they seethe most | `src/app/api/alerts/route.ts:85` |

### /api/announcements (4 files, 5 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/announcements/[id]/dismiss` | POST | POST:auth/role:[sysadmin,admin,operator,faculty,student,parent,principal,staff] |  | `src/app/api/announcements/[id]/dismiss/route.ts:32` |
| `/api/announcements/[id]/follow` | GET POST | GET:auth; POST:auth |  | `src/app/api/announcements/[id]/follow/route.ts:53` |
| `/api/announcements/[id]` | DELETE | DELETE:auth |  | `src/app/api/announcements/[id]/route.ts:35` |
| `/api/announcements/active` | GET | GET:auth/role:[sysadmin,admin,operator,faculty,student,parent,principal,staff] | Merged announcement + campusfeed items endpoint.Returns a unified, newestfirst list of active items from both:1. public.announcements — clas | `src/app/api/announcements/active/route.ts:128` |

### /api/anomalies (2 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/anomalies/[id]/action` | POST | POST:auth | POST /api/anomalies/[id]/action — closedloop anomaly action.Body: { action: "RESOLVE" \| "AUTO_HEAL" \| "FORWARD" \| "DISMISS", note?, forwardT | `src/app/api/anomalies/[id]/action/route.ts:72` |
| `/api/anomalies` | GET | GET:auth | GET /api/anomalies — open anomaly queue.Scope: ADMIN/PRINCIPAL/SUPERVISOR see all; VP/HOD see their escalationtargets; OPERATOR/WARKER see o | `src/app/api/anomalies/route.ts:48` |

### /api/anti-ragging (3 files, 3 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/anti-ragging/cases/[id]` | PATCH | PATCH:auth |  | `src/app/api/anti-ragging/cases/[id]/route.ts:55` |
| `/api/anti-ragging/cases` | GET | GET:auth |  | `src/app/api/anti-ragging/cases/route.ts:45` |
| `/api/anti-ragging/report` | POST | POST:auth/rl |  | `src/app/api/anti-ragging/report/route.ts:109` |

### /api/approver (2 files, 3 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/approver/academics-department` | GET PATCH | GET:auth/rl; PATCH:auth/rl |  | `src/app/api/approver/academics-department/route.ts:178` |
| `/api/approver/decision-history` | GET | GET:auth/rl | GET /api/approver/decisionhistoryCrossentity decision history for the approver consoles.Sources the caller's decisions from permission_reque | `src/app/api/approver/decision-history/route.ts:119` |

### /api/assignments (5 files, 6 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/assignments/[assignmentId]/bulk-grade` | POST | POST:auth | /api/assignments/[assignmentId]/bulk-grade | `src/app/api/assignments/[assignmentId]/bulk-grade/route.ts:80` |
| `/api/assignments/[assignmentId]/confirm-complete` | POST | POST:auth | /api/assignments/[assignmentId]/confirm-complete | `src/app/api/assignments/[assignmentId]/confirm-complete/route.ts:80` |
| `/api/assignments/[assignmentId]/grade/[studentId]` | PATCH | PATCH:auth | /api/assignments/[assignmentId]/grade/[studentId] | `src/app/api/assignments/[assignmentId]/grade/[studentId]/route.ts:76` |
| `/api/assignments/[assignmentId]/submit` | POST | POST:auth | /api/assignments/[assignmentId]/submit | `src/app/api/assignments/[assignmentId]/submit/route.ts:59` |
| `/api/assignments` | GET POST | GET:auth; POST:auth | /api/assignments | `src/app/api/assignments/route.ts:105` |

### /api/attachments (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/attachments/storage-status` | GET | GET:auth |  | `src/app/api/attachments/storage-status/route.ts:16` |

### /api/attendance (2 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/attendance/condonation/[id]` | POST | POST:auth/role:[hod,principal,admin,sysadmin]/rl | /api/attendance/condonation/[id] | `src/app/api/attendance/condonation/[id]/route.ts:93` |
| `/api/attendance/hierarchy` | GET | GET:auth | GET /api/attendance/hierarchyUnified attendance across the entire institutional hierarchy:staff · faculty · students · security/workersAggre | `src/app/api/attendance/hierarchy/route.ts:287` |

### /api/attendance_records (1 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/attendance_records` | GET POST | GET:auth/role:[admin,sysadmin,operator,faculty,principal,supervisor]/rl; POST:auth/role:[admin,sysadmin] | RLS write discipline: movement_logs is an RLS table — all writes must | `src/app/api/attendance_records/route.ts:75` |

### /api/attention (2 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/attention/queue` | GET | GET:auth/rl | For admin / sysadmin: pending principalstage permission requests. | `src/app/api/attention/queue/route.ts:668` |
| `/api/attention/timeline` | GET | GET:auth/role:[...ALL_ROLES]/rl |  | `src/app/api/attention/timeline/route.ts:240` |

### /api/audit (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/audit/photo-capture` | POST | POST:auth/role:[operator,admin,sysadmin] | POST /api/audit/photocaptureIssue issue385: log that the operator captured a photo for visual verificationat the gate. The photo itself is n | `src/app/api/audit/photo-capture/route.ts:51` |

### /api/bot (5 files, 6 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/bot/chat` | POST | POST:auth/rl | Batch I5: LLM kill switch. When a sysadmin sets auto_llm_enabled=FALSE | `src/app/api/bot/chat/route.ts:234` |
| `/api/bot/feedback` | POST | POST:auth | Security posture (audit F1–F4): withMutationGuard bakes in the canonical | `src/app/api/bot/feedback/route.ts:30` |
| `/api/bot/session/current` | GET | GET:auth/role:[...TIER.APP]/rl | GET /api/bot/session/current — rehydrate the caller's live bot conversation.Returns the most recent conversation (if any) with its newest me | `src/app/api/bot/session/current/route.ts:126` |
| `/api/bot/telegram-sync` | GET POST | GET:auth/role:[sysadmin]/rl; POST:auth/role:[sysadmin]/rl |  | `src/app/api/bot/telegram-sync/route.ts:403` |
| `/api/bot/telegram-verify` | POST | POST:auth |  | `src/app/api/bot/telegram-verify/route.ts:8` |

### /api/brand (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/brand/logo` | GET | GET:auth | /api/brand/logo — serves the canonical UCEJ crest as a highres,alphachannel PNG from a dedicated endpoint (the physical/server logo).Public, | `src/app/api/brand/logo/route.ts:31` |

### /api/calendar (2 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/calendar/me` | GET | GET:auth/role:[student,faculty,hod,admin,sysadmin] |  | `src/app/api/calendar/me/route.ts:14` |
| `/api/calendar/today` | GET | GET:auth | GET /api/calendar/today — returns whether today is a holiday or working day. | `src/app/api/calendar/today/route.ts:17` |

### /api/campus-boundary (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/campus-boundary` | GET | GET:auth | Fallback: serve a minimal valid boundary | `src/app/api/campus-boundary/route.ts:10` |

### /api/campus-extra (8 files, 16 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/campus-extra/analytics` | GET | GET:auth/rl | GET /api/campusextra/analytics?date_range=7d\|30d&department=<id>&hostel=<id>&gate=<id>Rolespecific analytics with interactive filters (date  | `src/app/api/campus-extra/analytics/route.ts:185` |
| `/api/campus-extra/calendar` | GET POST | GET:auth/rl; POST:auth/rl | GET /api/campusextra/calendar?month=202610&categories=examination,eventPOST /api/campusextra/calendar?follow=<category>&reminder=<bool>Unifi | `src/app/api/campus-extra/calendar/route.ts:207` |
| `/api/campus-extra/feedback` | GET POST | GET:auth/rl; POST:auth/rl | GET /api/campusextra/feedback?status=submittedPOST /api/campusextra/feedbackReport and track issues with a visible lifecycle:Submitted → Ack | `src/app/api/campus-extra/feedback/route.ts:168` |
| `/api/campus-extra/handover` | GET POST | GET:auth/rl; POST:auth/rl | GET /api/campusextra/handover?to_role=operatorPOST /api/campusextra/handoverAt shift end, an operator/supervisor generates a structured hand | `src/app/api/campus-extra/handover/route.ts:187` |
| `/api/campus-extra/knowledge` | GET POST | GET:auth/rl; POST:auth/rl | GET /api/campusextra/knowledge?category=hostel&search=examPOST /api/campusextra/knowledge?doc_id=<id>&reason=<text>Searchable, categorized k | `src/app/api/campus-extra/knowledge/route.ts:156` |
| `/api/campus-extra/portfolio` | GET | GET:auth/rl | GET /api/campusextra/portfolioA record of verified contributions (volunteering, workshops, projects,club responsibilities, authorized work a | `src/app/api/campus-extra/portfolio/route.ts:173` |
| `/api/campus-extra/saved-views` | GET POST DELETE | GET:auth/rl; POST:auth/rl; DELETE:auth/rl |  | `src/app/api/campus-extra/saved-views/route.ts:148` |
| `/api/campus-extra/task-drafts` | GET POST DELETE | GET:auth/rl; POST:auth/rl; DELETE:auth/rl | GET /api/campusextra/taskdraftsPOST /api/campusextra/taskdraftsDELETE /api/campusextra/taskdrafts?draft_id=<id>Save and resume inprogress ta | `src/app/api/campus-extra/task-drafts/route.ts:191` |

### /api/campus-feed (6 files, 6 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/campus-feed/[id]/dismiss` | POST | POST:auth/role:[student,staff,faculty,hod,dean,principal,admin,sysadmin] |  | `src/app/api/campus-feed/[id]/dismiss/route.ts:16` |
| `/api/campus-feed/[id]/seen` | POST | POST:auth/role:[student,staff,faculty,hod,dean,principal,admin,sysadmin] |  | `src/app/api/campus-feed/[id]/seen/route.ts:16` |
| `/api/campus-feed/drafts/[id]/publish` | POST | POST:auth/role:[admin,principal,hod,dean,sysadmin] |  | `src/app/api/campus-feed/drafts/[id]/publish/route.ts:42` |
| `/api/campus-feed/ingest-pdf` | POST | POST:auth/role:[admin,principal,hod,dean,sysadmin] |  | `src/app/api/campus-feed/ingest-pdf/route.ts:29` |
| `/api/campus-feed/me` | GET | GET:auth/role:[student,staff,faculty,hod,dean,principal,admin,sysadmin] |  | `src/app/api/campus-feed/me/route.ts:12` |
| `/api/campus-feed/me/summary` | GET | GET:auth/role:[student,staff,faculty,hod,dean,principal,admin,sysadmin] |  | `src/app/api/campus-feed/me/summary/route.ts:9` |

### /api/caretaker (7 files, 8 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/caretaker/maintenance` | GET | GET:auth/role:[...ROLES]/rl |  | `src/app/api/caretaker/maintenance/route.ts:137` |
| `/api/caretaker/mess/check-on` | POST | POST:auth/role:[caretaker,hostel_manager,admin,sysadmin] |  | `src/app/api/caretaker/mess/check-on/route.ts:50` |
| `/api/caretaker/mess/presence` | GET POST | GET:auth/role:[caretaker,hostel_manager,admin,sysadmin]; POST:auth/role:[caretaker,hostel_manager,admin,sysadmin] | /api/caretaker/mess/presence | `src/app/api/caretaker/mess/presence/route.ts:134` |
| `/api/caretaker/mess/report` | POST | POST:auth/role:[caretaker,hostel_manager,admin,sysadmin] |  | `src/app/api/caretaker/mess/report/route.ts:54` |
| `/api/caretaker/mess` | GET | GET:auth/role:[caretaker,hostel_manager,admin,sysadmin] | GET /api/caretaker/mess?block_id=&session_id=Blockscoped lens for caretaker: 403 if block_id != caretaker's assigned block. | `src/app/api/caretaker/mess/route.ts:94` |
| `/api/caretaker/students` | GET | GET:auth/role:[caretaker,hostel_manager,admin,sysadmin] |  | `src/app/api/caretaker/students/route.ts:91` |
| `/api/caretaker/summary` | GET | GET:auth/role:[...ROLES]/rl |  | `src/app/api/caretaker/summary/route.ts:173` |

### /api/cases (2 files, 4 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/cases/[id]` | GET POST | GET:auth/rl; POST:auth/rl |  | `src/app/api/cases/[id]/route.ts:113` |
| `/api/cases` | GET POST | GET:auth; POST:auth/rl |  | `src/app/api/cases/route.ts:116` |

### /api/circulars (9 files, 10 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/circulars/[id]/compliance` | GET | GET:auth/role:[faculty,hod,hostel_manager,vice_principal,principal,admin,sysadmin] |  | `src/app/api/circulars/[id]/compliance/route.ts:61` |
| `/api/circulars/[id]/decide` | POST | POST:auth/role:[vice_principal,principal,admin,sysadmin] | Approve & publish (Principal / Admin / Sysadmin) | `src/app/api/circulars/[id]/decide/route.ts:105` |
| `/api/circulars/[id]/noted` | POST | POST:auth/role:[student,faculty,hod,guardian,staff,operator,worker,admin,sysadmin] |  | `src/app/api/circulars/[id]/noted/route.ts:45` |
| `/api/circulars/[id]/relay` | POST | POST:auth/role:[faculty,hod,staff,hostel_manager,admin,sysadmin] |  | `src/app/api/circulars/[id]/relay/route.ts:56` |
| `/api/circulars/[id]/remind` | POST | POST:auth/role:[faculty,hod,hostel_manager,vice_principal,principal,admin,sysadmin] |  | `src/app/api/circulars/[id]/remind/route.ts:47` |
| `/api/circulars/my-inbox` | GET | GET:auth/role:[faculty,hod,staff,student,guardian,operator,worker,admin,sysadmin] |  | `src/app/api/circulars/my-inbox/route.ts:35` |
| `/api/circulars/ocr-classify` | POST | POST:auth/role:[faculty,hod,hostel_manager,vice_principal,principal,admin,sysadmin] |  | `src/app/api/circulars/ocr-classify/route.ts:104` |
| `/api/circulars` | GET POST | GET:auth/role:[faculty,hod,staff,hostel_manager,vice_principal,principal,admin,sysadmin]; POST:auth/role:[faculty,hod,staff,hostel_manager,vice_principal,principal,admin,sysadmin] |  | `src/app/api/circulars/route.ts:103` |
| `/api/circulars/share/[token]` | GET | GET:auth/role:[student,faculty,hod,guardian,staff,operator,worker,vice_principal,principal,admin,sysadmin] |  | `src/app/api/circulars/share/[token]/route.ts:32` |

### /api/class (2 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/class/[id]/leaderboard.csv` | GET | GET:auth/role:[student,faculty,hod,dean,principal,admin,sysadmin] |  | `src/app/api/class/[id]/leaderboard.csv/route.ts:27` |
| `/api/class/[id]/leaderboard` | GET | GET:auth/role:[student,faculty,hod,dean,principal,admin,sysadmin] |  | `src/app/api/class/[id]/leaderboard/route.ts:20` |

### /api/class-coordinators (1 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/class-coordinators` | GET POST | GET:auth; POST:auth |  | `src/app/api/class-coordinators/route.ts:84` |

### /api/class-level-issues (2 files, 3 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/class-level-issues/[id]/resolve` | POST | POST:auth |  | `src/app/api/class-level-issues/[id]/resolve/route.ts:30` |
| `/api/class-level-issues` | GET POST | GET:auth; POST:auth |  | `src/app/api/class-level-issues/route.ts:53` |

### /api/class-messages (2 files, 3 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/class-messages/[id]/release` | POST | POST:auth |  | `src/app/api/class-messages/[id]/release/route.ts:52` |
| `/api/class-messages` | GET POST | GET:auth; POST:auth |  | `src/app/api/class-messages/route.ts:106` |

### /api/class-requests (6 files, 7 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/class-requests/[id]/interest` | POST | POST:auth/role:[student] |  | `src/app/api/class-requests/[id]/interest/route.ts:30` |
| `/api/class-requests/[id]/metrics.csv` | GET | GET:auth/role:[student,faculty,hod,dean,admin,sysadmin] |  | `src/app/api/class-requests/[id]/metrics.csv/route.ts:26` |
| `/api/class-requests/[id]/metrics` | GET | GET:auth/role:[student,faculty,hod,dean,admin,sysadmin] |  | `src/app/api/class-requests/[id]/metrics/route.ts:12` |
| `/api/class-requests/[id]/resolve` | POST | POST:auth |  | `src/app/api/class-requests/[id]/resolve/route.ts:94` |
| `/api/class-requests/[id]/schedule` | POST | POST:auth/role:[faculty,hod,admin,sysadmin] |  | `src/app/api/class-requests/[id]/schedule/route.ts:22` |
| `/api/class-requests` | GET POST | GET:auth; POST:auth |  | `src/app/api/class-requests/route.ts:167` |

### /api/class-sessions (9 files, 9 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/class-sessions/[sessionId]/confirm` | POST | POST:auth | /api/class-sessions/[sessionId]/confirm | `src/app/api/class-sessions/[sessionId]/confirm/route.ts:153` |
| `/api/class-sessions/[sessionId]/review` | POST | POST:auth | /api/class-sessions/[sessionId]/review | `src/app/api/class-sessions/[sessionId]/review/route.ts:154` |
| `/api/class-sessions/[sessionId]` | GET | GET:auth/role:[hod,dean,principal,vice_principal,supervisor,faculty,admin,sysadmin,] | /api/class-sessions/[sessionId] | `src/app/api/class-sessions/[sessionId]/route.ts:304` |
| `/api/class-sessions/confirm-bulk` | POST | POST:auth | /api/class-sessions/confirm-bulk | `src/app/api/class-sessions/confirm-bulk/route.ts:161` |
| `/api/class-sessions/confirmations/today` | GET | GET:auth | /api/class-sessions/confirmations/today | `src/app/api/class-sessions/confirmations/today/route.ts:103` |
| `/api/class-sessions/live` | GET | GET:auth/role:[hod,faculty,principal,admin,sysadmin,dean,supervisor] | /api/class-sessions/live | `src/app/api/class-sessions/live/route.ts:139` |
| `/api/class-sessions/reviews/[reviewId]/reply` | POST | POST:auth | /api/class-sessions/reviews/[reviewId]/reply | `src/app/api/class-sessions/reviews/[reviewId]/reply/route.ts:97` |
| `/api/class-sessions/reviews/[reviewId]` | GET | GET:auth | /api/class-sessions/reviews/[reviewId] | `src/app/api/class-sessions/reviews/[reviewId]/route.ts:75` |
| `/api/class-sessions/reviews/summary` | GET | GET:auth | /api/class-sessions/reviews/summary | `src/app/api/class-sessions/reviews/summary/route.ts:86` |

### /api/classes (4 files, 8 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/classes/[id]/attendance` | GET POST | GET:auth; POST:auth |  | `src/app/api/classes/[id]/attendance/route.ts:92` |
| `/api/classes/[id]` | GET DELETE PATCH | GET:auth; DELETE:auth; PATCH:auth | READ — src/app/api/classes/[id]/route.ts | `src/app/api/classes/[id]/route.ts:15` |
| `/api/classes/[id]/students` | GET | GET:auth | Personshaped roster row. `year`/`section` are nullable becausestudent_details carries optional year/section; `roll` is the student'sroll num | `src/app/api/classes/[id]/students/route.ts:67` |
| `/api/classes` | GET POST | GET:auth; POST:auth | ── Rich academic configuration ── | `src/app/api/classes/route.ts:78` |

### /api/complaints (32 files, 37 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/complaints/[id]/attachments/[attId]` | GET DELETE | GET:auth; DELETE:auth |  | `src/app/api/complaints/[id]/attachments/[attId]/route.ts:115` |
| `/api/complaints/[id]/attachments` | GET POST | GET:auth; POST:auth |  | `src/app/api/complaints/[id]/attachments/route.ts:166` |
| `/api/complaints/[id]/call` | POST | POST:auth/rl |  | `src/app/api/complaints/[id]/call/route.ts:109` |
| `/api/complaints/[id]/cosign` | POST | POST:auth |  | `src/app/api/complaints/[id]/cosign/route.ts:51` |
| `/api/complaints/[id]/feedback` | POST | POST:auth |  | `src/app/api/complaints/[id]/feedback/route.ts:65` |
| `/api/complaints/[id]/reopen` | POST | POST:auth |  | `src/app/api/complaints/[id]/reopen/route.ts:85` |
| `/api/complaints/[id]` | GET DELETE PATCH | GET:auth; DELETE:auth; PATCH:auth |  | `src/app/api/complaints/[id]/route.ts:300` |
| `/api/complaints/[id]/timeline` | GET | GET:auth |  | `src/app/api/complaints/[id]/timeline/route.ts:47` |
| `/api/complaints/[id]/viewers` | GET | GET:auth |  | `src/app/api/complaints/[id]/viewers/route.ts:59` |
| `/api/complaints/analytics/domain-breakdown` | GET | GET:auth |  | `src/app/api/complaints/analytics/domain-breakdown/route.ts:16` |
| `/api/complaints/analytics/satisfaction` | GET | GET:auth |  | `src/app/api/complaints/analytics/satisfaction/route.ts:16` |
| `/api/complaints/analytics/sla-breaches` | GET | GET:auth |  | `src/app/api/complaints/analytics/sla-breaches/route.ts:16` |
| `/api/complaints/analytics/summary` | GET | GET:auth |  | `src/app/api/complaints/analytics/summary/route.ts:16` |
| `/api/complaints/audit/trail` | GET | GET:auth |  | `src/app/api/complaints/audit/trail/route.ts:20` |
| `/api/complaints/categories` | GET | GET:auth |  | `src/app/api/complaints/categories/route.ts:18` |
| `/api/complaints/config/features` | GET | GET:auth |  | `src/app/api/complaints/config/features/route.ts:12` |
| `/api/complaints/config/health` | GET | GET:auth |  | `src/app/api/complaints/config/health/route.ts:14` |
| `/api/complaints/config/notifications` | GET | GET:auth |  | `src/app/api/complaints/config/notifications/route.ts:14` |
| `/api/complaints/config/permissions` | GET | GET:auth |  | `src/app/api/complaints/config/permissions/route.ts:14` |
| `/api/complaints/config/priorities` | GET | GET:auth |  | `src/app/api/complaints/config/priorities/route.ts:14` |
| `/api/complaints/config/routing` | GET | GET:auth |  | `src/app/api/complaints/config/routing/route.ts:14` |
| `/api/complaints/config/sla` | GET | GET:auth |  | `src/app/api/complaints/config/sla/route.ts:14` |
| `/api/complaints/config/version` | GET | GET:auth |  | `src/app/api/complaints/config/version/route.ts:8` |
| `/api/complaints/export/advanced` | GET | GET:auth |  | `src/app/api/complaints/export/advanced/route.ts:23` |
| `/api/complaints/metrics/daily` | GET | GET:auth |  | `src/app/api/complaints/metrics/daily/route.ts:14` |
| `/api/complaints/metrics/roles` | GET | GET:auth |  | `src/app/api/complaints/metrics/roles/route.ts:14` |
| `/api/complaints/monthly-review` | GET | GET:auth/role:[admin,sysadmin,principal]/rl | GET /api/complaints/monthlyreviewMonthly complaint trend: count by day, avg resolution time, topcategories, lastmonth delta. Readonly aggreg | `src/app/api/complaints/monthly-review/route.ts:131` |
| `/api/complaints/notices` | GET | GET:auth |  | `src/app/api/complaints/notices/route.ts:13` |
| `/api/complaints` | GET POST | GET:auth/rl; POST:auth/rl |  | `src/app/api/complaints/route.ts:226` |
| `/api/complaints/search` | GET | GET:auth |  | `src/app/api/complaints/search/route.ts:17` |
| `/api/complaints/tags` | GET | GET:auth |  | `src/app/api/complaints/tags/route.ts:11` |
| `/api/complaints/watchlist` | GET | GET:auth |  | `src/app/api/complaints/watchlist/route.ts:14` |

### /api/conduct (4 files, 4 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/conduct/events` | GET | GET:auth/role:[student,guardian,parent,admin,sysadmin,principal,deputy_warden,hostel_manager]/rl | GET /api/conduct/events?userId=X&limit=50 | `src/app/api/conduct/events/route.ts:54` |
| `/api/conduct/flags/[userId]/clear` | POST | POST:auth/role:[admin,sysadmin]/rl | POST /api/conduct/flags/:userId/clear | `src/app/api/conduct/flags/[userId]/clear/route.ts:42` |
| `/api/conduct/flags/[userId]` | GET | GET:auth/role:[student,guardian,parent,admin,sysadmin,principal,deputy_warden,hostel_manager]/rl | GET /api/conduct/flags/:userId | `src/app/api/conduct/flags/[userId]/route.ts:50` |
| `/api/conduct/flags/[userId]/set` | POST | POST:auth/role:[admin,sysadmin]/rl | POST /api/conduct/flags/:userId/set | `src/app/api/conduct/flags/[userId]/set/route.ts:53` |

### /api/config (11 files, 26 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/config/catalog` | GET | GET:auth/rl | GET /api/config/catalog — the unified, zerohardcoding metadata layer.The frontend is a pure schemadriven renderer: every dropdown, filter pi | `src/app/api/config/catalog/route.ts:1101` |
| `/api/config/college-info` | GET PATCH | GET:auth/rl; PATCH:auth/rl | audit failure is non-fatal | `src/app/api/config/college-info/route.ts:141` |
| `/api/config/custom-reasons/[id]` | DELETE PATCH | DELETE:auth/role:[sysadmin,admin,principal,hod,principal,oie]/rl; PATCH:auth/role:[sysadmin,admin,principal,hod,principal,oie]/rl |  | `src/app/api/config/custom-reasons/[id]/route.ts:168` |
| `/api/config/custom-reasons` | GET POST | GET:auth/role:[sysadmin,admin,principal,hod,principal,oie]/rl; POST:auth/role:[sysadmin,admin,principal,hod,principal,oie]/rl | Dedupe by label within the same workflow_type, keeping the newest row. | `src/app/api/config/custom-reasons/route.ts:207` |
| `/api/config/emergency-contacts` | POST | POST:auth |  | `src/app/api/config/emergency-contacts/route.ts:32` |
| `/api/config/exit-reasons` | GET POST DELETE PATCH | GET:auth/rl; POST:auth/rl; DELETE:auth/rl; PATCH:auth/rl | Audit fail non-fatal | `src/app/api/config/exit-reasons/route.ts:186` |
| `/api/config/navigation` | GET POST DELETE PATCH | GET:auth/role:[sysadmin]; POST:auth/role:[sysadmin]; DELETE:auth/role:[sysadmin]; PATCH:auth/role:[sysadmin] | Group by group_label | `src/app/api/config/navigation/route.ts:142` |
| `/api/config/pass-types` | GET PATCH | GET:auth/role:[student,parent,admin,sysadmin,faculty,principal]/rl; PATCH:auth/rl | audit failure is non-fatal | `src/app/api/config/pass-types/route.ts:94` |
| `/api/config/roles` | GET POST DELETE PATCH | GET:auth/role:[sysadmin]; POST:auth/role:[sysadmin]; DELETE:auth/role:[sysadmin]; PATCH:auth/role:[sysadmin] |  | `src/app/api/config/roles/route.ts:93` |
| `/api/config/student-rules` | GET POST PUT | GET:auth/role:[admin,sysadmin]; POST:auth/role:[admin,sysadmin]; PUT:auth/role:[admin,sysadmin] |  | `src/app/api/config/student-rules/route.ts:107` |
| `/api/config/subjects` | GET | GET:auth | READ — src/app/api/config/subjects/route.ts | `src/app/api/config/subjects/route.ts:35` |

### /api/confirmations (2 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/confirmations/[id]/decide` | POST | POST:auth | POST /api/confirmations/[id]/decide — the "single click". | `src/app/api/confirmations/[id]/decide/route.ts:115` |
| `/api/confirmations/me` | GET | GET:auth | /api/confirmations/me — the unified, role-agnostic confirmation queue. | `src/app/api/confirmations/me/route.ts:57` |

### /api/dashboard (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/dashboard/hostel` | GET | GET:auth/role:[admin,sysadmin,principal,vice_principal]/rl | GET /api/dashboard/hostel — boys/girls pending, stage funnel, overduetickets, and biometric completion for the hostel command center. | `src/app/api/dashboard/hostel/route.ts:84` |

### /api/delegations (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/delegations/graph` | GET | GET:auth/role:[admin,sysadmin,principal,dean]/rl | /api/delegations/graph/route.ts | `src/app/api/delegations/graph/route.ts:63` |

### /api/departments (2 files, 5 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/departments/[dept]/classes` | GET | GET:auth | URL path for /api/departments/<dept>/classes → <dept>(UUID or department code). Decoded. | `src/app/api/departments/[dept]/classes/route.ts:56` |
| `/api/departments` | GET POST DELETE PATCH | GET:auth/role:[sysadmin]; POST:auth/role:[sysadmin,admin]; DELETE:auth/role:[sysadmin,admin]; PATCH:auth/role:[sysadmin,admin] | Pre-populate with dbDepts | `src/app/api/departments/route.ts:180` |

### /api/deployment (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/deployment/logs` | GET | GET:auth/role:[sysadmin]/rl |  | `src/app/api/deployment/logs/route.ts:41` |

### /api/deputy-warden (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/deputy-warden/delegation` | GET | GET:auth/rl | GET /api/deputywarden/delegationReports whether the signedin deputy warden currently holds a recordeddelegation (or standing policy scope) f | `src/app/api/deputy-warden/delegation/route.ts:50` |

### /api/directory (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/directory` | GET | GET:auth |  | `src/app/api/directory/route.ts:82` |

### /api/disputes (1 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/disputes` | GET POST | GET:auth/role:[student,guardian,parent,admin,sysadmin]/rl; POST:auth/role:[student,guardian,parent]/rl | /api/disputes/route.ts | `src/app/api/disputes/route.ts:83` |

### /api/duty-schedule (1 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/duty-schedule` | GET POST | GET:auth; POST:auth | Resolve the caller's building scope. Returns null for admin (no scope),or the building code for a scoped role. | `src/app/api/duty-schedule/route.ts:418` |

### /api/emergency (4 files, 5 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/emergency/alerts/[id]/acknowledge` | PATCH | PATCH:auth/role:[sysadmin,admin,supervisor,principal,operator,deputy_warden,hostel_manager,] |  | `src/app/api/emergency/alerts/[id]/acknowledge/route.ts:48` |
| `/api/emergency/alerts/[id]/resolve` | PATCH | PATCH:auth/role:[sysadmin,admin,principal,supervisor] |  | `src/app/api/emergency/alerts/[id]/resolve/route.ts:48` |
| `/api/emergency/alerts` | GET | GET:auth |  | `src/app/api/emergency/alerts/route.ts:36` |
| `/api/emergency/sos` | GET POST | GET:auth; POST:auth/rl | Fetch student details for the SMS vars | `src/app/api/emergency/sos/route.ts:127` |

### /api/engagement (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/engagement/achievements/review` | GET | GET:auth/role:[student,parent,guardian,admin,sysadmin]/rl | GET /api/engagement/achievements/reviewMonthly achievements review: earned count, percategory breakdown,lastmonth delta. Readonly.Query para | `src/app/api/engagement/achievements/review/route.ts:91` |

### /api/exam (9 files, 13 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/exam/access-exceptions` | GET POST PATCH | GET:auth/role:[oie,exam_superintendent,exam_branch,admin,sysadmin,principal,vice_principal]/rl; POST:auth/role:[exam_superintendent,oie,exam_branch,admin,sysadmin,principal,vice_principal]/rl; PATCH:auth/role:[exam_superintendent,oie,exam_branch,admin,sysadmin,principal,vice_principal]/rl | GET /api/exam/accessexceptionsReadonly endpoint for the OIE role: lists access exceptions (rejected,escalated, or SLAbreached exam permissio | `src/app/api/exam/access-exceptions/route.ts:145` |
| `/api/exam/access` | GET POST | GET:auth/role:[exam_superintendent,exam_branch,oie,vice_principal,principal,admin,sysadmin]/rl; POST:auth/role:[exam_superintendent,exam_branch,oie,vice_principal,principal,admin,sysadmin]/rl | GET /api/exam/accessReadonly endpoint for exam operations: who is currently authorised forexam access (examworkflow permission requests at e | `src/app/api/exam/access/route.ts:106` |
| `/api/exam/candidate-attendance` | GET | GET:auth/role:[oie,admin,sysadmin,principal,vice_principal]/rl | GET /api/exam/candidateattendanceReadonly endpoint for the OIE role: lists recent exam candidateattendance records from the attendance_recor | `src/app/api/exam/candidate-attendance/route.ts:71` |
| `/api/exam/eligibility-rules` | GET POST | GET:auth/role:[controller_examinations,oie,exam_branch,admin,sysadmin]/rl; POST:auth/role:[controller_examinations,admin,sysadmin] | /api/exam/eligibility-rules/route.ts | `src/app/api/exam/eligibility-rules/route.ts:63` |
| `/api/exam/hall-ticket-eligibility` | GET | GET:auth/role:[student]/rl | GET /api/exam/hallticketeligibilityThe hallticket lock decision for the authenticated student, computed by theconfigdriven policy engine (sr | `src/app/api/exam/hall-ticket-eligibility/route.ts:44` |
| `/api/exam/hall-tickets/generate` | POST | POST:auth/role:[addl_controller_automation,exam_branch,admin,sysadmin] | /api/exam/hall-tickets/generate/route.ts | `src/app/api/exam/hall-tickets/generate/route.ts:44` |
| `/api/exam/results/process` | POST | POST:auth/role:[addl_controller_results,admin,sysadmin] | /api/exam/results/process/route.ts | `src/app/api/exam/results/process/route.ts:43` |
| `/api/exam/results/publish` | POST | POST:auth/role:[controller_examinations,admin,sysadmin] | /api/exam/results/publish/route.ts | `src/app/api/exam/results/publish/route.ts:42` |
| `/api/exam/superintendent` | GET | GET:auth | Stub: return a graceful empty payload rather than a 501 so the | `src/app/api/exam/superintendent/route.ts:6` |

### /api/faculty-assignments (2 files, 3 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/faculty-assignments/[id]` | DELETE | DELETE:auth | Contract: src/contracts/classes.ts  (hod\|admin scope, input: void, output: null) | `src/app/api/faculty-assignments/[id]/route.ts:29` |
| `/api/faculty-assignments` | GET POST | GET:auth; POST:auth | READ — src/app/api/faculty-assignments/route.ts | `src/app/api/faculty-assignments/route.ts:15` |

### /api/family (6 files, 6 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/family/consent` | POST | POST:auth | POST /api/family/consentPARENT / GUARDIAN Step2 gatepass consent (OTP).PARENT> consent on any ward pass type.GUARDIAN> consent ONLY for pass | `src/app/api/family/consent/route.ts:96` |
| `/api/family/export/csv` | GET | GET:auth | GET /api/family/export/csv — CSV export of visitor pass gate in/out history. | `src/app/api/family/export/csv/route.ts:73` |
| `/api/family/harness` | POST | POST:auth | POST /api/family/harness/family Dev Harness — live reversible mutations:PARENT/GUARDIAN:seed_ward_pass create a Step1 ward pass for the link | `src/app/api/family/harness/route.ts:157` |
| `/api/family/pay-dues` | POST | POST:auth | POST /api/family/payduesPARENT / STAFF verifies a SBI Collect / UPI payment (utr_number dedup).Zeroes the ward's fee balance and emits DUES_ | `src/app/api/family/pay-dues/route.ts:57` |
| `/api/family/state` | GET | GET:auth | GET /api/family/state?role=PARENT\|GUARDIAN\|VISITORThe /family shell's single liveDB state source.PARENT ward profile + academic pulse (atten | `src/app/api/family/state/route.ts:231` |
| `/api/family/visitor/request` | POST | POST:auth | POST /api/family/visitor/requestVISITOR submits a timebound campus visit pass. Validates againstcatalog.form_schemas.visitor_pass, blocks re | `src/app/api/family/visitor/request/route.ts:94` |

### /api/features (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/features` | GET | GET:auth |  | `src/app/api/features/route.ts:14` |

### /api/feedback (1 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/feedback` | GET POST | GET:auth/role:[admin,sysadmin]/rl; POST:auth/role:[admin,sysadmin]/rl | fallback | `src/app/api/feedback/route.ts:77` |

### /api/forms (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/forms/submit` | POST | POST:auth/role:[student,admin,sysadmin]/rl | POST /api/forms/submit — the schemadriven form ingestion endpoint.Accepts any form_key registered in form_schemas (migration 59), validatest | `src/app/api/forms/submit/route.ts:126` |

### /api/guardian (2 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/guardian/links/reverify` | POST | POST:auth/role:[guardian,parent,admin,sysadmin]/rl | /api/guardian/links/reverify/route.ts | `src/app/api/guardian/links/reverify/route.ts:49` |
| `/api/guardian/verify` | POST | POST:auth/role:[guardian,parent,admin,sysadmin]/rl |  | `src/app/api/guardian/verify/route.ts:64` |

### /api/harness (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/harness` | POST | POST:auth/role:[admin,sysadmin]/rl | POST /api/harness — the Live Dev Harness mutation surface.Envgated: only active when NODE_ENV === "development". In production thisendpoint  | `src/app/api/harness/route.ts:283` |

### /api/hierarchy (3 files, 4 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/hierarchy/relationships/[id]` | DELETE PATCH | DELETE:auth; PATCH:auth |  | `src/app/api/hierarchy/relationships/[id]/route.ts:86` |
| `/api/hierarchy/relationships` | POST | POST:auth |  | `src/app/api/hierarchy/relationships/route.ts:77` |
| `/api/hierarchy` | GET | GET:auth |  | `src/app/api/hierarchy/route.ts:72` |

### /api/home (2 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/home/generate` | GET | GET:auth/rl | The (home)/components/story tree was removed (dead code — nothing on the | `src/app/api/home/generate/route.ts:82` |
| `/api/home/live` | GET | GET:auth | /api/home/live — public live counters for the campus portal home page.Returns ONLY the four aggregate counters the home page displays(reques | `src/app/api/home/live/route.ts:19` |

### /api/hostel (15 files, 17 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/hostel/blocks/[block]/rooms` | GET | GET:auth |  | `src/app/api/hostel/blocks/[block]/rooms/route.ts:57` |
| `/api/hostel/blocks/[block]/students` | GET | GET:auth |  | `src/app/api/hostel/blocks/[block]/students/route.ts:48` |
| `/api/hostel/blocks` | GET | GET:auth |  | `src/app/api/hostel/blocks/route.ts:41` |
| `/api/hostel/bridge/reply-or-recall` | POST | POST:auth/role:[chief_warden,deputy_warden,hostel_manager,admin,sysadmin] | POST /api/hostel/bridge/replyorrecall — Hostel Bridge actions.1. reply: post a constrainttagged [Hostel · Official] reply to a stagedhostel/ | `src/app/api/hostel/bridge/reply-or-recall/route.ts:110` |
| `/api/hostel/config/draft-and-lint` | POST | POST:auth/role:[chief_warden,deputy_warden,hostel_manager,admin,sysadmin] | POST /api/hostel/config/draftandlint — Chief Warden (Steward) draftsfacilities.config changes (curfew times, mess rebate minimums, newouting | `src/app/api/hostel/config/draft-and-lint/route.ts:109` |
| `/api/hostel/hardware/reconcile` | POST | POST:auth/role:[chief_warden,deputy_warden,hostel_manager,admin,sysadmin] | POST /api/hostel/hardware/reconcile — resolve a nonblocking H0201reconciliation anomaly (UNMATCHED_EXIT / UNMATCHED_ENTRY tailgating ormisse | `src/app/api/hostel/hardware/reconcile/route.ts:70` |
| `/api/hostel/harness` | POST | POST:auth/role:[chief_warden,deputy_warden,hostel_manager,admin,sysadmin] | POST /api/hostel/harness — the floating Hostel Dev Harness: 6 LIVE,reversible mutations on the real schema (no mock store). Each switch fire | `src/app/api/hostel/harness/route.ts:144` |
| `/api/hostel/housekeeping` | GET POST | GET:auth/role:[caretaker,deputy_warden,hostel_manager,principal,admin,sysadmin]; POST:auth/role:[caretaker,deputy_warden,hostel_manager,admin,sysadmin] |  | `src/app/api/hostel/housekeeping/route.ts:32` |
| `/api/hostel/mess/rebate-or-bill` | POST | POST:auth/role:[chief_warden,deputy_warden,hostel_manager,mess_incharge,admin,sysadmin] | POST /api/hostel/mess/rebateorbill — approve/reject a Mess Rebate(recalculating monthly mess dues live) or post a monthly mess billadjustmen | `src/app/api/hostel/mess/rebate-or-bill/route.ts:106` |
| `/api/hostel/occupancy-heatmap` | GET | GET:auth/role:[caretaker,deputy_warden,hostel_manager,principal,admin,sysadmin] |  | `src/app/api/hostel/occupancy-heatmap/route.ts:21` |
| `/api/hostel/passes/action` | POST | POST:auth/role:[chief_warden,deputy_warden,hostel_manager,admin,sysadmin] | POST /api/hostel/passes/action — advance the 5step Gate Pass chain orsimulate a biometric GATE_OUT / GATE_IN (opening/closing deadline_watch | `src/app/api/hostel/passes/action/route.ts:142` |
| `/api/hostel/returns-timeline` | GET | GET:auth |  | `src/app/api/hostel/returns-timeline/route.ts:90` |
| `/api/hostel/room-allotments` | GET POST | GET:auth/role:[caretaker,deputy_warden,hostel_manager,principal,admin,sysadmin]; POST:auth/role:[deputy_warden,hostel_manager,principal,admin,sysadmin] |  | `src/app/api/hostel/room-allotments/route.ts:40` |
| `/api/hostel/state` | GET | GET:auth/role:[chief_warden,deputy_warden,hostel_manager,principal,admin,sysadmin] | GET /api/hostel/state — the single, zerohardcoding state endpoint for theHostel & Security dashboard (Chief Warden / Deputy Warden / Hostel  | `src/app/api/hostel/state/route.ts:322` |
| `/api/hostel/tickets/sla` | GET | GET:auth/role:[caretaker,deputy_warden,hostel_manager,worker,principal,admin,sysadmin] |  | `src/app/api/hostel/tickets/sla/route.ts:15` |

### /api/hostel-manager (5 files, 6 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/hostel-manager/housekeeping-tasks` | GET | GET:auth/role:[...ROLES]/rl |  | `src/app/api/hostel-manager/housekeeping-tasks/route.ts:100` |
| `/api/hostel-manager/incidents/[id]/escalate` | POST | POST:auth/role:[chief_warden,principal,admin,sysadmin]/rl | /api/hostel-manager/incidents/[id]/escalate/route.ts | `src/app/api/hostel-manager/incidents/[id]/escalate/route.ts:56` |
| `/api/hostel-manager/incidents` | GET POST | GET:auth/role:[hostel_manager,deputy_warden,chief_warden,principal,admin,sysadmin]/rl; POST:auth/role:[deputy_warden,hostel_manager,chief_warden,admin,sysadmin] | /api/hostel-manager/incidents/route.ts | `src/app/api/hostel-manager/incidents/route.ts:103` |
| `/api/hostel-manager/rooms/allot` | POST | POST:auth/role:[hostel_manager,deputy_warden,chief_warden,admin,sysadmin] | /api/hostel-manager/rooms/allot/route.ts | `src/app/api/hostel-manager/rooms/allot/route.ts:76` |
| `/api/hostel-manager/summary` | GET | GET:auth/role:[...ROLES]/rl |  | `src/app/api/hostel-manager/summary/route.ts:87` |

### /api/hostel-roster (1 files, 0 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/hostel-roster` | — | EMPTY **EMPTY_FILE** |  | `src/app/api/hostel-roster/route.ts` |

### /api/hostel-structure (1 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/hostel-structure` | GET POST | GET:auth; POST:auth |  | `src/app/api/hostel-structure/route.ts:204` |

### /api/hub (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/hub/student` | GET | GET:auth/role:[student]/rl | GET /api/hub/student — BFF aggregator for the compressed student hub.One network request returns profile + attendance + recent passes +assig | `src/app/api/hub/student/route.ts:173` |

### /api/lockdown (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/lockdown/active` | GET | GET:auth | Rolescoped lockdown mirror for operator / supervisor / gate desks.The authoritative /api/admin/lockdown endpoint (raise/lift + audit) staysa | `src/app/api/lockdown/active/route.ts:28` |

### /api/me (10 files, 11 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/me/access-log` | GET | GET:auth/rl |  | `src/app/api/me/access-log/route.ts:60` |
| `/api/me/active-lockdown` | GET | GET:auth/rl | GET /api/me/activelockdown — the lockdown rules that apply tothisloggedin user, only.Scope safety: a user sees (a) any campuswide rule, and  | `src/app/api/me/active-lockdown/route.ts:107` |
| `/api/me/consent` | GET POST | GET:auth/rl; POST:auth/rl |  | `src/app/api/me/consent/route.ts:121` |
| `/api/me/health` | GET | GET:auth | GET /api/me/healthPlainlanguage system status for basic users (student, operator,caregiver). One tile: "Gate system: Working normally."No PI | `src/app/api/me/health/route.ts:85` |
| `/api/me/presence` | GET | GET:auth/role:[student,admin,sysadmin] |  | `src/app/api/me/presence/route.ts:9` |
| `/api/me/scope` | GET | GET:auth/role:[student,staff,faculty,hod,dean,principal,admin,sysadmin] |  | `src/app/api/me/scope/route.ts:9` |
| `/api/me/sessions/[id]/revoke` | POST | POST:auth/role:[student,staff,faculty,hod,dean,principal,admin,sysadmin] |  | `src/app/api/me/sessions/[id]/revoke/route.ts:22` |
| `/api/me/sessions/revoke-others` | POST | POST:auth/role:[student,staff,faculty,hod,dean,principal,admin,sysadmin] |  | `src/app/api/me/sessions/revoke-others/route.ts:24` |
| `/api/me/sessions` | GET | GET:auth/role:[student,staff,faculty,hod,dean,principal,admin,sysadmin] |  | `src/app/api/me/sessions/route.ts:17` |
| `/api/me/workspace` | GET | GET:auth/rl | Build the serverside WorkspaceContext for the authenticated user.Composes: users.role, student_details.student_type (residential),campus_occ | `src/app/api/me/workspace/route.ts:159` |

### /api/metrics (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/metrics` | GET | GET:auth | GET /api/metrics — Prometheus text exposition of the api_metrics table(the middleware already bypasses ratelimit/CSRF for this path; it isth | `src/app/api/metrics/route.ts:70` |

### /api/mobile (5 files, 6 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/mobile/[...path]` | GET POST | GET:auth; POST:auth | Rate-limit per uniqueId, not per IP (§4.1) | `src/app/api/mobile/[...path]/route.ts:195` |
| `/api/mobile/history` | GET | GET:auth |  | `src/app/api/mobile/history/route.ts:23` |
| `/api/mobile/idcard` | GET | GET:auth |  | `src/app/api/mobile/idcard/route.ts:30` |
| `/api/mobile/login` | POST | POST:auth |  | `src/app/api/mobile/login/route.ts:129` |
| `/api/mobile/profile` | GET | GET:auth |  | `src/app/api/mobile/profile/route.ts:21` |

### /api/monitoring (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/monitoring/heartbeats` | GET | GET:auth | GET /api/monitoring/heartbeats — H0201 terminal uptime and buffer depth.Allowed: ADMIN, SUPERVISOR, SYSADMIN. | `src/app/api/monitoring/heartbeats/route.ts:41` |

### /api/movements (2 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/movements/csv` | GET | GET:auth | GET /api/movements/csv — CSV export of gate movement logs. | `src/app/api/movements/csv/route.ts:100` |
| `/api/movements/feed` | GET | GET:auth |  | `src/app/api/movements/feed/route.ts:34` |

### /api/muster (4 files, 4 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/muster/[id]/checkin` | POST | POST:auth | POST /api/muster/[id]/checkin — field checkoff for a single person.Body: { person_id, status: "SAFE" \| "NEEDS_ASSISTANCE", assembly_point?,  | `src/app/api/muster/[id]/checkin/route.ts:64` |
| `/api/muster/[id]/close` | POST | POST:auth | POST /api/muster/[id]/close — finalize a muster with a compliance report.Body: { note? }Allowed: PRINCIPAL / ADMIN / SUPERVISOR. | `src/app/api/muster/[id]/close/route.ts:45` |
| `/api/muster/active` | GET | GET:auth | GET /api/muster/active — the single ACTIVE muster event, if any.Optional `?expand=groups` adds a pergroup breakdown aggregated from`muster_r | `src/app/api/muster/active/route.ts:82` |
| `/api/muster/start` | POST | POST:auth | POST /api/muster/start — activate an emergency muster / lockdown.Body: { scope_type: "ALL_CAMPUS"\|"BUILDING"\|"HOSTEL_BLOCK", scope_ref?, rea | `src/app/api/muster/start/route.ts:69` |

### /api/my (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/my/pass-notifications` | GET | GET:auth |  | `src/app/api/my/pass-notifications/route.ts:27` |

### /api/notifications (5 files, 7 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/notifications/[id]` | PATCH | PATCH:auth |  | `src/app/api/notifications/[id]/route.ts:48` |
| `/api/notifications/preferences` | GET POST PUT | GET:auth/rl; POST:auth/rl; PUT:auth/rl |  | `src/app/api/notifications/preferences/route.ts:39` |
| `/api/notifications/read-all` | POST | POST:auth |  | `src/app/api/notifications/read-all/route.ts:19` |
| `/api/notifications` | GET | GET:auth/rl | Authorization: Prevent user enumeration | `src/app/api/notifications/route.ts:46` |
| `/api/notifications/stream` | GET | GET:auth | SSE stream: securely streams user notifications with ping keepalive and session IDOR guards | `src/app/api/notifications/stream/route.ts:130` |

### /api/occupancy (4 files, 4 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/occupancy/current` | GET | GET:auth/role:[admin,sysadmin,operator] |  | `src/app/api/occupancy/current/route.ts:3` |
| `/api/occupancy/history` | GET | GET:auth/role:[admin,sysadmin] |  | `src/app/api/occupancy/history/route.ts:3` |
| `/api/occupancy/presence-matrix` | GET | GET:auth/role:[admin,sysadmin,operator,supervisor,principal,vice_principal,caretaker,deputy_warden,hostel_manager,exam_branch,oie,exam_superintendent,faculty,staff,worker,visitor]/rl | /api/occupancy/presencematrixWho is inside each gate RIGHT NOW, grouped by role.Built from movement_logs: for each user take their most rece | `src/app/api/occupancy/presence-matrix/route.ts:91` |
| `/api/occupancy/stream` | GET | GET:auth | Self-hosted standalone runtime — long-lived SSE is correct here. 1h cap: | `src/app/api/occupancy/stream/route.ts:99` |

### /api/oie (7 files, 7 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/oie/bridge/reply-or-recall` | POST | POST:auth/role:[oie,exam_branch,exam_superintendent,admin,sysadmin] | POST /api/oie/bridge/replyorrecall — OIE Bridge actions.Two distinct flows:1. reply: post a constrainttagged [JJR23 · Exam Branch Official]  | `src/app/api/oie/bridge/reply-or-recall/route.ts:143` |
| `/api/oie/harness` | POST | POST:auth/role:[oie,exam_superintendent,admin,sysadmin] | POST /api/oie/harness — the floating OIE Dev Harness: 6 LIVE, reversiblemutations on the real schema (no mock store). Every switch fires a r | `src/app/api/oie/harness/route.ts:206` |
| `/api/oie/queue` | GET | GET:auth/role:[...VIEW_ROLES]/rl | Stage visibility per role. `permission_requests` is the compat view over`permissions` (see 20261026000001_permission_workflow_reconciliation | `src/app/api/oie/queue/route.ts:167` |
| `/api/oie/rcrv/process` | POST | POST:auth/role:[oie,exam_branch,exam_superintendent,admin,sysadmin] | POST /api/oie/rcrv/process — Recounting / Revaluation (RC/RV) handling.The OIE Exam Branch processes RC/RV applications: IN_EVALUATION →MARK | `src/app/api/oie/rcrv/process/route.ts:114` |
| `/api/oie/regulations/draft-and-lint` | POST | POST:auth/role:[oie,exam_branch,exam_superintendent,admin,sysadmin] | POST /api/oie/regulations/draftandlintOIE is the Data Steward — drafts, clones, and lints; it does NOT publish(the Immutable MetaRule: regul | `src/app/api/oie/regulations/draft-and-lint/route.ts:222` |
| `/api/oie/results/publish-or-hold` | POST | POST:auth/role:[oie,exam_branch,exam_superintendent,admin,sysadmin] | POST /api/oie/results/publishorhold — Semester result publication /withholding.The OIE publishes semester results (dispatching the Result An | `src/app/api/oie/results/publish-or-hold/route.ts:121` |
| `/api/oie/state` | GET | GET:auth/role:[oie,exam_branch,exam_superintendent,principal,admin,sysadmin] | GET /api/oie/state — the single, zerohardcoding state endpoint for theOIE / Examination Branch (Data Steward) dashboard. One call returnseve | `src/app/api/oie/state/route.ts:484` |

### /api/onboarding (3 files, 3 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/onboarding/complete` | POST | POST:auth/rl | ── Onboarding step completion (idempotent, audited, rate-limited) ───────── | `src/app/api/onboarding/complete/route.ts:79` |
| `/api/onboarding/next` | GET | GET:auth | F5: userId and role MUST come from the authenticated context — never | `src/app/api/onboarding/next/route.ts:39` |
| `/api/onboarding/status` | GET | GET:auth | F5: identity comes ONLY from the authenticated context — the old | `src/app/api/onboarding/status/route.ts:39` |

### /api/ops (8 files, 8 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/ops/caretaker/night-roll` | POST | POST:auth | POST /api/ops/caretaker/nightrollSubmits the block's nightly occupancy roll. Dedup via processed_events{{block}}:{{date}}:NIGHT_ROLL. Any re | `src/app/api/ops/caretaker/night-roll/route.ts:87` |
| `/api/ops/caretaker/ticket` | POST | POST:auth | POST /api/ops/caretaker/ticketCARETAKER (also MESS_INCHARGE kitchen) raises a repair ticket OR verifies aWORKER completion (VERIFY_AND_CLOSE | `src/app/api/ops/caretaker/ticket/route.ts:147` |
| `/api/ops/harness` | POST | POST:auth | POST /api/ops/harness/ops Dev Harness — live reversible mutations for the 4 /ops roles:MESS_INCHARGE:inject_rebate_absentees drop MESS_REBAT | `src/app/api/ops/harness/route.ts:228` |
| `/api/ops/mess/lock-daily-rate` | POST | POST:auth | POST /api/ops/mess/lockdailyrateMESS_INCHARGE locks today's procurement + net plates and computes thedynamic perplate rate. Dedup via proces | `src/app/api/ops/mess/lock-daily-rate/route.ts:107` |
| `/api/ops/state` | GET | GET:auth | GET /api/ops/state?role=MESS_INCHARGE\|CARETAKER\|SUPERVISOR\|WORKER&scope=...The /ops shell's single liveDB state source. Rolescoped:MESS_INCH | `src/app/api/ops/state/route.ts:297` |
| `/api/ops/supervisor/dispatch` | POST | POST:auth | POST /api/ops/supervisor/dispatchSUPERVISOR assigns a tradematched WORKER to an OPEN ticket.Dedup via processed_events {{ticket_id}}:ASSIGNE | `src/app/api/ops/supervisor/dispatch/route.ts:76` |
| `/api/ops/supervisor/verify` | POST | POST:auth | POST /api/ops/supervisor/verifySUPERVISOR verifies a PENDING_VERIFICATION ticket's photo proof:VERIFY_AND_CLOSE> CLOSED + resolve SLA watch  | `src/app/api/ops/supervisor/verify/route.ts:80` |
| `/api/ops/worker/task-action` | POST | POST:auth | POST /api/ops/worker/taskactionWORKER 1tap task transitions (mobilefirst, zero admin controls):START ASSIGNED/REOPENED> IN_PROGRESSSUBMIT_PR | `src/app/api/ops/worker/task-action/route.ts:96` |

### /api/org-map (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/org-map` | GET | GET:auth/role:[admin,sysadmin,principal,vice_principal,dean,hod,faculty,supervisor,operator,worker,staff,hostel_manager,deputy_warden,caretaker,oie,exam_branch,exam_superintendent,student,mess_incharge] | Build the spatial adapter from REAL users in the DB.Groups everyone by role family into semantichue clusters and rendersevery person as a no | `src/app/api/org-map/route.ts:300` |

### /api/parent (4 files, 4 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/parent/child-activity` | GET | GET:auth/role:[parent,guardian,admin,sysadmin]/rl | GET /api/parent/childactivityGuardian's child activity review: periodscoped gate log, timespent total,heatmap (dayofweek x hour), lastmonth  | `src/app/api/parent/child-activity/route.ts:215` |
| `/api/parent/leave/acknowledge` | POST | POST:auth/role:[parent,guardian,admin,sysadmin]/rl | /api/parent/leave/acknowledge/route.ts | `src/app/api/parent/leave/acknowledge/route.ts:66` |
| `/api/parent/now` | GET | GET:auth/role:[parent,guardian,admin,sysadmin]/rl | /api/parent/now/route.ts | `src/app/api/parent/now/route.ts:107` |
| `/api/parent/weekly-digest` | GET | GET:auth/role:[parent,guardian]/rl | GET /api/parent/weeklydigestOnestop weekly digest for a parent/guardian: attendance, passes, complaints,meals rated, and curfew status for t | `src/app/api/parent/weekly-digest/route.ts:168` |

### /api/parents (7 files, 8 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/parents/link` | POST | POST:auth/role:[admin,sysadmin]/rl | POST /api/parents/linkBody: { studentId: string, parentUserId: string \| null }Links (or unlinks when parentUserId is null) a parent to a stu | `src/app/api/parents/link/route.ts:54` |
| `/api/parents/me/children/[childId]/movements` | GET | GET:auth |  | `src/app/api/parents/me/children/[childId]/movements/route.ts:38` |
| `/api/parents/me/children/[childId]/passes` | GET | GET:auth |  | `src/app/api/parents/me/children/[childId]/passes/route.ts:37` |
| `/api/parents/me/children` | GET | GET:auth |  | `src/app/api/parents/me/children/route.ts:23` |
| `/api/parents/me/consent` | POST | POST:auth |  | `src/app/api/parents/me/consent/route.ts:71` |
| `/api/parents/me` | GET | GET:auth/role:[...ROLES]/rl |  | `src/app/api/parents/me/route.ts:153` |
| `/api/parents` | GET POST | GET:auth/role:[admin,sysadmin]/rl; POST:auth/role:[admin,sysadmin]/rl | GET /api/parentsrole=guardian\|parent (default guardian)q=<search>includeUnlinked=true\|false (default false) | `src/app/api/parents/route.ts:193` |

### /api/passes (5 files, 7 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/passes/[passId]/action` | POST | POST:auth/role:[admin,sysadmin,operator,supervisor,principal,caretaker]/rl | POST /api/passes/[id]/actionBody: { action: "approve" \| "reject", comment?: string }Allowed roles: admin, sysadmin, principal, supervisor.Pr | `src/app/api/passes/[passId]/action/route.ts:126` |
| `/api/passes/[passId]/feedback` | POST | POST:auth/role:[student,guardian,parent,admin,sysadmin]/rl | /api/passes/[passId]/feedback/route.ts | `src/app/api/passes/[passId]/feedback/route.ts:56` |
| `/api/passes/[passId]` | GET PUT | GET:auth/role:[admin,sysadmin,parent,student,principal,principal]/rl; PUT:auth/role:[admin,sysadmin,principal]/rl | Extract the [passId] dynamic segment from the request URL.This avoids needing Next.js route context which doesn't propagatethrough our middl | `src/app/api/passes/[passId]/route.ts:151` |
| `/api/passes/[passId]/status` | GET | GET:auth/role:[student,guardian,parent,admin,sysadmin]/rl | /api/passes/[passId]/status/route.ts | `src/app/api/passes/[passId]/status/route.ts:75` |
| `/api/passes` | GET POST | GET:auth/role:[admin,sysadmin,operator,parent,guardian,student,supervisor,principal,visitor]/rl; POST:auth/role:[student,parent,guardian,admin,sysadmin,operator]/rl | Authorization: non-admin roles may only query their own data. | `src/app/api/passes/route.ts:288` |

### /api/permissions (24 files, 27 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/permissions/[ticket]/amend` | POST | POST:auth/rl |  | `src/app/api/permissions/[ticket]/amend/route.ts:140` |
| `/api/permissions/[ticket]/biometric` | POST | POST:auth/rl |  | `src/app/api/permissions/[ticket]/biometric/route.ts:115` |
| `/api/permissions/[ticket]/can-act` | GET | GET:auth/role:[admin,principal,deputy_warden,hostel_manager,caretaker,faculty,hod,vice_principal,exam_branch,sysadmin,oie,mess_incharge]/rl |  | `src/app/api/permissions/[ticket]/can-act/route.ts:90` |
| `/api/permissions/[ticket]/comments` | GET POST | GET:auth; POST:auth |  | `src/app/api/permissions/[ticket]/comments/route.ts:77` |
| `/api/permissions/[ticket]/document` | GET | GET:auth/rl | Part 6: the raw path param must match the ticket allowlist before it is | `src/app/api/permissions/[ticket]/document/route.ts:81` |
| `/api/permissions/[ticket]/document/verify` | GET | GET:auth |  | `src/app/api/permissions/[ticket]/document/verify/route.ts:35` |
| `/api/permissions/[ticket]/escalate` | POST | POST:auth |  | `src/app/api/permissions/[ticket]/escalate/route.ts:43` |
| `/api/permissions/[ticket]/forward-bundle` | POST | POST:auth/role:[principal,vice_principal,admin,sysadmin]/rl | Map a workflow_type to the leadership staffcategory key. This is theONLY mapping in the whole codebase that translates a workflow to a staff | `src/app/api/permissions/[ticket]/forward-bundle/route.ts:242` |
| `/api/permissions/[ticket]/forward` | POST | POST:auth/rl |  | `src/app/api/permissions/[ticket]/forward/route.ts:65` |
| `/api/permissions/[ticket]/qr` | GET | GET:auth |  | `src/app/api/permissions/[ticket]/qr/route.ts:90` |
| `/api/permissions/[ticket]/revoke` | POST | POST:auth |  | `src/app/api/permissions/[ticket]/revoke/route.ts:99` |
| `/api/permissions/[ticket]` | GET PATCH | GET:auth/rl; PATCH:auth/rl | Fetch student + guardian details for the templated SMS vars | `src/app/api/permissions/[ticket]/route.ts:353` |
| `/api/permissions/[ticket]/sign` | POST | POST:auth/rl |  | `src/app/api/permissions/[ticket]/sign/route.ts:95` |
| `/api/permissions/[ticket]/track` | GET | GET:auth/role:[student,guardian,parent,admin,sysadmin]/rl | /api/permissions/[ticket]/track/route.ts | `src/app/api/permissions/[ticket]/track/route.ts:81` |
| `/api/permissions/[ticket]/upload` | POST | POST:auth/rl |  | `src/app/api/permissions/[ticket]/upload/route.ts:132` |
| `/api/permissions/[ticket]/verify` | GET | GET:auth |  | `src/app/api/permissions/[ticket]/verify/route.ts:89` |
| `/api/permissions/active` | GET | GET:auth |  | `src/app/api/permissions/active/route.ts:42` |
| `/api/permissions/approved` | GET | GET:auth/rl | Authorization: non-admin roles may only query their own data. | `src/app/api/permissions/approved/route.ts:112` |
| `/api/permissions/bulk` | POST | POST:auth | Fetch all tickets matching ticket numbers | `src/app/api/permissions/bulk/route.ts:278` |
| `/api/permissions/direct-generate` | POST | POST:auth/rl | Role gate: the caller must be in the generation allow-list AND their | `src/app/api/permissions/direct-generate/route.ts:173` |
| `/api/permissions/export` | GET | GET:auth |  | `src/app/api/permissions/export/route.ts:71` |
| `/api/permissions/my-counts` | GET | GET:auth/rl |  | `src/app/api/permissions/my-counts/route.ts:40` |
| `/api/permissions/preview` | POST | POST:auth |  | `src/app/api/permissions/preview/route.ts:31` |
| `/api/permissions` | GET POST | GET:auth; POST:auth/rl | Maps each role to the permission workflow stages it may act upon when | `src/app/api/permissions/route.ts:475` |

### /api/persons (4 files, 7 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/persons/[uniqueId]/history/csv` | GET | GET:auth | GET /api/persons/[uniqueId]/history/csv — CSV export of a person's gate in/out history. | `src/app/api/persons/[uniqueId]/history/csv/route.ts:112` |
| `/api/persons/[uniqueId]/history` | GET | GET:auth/role:[admin,sysadmin,operator,student,faculty,staff,worker,parent,guardian,principal,supervisor]/rl | Route path: /api/persons/[uniqueId]/history | `src/app/api/persons/[uniqueId]/history/route.ts:115` |
| `/api/persons/[uniqueId]` | GET | GET:auth/role:[admin,sysadmin,student,parent,guardian,faculty,staff,operator,worker]/rl | Query users and student_details to check owner or guardian link | `src/app/api/persons/[uniqueId]/route.ts:86` |
| `/api/persons` | GET POST DELETE PATCH | GET:auth/role:[operator,admin,sysadmin,parent,guardian,faculty,staff,principal,vice_principal]/rl; POST:auth/role:[admin,sysadmin]/rl; DELETE:auth/role:[admin,sysadmin]/rl; PATCH:auth/role:[admin,sysadmin]/rl | Force parentId to be the user's own ID if client role is parent or guardian to prevent tampering | `src/app/api/persons/route.ts:333` |

### /api/positions (3 files, 3 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/positions/[id]/occupants` | POST | POST:auth |  | `src/app/api/positions/[id]/occupants/route.ts:56` |
| `/api/positions/[id]` | GET | GET:auth |  | `src/app/api/positions/[id]/route.ts:82` |
| `/api/positions` | GET | GET:auth |  | `src/app/api/positions/route.ts:63` |

### /api/preferences (2 files, 4 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/preferences` | GET PATCH | GET:auth; PATCH:auth | /api/preferences/route.ts | `src/app/api/preferences/route.ts:26` |
| `/api/preferences/theme` | GET PATCH | GET:auth; PATCH:auth | /api/preferences/theme/route.ts | `src/app/api/preferences/theme/route.ts:19` |

### /api/presence (6 files, 6 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/presence/list` | GET | GET:auth | taxonomy_filters: match any backend taxonomy key in resolvedPath | `src/app/api/presence/list/route.ts:34` |
| `/api/presence/matrix` | GET | GET:auth | GET /api/presence/matrix — 5role presence matrix.Reads daily_face_time_ledger (migration 003). Targets from catalog faceTimePolicies. | `src/app/api/presence/matrix/route.ts:27` |
| `/api/presence/person/[id]/timeline` | GET | GET:auth |  | `src/app/api/presence/person/[id]/timeline/route.ts:22` |
| `/api/presence/taxonomy-tree` | GET | GET:auth | Build per-person resolved taxonomy from ledger + resolver. | `src/app/api/presence/taxonomy-tree/route.ts:68` |
| `/api/presence/uncategorized/[personId]/categorize` | POST | POST:auth | Upsert ledger categorization | `src/app/api/presence/uncategorized/[personId]/categorize/route.ts:59` |
| `/api/presence/uncategorized` | GET | GET:auth | People with a gate punch today (or ledger row) who are uncategorized. | `src/app/api/presence/uncategorized/route.ts:43` |

### /api/profile (1 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/profile` | GET PATCH | GET:auth; PATCH:auth |  | `src/app/api/profile/route.ts:161` |

### /api/profiles (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/profiles/[userId]` | GET | GET:auth |  | `src/app/api/profiles/[userId]/route.ts:129` |

### /api/qr (3 files, 3 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/qr/me/identity` | GET | GET:auth/role:[student,admin,sysadmin] |  | `src/app/api/qr/me/identity/route.ts:14` |
| `/api/qr/me/rotating` | GET | GET:auth/role:[student,admin,sysadmin] | GET /api/qr/me/rotatingThe student's live identity token: a signed JWT that the UI replaces every60 seconds. This is deliberately a separate | `src/app/api/qr/me/rotating/route.ts:44` |
| `/api/qr/verify` | POST | POST:auth/role:[faculty,operator,staff,hod,admin,sysadmin] |  | `src/app/api/qr/verify/route.ts:30` |

### /api/reconciliation (2 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/reconciliation/anomalies/[id]/action` | POST | POST:auth |  | `src/app/api/reconciliation/anomalies/[id]/action/route.ts:30` |
| `/api/reconciliation/anomalies` | GET | GET:auth |  | `src/app/api/reconciliation/anomalies/route.ts:19` |

### /api/records (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/records/me` | GET | GET:auth/role:[student,guardian,parent,admin,sysadmin]/rl | /api/records/me/route.ts | `src/app/api/records/me/route.ts:117` |

### /api/ref (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/ref/categories` | GET | GET:auth/role:[operator,supervisor,deputy_warden,exam_superintendent,oie,admin,sysadmin,] | GET /api/ref/categories?domains=visitor_category,id_document_type→ { domains: { visitor_category: RefCategory[], ... } }Powers the `premade` | `src/app/api/ref/categories/route.ts:39` |

### /api/registrations (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/registrations/submit` | POST | POST:auth/role:[student,admin,sysadmin] |  | `src/app/api/registrations/submit/route.ts:87` |

### /api/regulations (2 files, 3 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/regulations/publish/dry-run` | GET POST | GET:auth/role:[principal,admin,oie]; POST:auth/role:[principal,admin,oie]/rl | GET /api/regulations/publish/dryrunMandatory governance gate: before ANY regulation / threshold change ispublished, the caller MUST run a dr | `src/app/api/regulations/publish/dry-run/route.ts:105` |
| `/api/regulations/publish` | POST | POST:auth/role:[principal]/rl | POST /api/regulations/publishThe governancematrix enforcement point for academicregulation publishing:1. ONLY `principal` (the College Acade | `src/app/api/regulations/publish/route.ts:152` |

### /api/roles-graph (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/roles-graph` | GET | GET:auth/role:[sysadmin,admin,principal,vice_principal] | GET /api/rolesgraphReadonly endpoint that describes the system role hierarchy as a DAG sofrontends can render it without hardcoding node/edg | `src/app/api/roles-graph/route.ts:161` |

### /api/rules (1 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/rules` | GET POST | GET:auth; POST:auth | /api/rules — read + write the operational-rules engine. | `src/app/api/rules/route.ts:66` |

### /api/scans (2 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/scans/apply` | POST | POST:auth/role:[admin,sysadmin,hod,principal] | Record audit trail | `src/app/api/scans/apply/route.ts:44` |
| `/api/scans/extract` | POST | POST:auth/role:[admin,sysadmin,hod,principal] |  | `src/app/api/scans/extract/route.ts:15` |

### /api/schedules (1 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/schedules/exceptions` | GET POST | GET:auth/role:[operator,supervisor,faculty,hod,principal,admin,sysadmin]; POST:auth/role:[supervisor,principal,admin,sysadmin] |  | `src/app/api/schedules/exceptions/route.ts:45` |

### /api/security (19 files, 31 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/security/gates/[gateId]/logs.csv` | GET | GET:auth/role:[operator,supervisor,principal,hod,dean,admin,sysadmin] |  | `src/app/api/security/gates/[gateId]/logs.csv/route.ts:57` |
| `/api/security/gates/[gateId]/logs` | GET | GET:auth/role:[operator,supervisor,principal,hod,dean,admin,sysadmin] |  | `src/app/api/security/gates/[gateId]/logs/route.ts:34` |
| `/api/security/live` | GET | GET:auth/role:[supervisor,principal,hod,dean,admin,sysadmin] | Only show guards who are currently on shift (assigned or checked_in, not checked_out) | `src/app/api/security/live/route.ts:28` |
| `/api/security/locations` | GET POST DELETE PATCH | GET:auth/role:[student,worker,operator,supervisor,hostel_manager,principal,admin,sysadmin]; POST:auth/role:[supervisor,hostel_manager,principal,admin,sysadmin]; DELETE:auth/role:[supervisor,admin,sysadmin]; PATCH:auth/role:[supervisor,admin,sysadmin] |  | `src/app/api/security/locations/route.ts:82` |
| `/api/security/notify` | POST | POST:auth/role:[supervisor,principal,admin,sysadmin] |  | `src/app/api/security/notify/route.ts:38` |
| `/api/security/ping` | POST | POST:auth/role:[operator] | Auto check-in on first ping if still 'assigned' | `src/app/api/security/ping/route.ts:56` |
| `/api/security/posts` | GET POST DELETE PATCH | GET:auth/role:[operator,supervisor,admin,sysadmin]; POST:auth/role:[supervisor,admin,sysadmin]; DELETE:auth/role:[supervisor,admin,sysadmin]; PATCH:auth/role:[supervisor,admin,sysadmin] |  | `src/app/api/security/posts/route.ts:72` |
| `/api/security/protocols` | GET POST | GET:auth/role:[operator,supervisor,principal,admin,sysadmin]; POST:auth/role:[supervisor,principal,admin,sysadmin] |  | `src/app/api/security/protocols/route.ts:38` |
| `/api/security/shifts/[id]/assignments/[aid]` | DELETE PATCH | DELETE:auth/role:[supervisor,admin,sysadmin]; PATCH:auth/role:[supervisor,admin,sysadmin] |  | `src/app/api/security/shifts/[id]/assignments/[aid]/route.ts:79` |
| `/api/security/shifts/[id]/assignments` | GET POST | GET:auth/role:[supervisor,admin,sysadmin]; POST:auth/role:[supervisor,admin,sysadmin] |  | `src/app/api/security/shifts/[id]/assignments/route.ts:60` |
| `/api/security/shifts/[id]/close` | POST | POST:auth/role:[supervisor,admin,sysadmin] |  | `src/app/api/security/shifts/[id]/close/route.ts:33` |
| `/api/security/shifts/extra` | POST | POST:auth/role:[supervisor,admin,sysadmin] |  | `src/app/api/security/shifts/extra/route.ts:54` |
| `/api/security/shifts/handover/[id]/accept` | POST | POST:auth/role:[operator,supervisor,admin,sysadmin] | Relieve outgoing guard | `src/app/api/security/shifts/handover/[id]/accept/route.ts:70` |
| `/api/security/shifts/handover` | GET POST | GET:auth/role:[operator,supervisor,principal,admin,sysadmin]; POST:auth/role:[operator,supervisor,admin,sysadmin] |  | `src/app/api/security/shifts/handover/route.ts:66` |
| `/api/security/shifts/pending-slots` | GET | GET:auth/role:[supervisor,principal,hod,dean,admin,sysadmin] |  | `src/app/api/security/shifts/pending-slots/route.ts:24` |
| `/api/security/shifts/publish` | POST | POST:auth/role:[supervisor,admin,sysadmin] | Handle overnight shift (end_time <= start_time) | `src/app/api/security/shifts/publish/route.ts:86` |
| `/api/security/shifts` | GET | GET:auth/role:[supervisor,admin,sysadmin] |  | `src/app/api/security/shifts/route.ts:23` |
| `/api/security/shifts/templates` | GET POST PATCH | GET:auth/role:[supervisor,admin,sysadmin]; POST:auth/role:[supervisor,admin,sysadmin]; PATCH:auth/role:[supervisor,admin,sysadmin] |  | `src/app/api/security/shifts/templates/route.ts:55` |
| `/api/security/stats` | GET | GET:auth/role:[supervisor,principal,hod,dean,admin,sysadmin] |  | `src/app/api/security/stats/route.ts:47` |

### /api/sos (10 files, 10 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/sos/[id]/cancel` | POST | POST:auth/role:[student] |  | `src/app/api/sos/[id]/cancel/route.ts:37` |
| `/api/sos/[id]/dispatch/[did]/accept` | POST | POST:auth/role:[operator,supervisor] |  | `src/app/api/sos/[id]/dispatch/[did]/accept/route.ts:20` |
| `/api/sos/[id]/dispatch/[did]/cleared` | POST | POST:auth/role:[operator,supervisor] |  | `src/app/api/sos/[id]/dispatch/[did]/cleared/route.ts:20` |
| `/api/sos/[id]/dispatch/[did]/decline` | POST | POST:auth/role:[operator,supervisor] |  | `src/app/api/sos/[id]/dispatch/[did]/decline/route.ts:30` |
| `/api/sos/[id]/dispatch/[did]/en_route` | POST | POST:auth/role:[operator,supervisor] |  | `src/app/api/sos/[id]/dispatch/[did]/en_route/route.ts:18` |
| `/api/sos/[id]/dispatch/[did]/on_scene` | POST | POST:auth/role:[operator,supervisor] |  | `src/app/api/sos/[id]/dispatch/[did]/on_scene/route.ts:18` |
| `/api/sos/[id]/note` | POST | POST:auth/role:[operator,supervisor,admin,sysadmin] |  | `src/app/api/sos/[id]/note/route.ts:20` |
| `/api/sos/[id]` | GET | GET:auth/role:[student,operator,supervisor,admin,sysadmin] |  | `src/app/api/sos/[id]/route.ts:50` |
| `/api/sos/me` | GET | GET:auth/role:[student,operator,supervisor,admin,sysadmin] |  | `src/app/api/sos/me/route.ts:33` |
| `/api/sos` | POST | POST:auth/role:[student] | Rate limit: 1 SOS per 60 seconds per student | `src/app/api/sos/route.ts:67` |

### /api/spatial-roster (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/spatial-roster` | GET | GET:auth |  | `src/app/api/spatial-roster/route.ts:116` |

### /api/staff (8 files, 8 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/staff/attendance-exceptions` | GET | GET:auth | GET /api/staff/attendanceexceptionsThin endpoint for the Vice Principal attendanceexceptions desk:today's staff attendance records broken in | `src/app/api/staff/attendance-exceptions/route.ts:132` |
| `/api/staff/attendance` | GET | GET:auth/role:[admin,sysadmin,hod,faculty,staff,principal,supervisor] | Fallback | `src/app/api/staff/attendance/route.ts:127` |
| `/api/staff/history` | GET | GET:auth/role:[admin,sysadmin,staff,faculty]/rl | GET /api/staff/history — the caller's own gate movement history, scopedto their own staff id (identity from the trusted auth context, never  | `src/app/api/staff/history/route.ts:41` |
| `/api/staff/my-day` | GET | GET:auth/role:[admin,sysadmin,staff,hod,supervisor,faculty]/rl | Thin, selfscoped "my duties" endpoint for the staff role.Returns { success, data: { myRecent, openRequests, dutyRoster } } — allderived from | `src/app/api/staff/my-day/route.ts:136` |
| `/api/staff/register` | GET | GET:auth/role:[admin,sysadmin,hod,operator,supervisor]/rl |  | `src/app/api/staff/register/route.ts:36` |
| `/api/staff/requests-status` | GET | GET:auth/role:[admin,sysadmin,staff,faculty]/rl | GET /api/staff/requestsstatus — the caller's own permission requests,scoped to their own staff id (identity from the trusted auth context).S | `src/app/api/staff/requests-status/route.ts:39` |
| `/api/staff/roster` | GET | GET:auth | /api/staff/roster — leadership-tier categorized staff roster with | `src/app/api/staff/roster/route.ts:276` |
| `/api/staff/stats` | GET | GET:auth/role:[admin,sysadmin,hod,faculty,staff]/rl | /api/staff/stats — staff (non-student) roster statistics for the sysadmin | `src/app/api/staff/stats/route.ts:138` |

### /api/status (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/status` | GET | GET:auth | GET /api/statusPublic, unauthenticated. Serves the /status page data:• live health — last 3 infra_snapshots + container health• incidents —  | `src/app/api/status/route.ts:99` |

### /api/students (12 files, 14 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/students/[id]/attendance` | GET | GET:auth | /api/students/[id]/attendance | `src/app/api/students/[id]/attendance/route.ts:62` |
| `/api/students/[id]/history` | GET | GET:auth/role:[admin,sysadmin,student]/rl | Extract the [roll] dynamic segment from the request URL. | `src/app/api/students/[id]/history/route.ts:66` |
| `/api/students/[id]/movement-stop` | POST | POST:auth/role:[admin,sysadmin,principal,supervisor,deputy_warden,hostel_manager,] | /api/students/[id]/movement-stop | `src/app/api/students/[id]/movement-stop/route.ts:136` |
| `/api/students/[id]/movements` | GET | GET:auth/role:[hod,dean,principal,vice_principal,supervisor,guardian,parent,admin,sysadmin,] | /api/students/[id]/movements | `src/app/api/students/[id]/movements/route.ts:46` |
| `/api/students/[id]/overview` | GET | GET:auth | /api/students/[id]/overview | `src/app/api/students/[id]/overview/route.ts:182` |
| `/api/students/[id]` | GET DELETE PATCH | GET:auth/role:[admin,sysadmin,student]/rl; DELETE:auth/role:[admin,sysadmin]; PATCH:auth/role:[admin,sysadmin] | Authorization Check: Admins and SysAdmins can view any student record | `src/app/api/students/[id]/route.ts:230` |
| `/api/students/me/class` | GET | GET:auth/role:[student,admin,sysadmin]/rl |  | `src/app/api/students/me/class/route.ts:29` |
| `/api/students/me/guardian` | GET | GET:auth |  | `src/app/api/students/me/guardian/route.ts:41` |
| `/api/students/qr-token` | GET | GET:auth/role:student | GET /api/students/qrtoken[?ttl=60]Mints a shortlived signed identity token (JWT, purpose=qr_verification).The gate scanner resolves it throu | `src/app/api/students/qr-token/route.ts:67` |
| `/api/students/register` | GET | GET:auth/role:[admin,sysadmin,principal,operator,supervisor,hod]/rl |  | `src/app/api/students/register/route.ts:46` |
| `/api/students` | GET | GET:auth/role:[admin,sysadmin,parent,guardian,principal,vice_principal,supervisor,hod,faculty]/rl | Warden/supervisor scoped roster query, via the Postgres service client:?scope=active&hostel=CSE> students not checked out, optional hostel b | `src/app/api/students/route.ts:169` |
| `/api/students/stats` | GET | GET:auth/role:[admin,sysadmin,hod,faculty,staff,supervisor]/rl | Parse filters from query params | `src/app/api/students/stats/route.ts:249` |

### /api/supervisor (25 files, 34 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/supervisor/assignees` | GET | GET:auth/role:[supervisor,admin,sysadmin,principal]/rl | GET /api/supervisor/assigneesThin readonly endpoint returning the operator + supervisor roster that asupervisor can route alerts to. Only in | `src/app/api/supervisor/assignees/route.ts:58` |
| `/api/supervisor/claim-codes` | GET POST DELETE | GET:auth/role:[supervisor,sysadmin]/rl; POST:auth/role:[supervisor,sysadmin]/rl; DELETE:auth/role:[supervisor,sysadmin]/rl | Supervisor gateclaim codes.POST /api/supervisor/claimcodes { gateId, label? }→ mint a onetime, humanreadable claim string for that gate. Onl | `src/app/api/supervisor/claim-codes/route.ts:216` |
| `/api/supervisor/coverage-summary` | GET | GET:auth |  | `src/app/api/supervisor/coverage-summary/route.ts:19` |
| `/api/supervisor/dashboard` | GET | GET:auth/role:[supervisor,principal,admin,sysadmin] | Current shift counts | `src/app/api/supervisor/dashboard/route.ts:217` |
| `/api/supervisor/escalations` | GET | GET:auth/role:[supervisor,admin,sysadmin,principal]/rl | GET /api/supervisor/escalationsThin readonly endpoint for the supervisor desk's "Escalation Centre" tab.Returns permission requests that are | `src/app/api/supervisor/escalations/route.ts:176` |
| `/api/supervisor/feedback` | GET POST | GET:auth/role:[supervisor,admin,sysadmin,principal]; POST:auth/role:[supervisor,admin,sysadmin,principal] |  | `src/app/api/supervisor/feedback/route.ts:35` |
| `/api/supervisor/gate-live` | GET | GET:auth/role:[supervisor,principal,admin,sysadmin] | GET /api/supervisor/gateliveReturns realtime gate occupancy, guards on post, and activity. | `src/app/api/supervisor/gate-live/route.ts:75` |
| `/api/supervisor/gates/devices/replace` | POST | POST:auth/role:[supervisor,admin,sysadmin] |  | `src/app/api/supervisor/gates/devices/replace/route.ts:58` |
| `/api/supervisor/gates/hardware-health` | GET | GET:auth/role:[supervisor,admin,sysadmin] |  | `src/app/api/supervisor/gates/hardware-health/route.ts:20` |
| `/api/supervisor/gates/headcount` | GET | GET:auth/role:[supervisor,principal,admin,sysadmin] |  | `src/app/api/supervisor/gates/headcount/route.ts:35` |
| `/api/supervisor/guard-posts/audit` | GET | GET:auth/role:[supervisor,admin,sysadmin] |  | `src/app/api/supervisor/guard-posts/audit/route.ts:17` |
| `/api/supervisor/guard-posts` | GET POST DELETE PATCH | GET:auth/role:[supervisor,admin,sysadmin]; POST:auth/role:[supervisor,admin,sysadmin]; DELETE:auth/role:[supervisor,admin,sysadmin]; PATCH:auth/role:[supervisor,admin,sysadmin] | Bind the gate to the operator so they know which gate they own. | `src/app/api/supervisor/guard-posts/route.ts:91` |
| `/api/supervisor/guards/live` | GET | GET:auth/role:[supervisor,admin,sysadmin] |  | `src/app/api/supervisor/guards/live/route.ts:27` |
| `/api/supervisor/retention` | GET | GET:auth/role:[supervisor,principal,admin,sysadmin] | GET /api/supervisor/retentionSupervisor shift performance stats, wins, and response time metrics. | `src/app/api/supervisor/retention/route.ts:90` |
| `/api/supervisor/security-presence/history` | GET | GET:auth/role:[supervisor,admin,sysadmin] |  | `src/app/api/supervisor/security-presence/history/route.ts:16` |
| `/api/supervisor/shift/history` | GET | GET:auth/role:[supervisor,principal,admin,sysadmin] | GET /api/supervisor/shift/historyReturns historical shift data for the supervisor: who worked when, which gates,attendance records, and shif | `src/app/api/supervisor/shift/history/route.ts:65` |
| `/api/supervisor/shift/live` | GET | GET:auth/role:[supervisor,principal,admin,sysadmin] | GET /api/supervisor/shift/liveRealtime shift status: which guards are on post, who has checked in,active alarms, and current gate assignment | `src/app/api/supervisor/shift/live/route.ts:57` |
| `/api/supervisor/shift` | GET POST | GET:auth/role:[supervisor,principal,admin,sysadmin]; POST:auth/role:[supervisor,principal,admin,sysadmin] | GET /api/supervisor/shiftReturns current shift status, guard coverage, and unresolved incidents.POST /api/supervisor/shiftCompletes a handov | `src/app/api/supervisor/shift/route.ts:92` |
| `/api/supervisor/team-roster` | GET | GET:auth/role:[supervisor,principal,admin,sysadmin] | GET /api/supervisor/teamrosterReturns every worker/security/staff member the supervisor oversees, with:Staff category (security / maintenanc | `src/app/api/supervisor/team-roster/route.ts:121` |
| `/api/supervisor/team/posts` | GET | GET:auth/role:[supervisor,principal,admin,sysadmin] | GET /api/supervisor/team/postsReturns guard posts / duty posts assigned to gates. | `src/app/api/supervisor/team/posts/route.ts:47` |
| `/api/supervisor/team/shifts` | GET | GET:auth/role:[supervisor,principal,admin,sysadmin] | GET /api/supervisor/team/shiftsReturns every worker/security/staff member the supervisor oversees,with their current status, gate assignment | `src/app/api/supervisor/team/shifts/route.ts:63` |
| `/api/supervisor/team/workers` | GET | GET:auth/role:[supervisor,principal,admin,sysadmin] | GET /api/supervisor/team/workersReturns every worker/security/staff member the supervisor oversees. | `src/app/api/supervisor/team/workers/route.ts:44` |
| `/api/supervisor/visitors/overstay` | GET | GET:auth/role:[supervisor,admin,sysadmin]/rl | /api/supervisor/visitors/overstay/route.ts | `src/app/api/supervisor/visitors/overstay/route.ts:43` |
| `/api/supervisor/visitors/pre-register` | GET POST | GET:auth/role:[operator,supervisor,admin,sysadmin,faculty,staff]; POST:auth/role:[operator,supervisor,admin,sysadmin,faculty,staff] |  | `src/app/api/supervisor/visitors/pre-register/route.ts:48` |
| `/api/supervisor/visitors/watchlist` | GET POST | GET:auth/role:[supervisor,admin,sysadmin]/rl; POST:auth/role:[supervisor,admin,sysadmin] | /api/supervisor/visitors/watchlist/route.ts | `src/app/api/supervisor/visitors/watchlist/route.ts:64` |

### /api/support (3 files, 5 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/support/tickets/[id]/comments` | GET POST | GET:auth/role:[sysadmin,admin,operator,faculty,student,parent,principal,staff]; POST:auth/role:[sysadmin,admin,operator,faculty,student,parent,principal,staff] |  | `src/app/api/support/tickets/[id]/comments/route.ts:84` |
| `/api/support/tickets/[id]` | PATCH | PATCH:auth/rl |  | `src/app/api/support/tickets/[id]/route.ts:123` |
| `/api/support/tickets` | GET POST | GET:auth/role:[sysadmin,admin,operator,faculty,student,parent,principal,staff]; POST:auth/role:[sysadmin,admin,operator,faculty,student,parent,principal,staff] |  | `src/app/api/support/tickets/route.ts:75` |

### /api/system (1 files, 2 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/system/config` | GET PATCH | GET:auth/role:[admin,sysadmin]/rl; PATCH:auth/role:[admin,sysadmin]/rl | Helper: always return defaultConfig on any missing/invalid DB payload | `src/app/api/system/config/route.ts:129` |

### /api/teaching-bindings (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/teaching-bindings` | GET | GET:auth |  | `src/app/api/teaching-bindings/route.ts:50` |

### /api/telegram (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/telegram/webhook` | POST | POST:auth | Query helper that uses the telegram pool when TELEGRAM_DATABASE_URL is set,otherwise falls back to the main pool (current behavior). | `src/app/api/telegram/webhook/route.ts:219` |

### /api/traits (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/traits/context` | GET | GET:auth | /api/traits/context/route.ts | `src/app/api/traits/context/route.ts:17` |

### /api/users (9 files, 13 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/users/[id]` | DELETE PATCH | DELETE:auth/role:[admin,sysadmin]; PATCH:auth/role:[admin,sysadmin] | null handled separately in setUserFlag | `src/app/api/users/[id]/route.ts:525` |
| `/api/users/bulk-graduate` | POST | POST:auth/role:sysadmin | POST /api/users/bulkgraduateBody: { rolls: string[], graduationYear?: number }Marks ACTIVE students as graduated in a single pass:student_de | `src/app/api/users/bulk-graduate/route.ts:181` |
| `/api/users/bulk/commit` | POST | POST:auth/role:[admin,sysadmin] |  | `src/app/api/users/bulk/commit/route.ts:61` |
| `/api/users/bulk` | POST | POST:auth/role:[admin,sysadmin]/rl | Support CsvBulkImporter two-phase actions | `src/app/api/users/bulk/route.ts:176` |
| `/api/users/bulk/validate` | POST | POST:auth/role:[admin,sysadmin] | Classify rows whose ROLL already exists in the DB as "skipped" (they areleft untouched — bulk import never updates an existing student). The | `src/app/api/users/bulk/validate/route.ts:76` |
| `/api/users/lookup` | GET | GET:auth/role:admin |  | `src/app/api/users/lookup/route.ts:125` |
| `/api/users/me/export` | GET POST | GET:auth/rl; POST:auth/rl |  | `src/app/api/users/me/export/route.ts:50` |
| `/api/users/me/gate` | PATCH | PATCH:auth | PATCH /api/users/me/gateSelfscoped operator gate binding.Operator role onlyBody: { gateId }409 if user already has a gate (prevents midshift | `src/app/api/users/me/gate/route.ts:19` |
| `/api/users` | GET POST PATCH | GET:auth/role:[admin,sysadmin]/rl; POST:auth/role:[admin,sysadmin]/rl; PATCH:auth/role:[admin,sysadmin]/rl | GET /api/usersList all users (admin/sysadmin only) | `src/app/api/users/route.ts:572` |

### /api/visitors (8 files, 10 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/visitors/[id]/check-in` | POST | POST:auth |  | `src/app/api/visitors/[id]/check-in/route.ts:49` |
| `/api/visitors/[id]/check-out` | POST | POST:auth |  | `src/app/api/visitors/[id]/check-out/route.ts:45` |
| `/api/visitors/[id]` | GET | GET:auth |  | `src/app/api/visitors/[id]/route.ts:38` |
| `/api/visitors/freeze` | POST | POST:auth/role:[admin,sysadmin,principal,supervisor]/rl | POST /api/visitors/freeze — pause visitor intake campuswide.Toggles system_config key `visitor_intake_frozen`; the visitorregistration/check | `src/app/api/visitors/freeze/route.ts:47` |
| `/api/visitors/me/check-in` | POST | POST:auth/role:[visitor] | /api/visitors/me/check-in — self-scoped visitor check-in. The operator gate | `src/app/api/visitors/me/check-in/route.ts:36` |
| `/api/visitors/me/check-out` | POST | POST:auth/role:[visitor] | /api/visitors/me/check-out — self-scoped visitor check-out (thin wrapper | `src/app/api/visitors/me/check-out/route.ts:30` |
| `/api/visitors/mine` | GET | GET:auth/role:[visitor,operator,admin,sysadmin]/rl | Selfscoped visitor log access. /api/visitors is operator/adminscoped andlists every active pass; this thin endpoint returns only the calling | `src/app/api/visitors/mine/route.ts:163` |
| `/api/visitors` | GET POST PUT | GET:auth/role:[operator,admin,sysadmin,visitor]/rl; POST:auth/role:[operator,admin,sysadmin]/rl; PUT:auth/role:[operator,admin,sysadmin]/rl |  | `src/app/api/visitors/route.ts:116` |

### /api/voice (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/voice/interpret` | POST | POST:auth/role:[admin,sysadmin,operator,supervisor]/rl |  | `src/app/api/voice/interpret/route.ts:19` |

### /api/vp (6 files, 7 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/vp/academics` | GET | GET:auth/role:[vice_principal,principal,admin,sysadmin] | Department breakdown: joining departments with users, employee_details (for HOD), and movement_logs (for today's attenda | `src/app/api/vp/academics/route.ts:261` |
| `/api/vp/bridge` | GET POST | GET:auth/role:[...BRIDGE_ROLES]; POST:auth/role:[...BRIDGE_ROLES] |  | `src/app/api/vp/bridge/route.ts:81` |
| `/api/vp/dashboard` | GET | GET:auth/role:[vice_principal,principal,admin,sysadmin] | Counts: pending, escalated, today's decisions at VP stage | `src/app/api/vp/dashboard/route.ts:230` |
| `/api/vp/history` | GET | GET:auth/role:[vice_principal,principal,admin,sysadmin] | Totals over the range | `src/app/api/vp/history/route.ts:132` |
| `/api/vp/hostel-summary` | GET | GET:auth/role:[vice_principal,principal,admin,sysadmin] |  | `src/app/api/vp/hostel-summary/route.ts:55` |
| `/api/vp/retention` | GET | GET:auth/role:[vice_principal,principal,admin,sysadmin] |  | `src/app/api/vp/retention/route.ts:42` |

### /api/webhooks (3 files, 3 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/webhooks/alertmanager` | POST | POST:auth | Verify the Bearer token Alertmanager attaches to every webhook call.Two distinct failure modes, kept distinct on purpose:token not configure | `src/app/api/webhooks/alertmanager/route.ts:105` |
| `/api/webhooks/sbicollect` | POST | POST:auth/role:[admin,sysadmin,principal]/rl | POST /api/webhooks/sbicollect — idempotent SBI Collect / UPI challan ingress.Inserts `idempotency_key = utr_number` into `processed_events`( | `src/app/api/webhooks/sbicollect/route.ts:105` |
| `/api/webhooks/sms` | POST | POST:auth | MSG91 delivery receipt webhook.Configure in the MSG91 dashboard → Settings → Webhooks:URL = https://monitor.ucej.in/api/webhooks/smsSecret = | `src/app/api/webhooks/sms/route.ts:15` |

### /api/workers (8 files, 12 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/workers/assignments` | GET POST | GET:auth/role:[worker,supervisor,hostel_manager,principal,admin,sysadmin]; POST:auth/role:[admin,principal,hostel_manager,supervisor,sysadmin] |  | `src/app/api/workers/assignments/route.ts:68` |
| `/api/workers/attendance` | GET POST DELETE | GET:auth/role:[worker,supervisor,hostel_manager,principal,admin,sysadmin]; POST:auth/role:[worker,supervisor,hostel_manager,principal,admin,sysadmin]; DELETE:auth/role:[worker] |  | `src/app/api/workers/attendance/route.ts:93` |
| `/api/workers/my-shift` | GET | GET:auth/role:[admin,sysadmin,worker,supervisor]/rl | Thin, selfscoped "my shift" endpoint for the worker role.Returns { success, data: { myShift, myRecent, openWorkOrders, todayShifts } }— deri | `src/app/api/workers/my-shift/route.ts:63` |
| `/api/workers/my-work-orders` | GET | GET:auth/role:[admin,sysadmin,worker,supervisor]/rl | Thin, assignmentscoped workorders endpoint for the worker role.Returns { success, data: { open, recentlyClosed, totalOpen } } — theworker's  | `src/app/api/workers/my-work-orders/route.ts:68` |
| `/api/workers/my-work` | GET | GET:auth/role:[admin,sysadmin,worker,supervisor]/rl | Thin, assignmentscoped "my work" endpoint for the worker role.Returns { success, data: { tasks, completedLastWeek, todayShift } } — theworke | `src/app/api/workers/my-work/route.ts:72` |
| `/api/workers/personal-history` | GET | GET:auth/role:[admin,sysadmin,worker,supervisor]/rl | Thin, personalscoped history endpoint for the worker role.Returns { success, data: { shifts, recentWork, totals } } — theworker's own past s | `src/app/api/workers/personal-history/route.ts:73` |
| `/api/workers/shifts` | GET | GET:auth/role:[admin,sysadmin,caretaker,supervisor]/rl | Assuming 8 AM start | `src/app/api/workers/shifts/route.ts:96` |
| `/api/workers/types` | GET POST | GET:auth/role:[worker,supervisor,hostel_manager,principal,admin,sysadmin]; POST:auth/role:[admin,principal,hostel_manager,supervisor,sysadmin] |  | `src/app/api/workers/types/route.ts:39` |

### /api/ws (1 files, 1 handlers)

| Endpoint | Method | Auth/Roles | Purpose | Source |
|---|---|---|---|---|
| `/api/ws` | GET | GET:auth **501** | WebSocket endpoint for realtime gate monitoring.The real WebSocket is proxied by Caddy to a separate service.This route exists only so Next. | `src/app/api/ws/route.ts:8` |

## Not-implemented / stub / empty endpoints
- `/api/admin/jobs/[id]/run` — NOT_IMPLEMENTED; 501
- `/api/auth/lock` — public
- `/api/auth/login` — public
- `/api/auth/passkeys/authenticate/options` — public
- `/api/hostel-roster` — EMPTY_FILE
- `/api/sysadmin/backup-repo` — EMPTY_FILE
- `/api/sysadmin/recovery` — EMPTY_FILE
- `/api/sysadmin/storage-devices` — EMPTY_FILE
- `/api/sysadmin/usb-discovery` — EMPTY_FILE
- `/api/ws` — 501

- **501 responses (verified)**: `/api/ws` — returns HTTP 501 (WebSocket/SSE not supported on its transport); `/api/admin/jobs/[id]/run` — 501 NOT_IMPLEMENTED for jobs without an executable implementation.
- **No demo-gated endpoints**: 'demo' strings in route files are comments or demo-data scrubbing, never feature gates.
- The other grep hits for '501' in route files are substring matches on DB error code 42501 (RLS block) or roll numbers (e.g. `24JJ1A0501`) — not 501 responses.

## Totals: 1108 route files, 1400 exported handlers, 5 empty route files.