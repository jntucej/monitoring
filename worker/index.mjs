import http from "node:http";
import { handleFalcoWebhook } from './webhooks/falco_receiver.js';
import { getQueueDepths } from './jobs/dispatch_notifications.js';

// Worker health probe: the compose healthcheck (and any orchestrator) hits
// /health on 3001. Keep the process alive and report readiness. The rate-limit
// cleanup interval (imported above) plus the postCronEndpoint helper below are
// the worker's actual work; this listener exists so the container can report
// healthy rather than staying stuck in "starting" forever.
const WORKER_PORT = Number(process.env.WORKER_PORT || 3001);

const worker = http.createServer(async (req, res) => {
  if (req.url === "/health" || req.url === "/") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "healthy", uptime: process.uptime() }));
    return;
  }

  // Prometheus text exposition: notification queue depths (pending/processing/
  // failed). A stalled dispatcher shows up here before users complain.
  if (req.url === "/metrics" && req.method === "GET") {
    try {
      const depths = await getQueueDepths();
      const lines = [
        "# HELP gate_notification_queue_depth Rows in notification queue by status",
        "# TYPE gate_notification_queue_depth gauge",
      ];
      for (const [table, byStatus] of Object.entries(depths)) {
        const queueName = table.replace('notification_', '').replace('_queue', '');
        for (const [status, count] of Object.entries(byStatus)) {
          lines.push(`gate_notification_queue_depth{queue="${queueName}",status="${status}"} ${count}`);
        }
      }
      res.writeHead(200, { "Content-Type": "text/plain; version=0.0.4" });
      res.end(lines.join("\n") + "\n");
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: String(err) }));
    }
    return;
  }

  // SOAR webhook: Falcosidekick POSTs critical Falco alerts here. The
  // handler isolates the container, locks the account, records the action
  // in operator_actions, and alerts on Telegram.
  if (req.url === "/falco-webhook" && req.method === "POST") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        handleFalcoWebhook(payload, res).catch((err) => {
          console.error("[worker] falco webhook handler error:", err.message);
          res.writeHead(500).end("handler error");
        });
      } catch {
        res.writeHead(400).end("invalid JSON");
      }
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
});

worker.listen(WORKER_PORT, () => {
  console.log(`[worker] health + SOAR listener on :${WORKER_PORT}`);
});

async function postCronEndpoint(path) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://web:3000";
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error(`[worker] CRON_SECRET missing — refusing to call ${path}`);
    throw new Error("CRON_SECRET not set");
  }
  const requestId = crypto.randomUUID();
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-request-id": requestId,
      Authorization: `Bearer ${secret}`,
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`[worker] ${path} → ${res.status} ${text.slice(0, 200)}`);
  }
  return res.json().catch(() => ({}));
}

import { getWorkerDbPool } from './db.js';
import pg from 'pg';
import auditLogRotation from './jobs/audit_log_rotation.js';
import cleanupMovementLogs from './jobs/cleanup_movement_logs.js';
import dispatchNotifications from './jobs/dispatch_notifications.js';
import retryNotifications from './jobs/retry_notifications.js';
import cleanupEphemeral from './jobs/cleanup_ephemeral.js';
import hardDeleteExpired from './jobs/hard_delete_expired.js';
import sloSnapshot from './jobs/slo_snapshot.js';
import { startOperatorActionListener, runOperatorActionMaintenance } from './jobs/operator_actions.js';
import { opsAgentServer } from './ops-agent.mjs';
import { runMessSecretRotate } from './jobs/mess_secret_rotate.js';
import { runMessConversionTrack } from './jobs/mess_conversion_track.js';
import { runSosLease } from './jobs/sos_lease.js';
import { runSosEscalate } from './jobs/sos_escalate.js';
import { runGuardPingCheck } from './jobs/guard_ping_check.js';
import { runShiftAutoClose } from './jobs/shift_auto_close.js';
import { runFeedExpire } from './jobs/feed_expire.js';
import { runCampusLifecycleSweep } from './jobs/campus_lifecycle.js';
import { runRetentionColdArchive } from "./jobs/retention_cold_archive.js";
import { runOutboxRelay } from "./jobs/outbox_relay.js";
import { runIntegrityCheckConsumer } from "./jobs/integrity_check_consumer.js";
import { runRegistrationProvisioning } from "./jobs/registration_provisioning.js";
import { runDeadlineSweep } from "./jobs/deadline_sweep.js";
import { runAgentLoop } from "./jobs/agent_loop.js";
import runAgentExecutionDispatcher from "./jobs/agent_execution_dispatcher.js";
import { autopilotOutboxRelayRun } from "./jobs/autopilot_outbox_relay.js";
import { runAchievementAuto } from './jobs/achievement_auto.js';
import { runLeaderboardRefresh } from './jobs/leaderboard_refresh.js';
import { runPresenceReconcile } from './jobs/presence_reconcile.js';
import chatGroupSync from './jobs/chat_group_sync.js';
import collectInfraSnapshot from './jobs/infra_snapshot_collector.js';
import runInfraForecaster from './jobs/infra_forecaster.js';
import completeRearmRequests from './jobs/rearm_automation_controls.js';
import runBackupMaintenance from './jobs/backup_maintenance.js';
import confirmationSla from './jobs/confirmation_sla.js';
import messPollClose from './jobs/mess_poll_close.js';
import messAnomalyDaily from './jobs/mess_anomaly_daily.js';
import sentinelSweep from './jobs/sentinel_sweep.js';
import attendanceSubThresholdAlert from './jobs/attendance_sub_threshold.js';
import dueDateReminders from './jobs/due_date_reminders.js';

/**
 * Job heartbeat sentinel: after each scheduled run, upsert a row in
 * worker_job_heartbeats so an external checker (sysadmin jobs API, a
 * Prometheus alert, or a host-level cron) can detect a job that silently
 * stopped running. The dead-man's-switch pattern: a stale heartbeat is the
 * failure signal, not a successful run.
 */
async function writeJobHeartbeat(name, ok, err) {
  try {
    const pool = getWorkerDbPool();
    await pool.query(
      `INSERT INTO public.worker_job_heartbeats (job_name, last_run_at, last_status, last_error, runs_total)
       VALUES ($1, NOW(), $2, $3, 1)
       ON CONFLICT (job_name) DO UPDATE SET
         last_run_at = NOW(),
         last_status = $2,
         last_error  = $3,
         runs_total  = public.worker_job_heartbeats.runs_total + 1`,
      [name, ok ? 'ok' : 'error', ok ? null : (err?.message ?? String(err)).slice(0, 500)]
    );
    // Paste #15 Level 8: also write an audit_logs row so the post-recovery
    // verification script (verify-post-recovery.sh) can check
    // `SELECT max(created_at) FROM audit_logs WHERE action='WORKER_HEARTBEAT'`
    // without depending on the worker_job_heartbeats table.
    await pool.query(
      `INSERT INTO public.audit_logs (action, details)
       VALUES ('WORKER_HEARTBEAT', $1::jsonb)`,
      [JSON.stringify({ job: name, status: ok ? 'ok' : 'error' })]
    );
  } catch (hbErr) {
    // Heartbeat write failure must not take down the job run.
    console.error(`[worker] heartbeat write failed for ${name}:`, hbErr);
  }
}

// Periodic maintenance jobs run as cron-style intervals in the worker.
// Each job is idempotent and fail-safe: a single failure logs and continues.

async function cleanupRateLimits() {
  const pool = getWorkerDbPool();
  await pool.query('SELECT public.cleanup_rate_limits()');
}

// Advisory-lock-wrapped job runner: only one worker may run a given job at a
// time (multi-replica safe). A per-job error is logged and never blocks the
// remaining jobs.
// Advisory locks are session-scoped: the lock lives on the exact backend
// that acquires it. Pooling each job's lock on the shared work pool
// (max: 5) starved the pool under the ~35-job/minute cadence — every
// job pinned a client for its whole run, so new jobs timed out waiting
// for a free client ("timeout exceeded when trying to connect").
//
// Fix: run lock bookkeeping on ONE dedicated client, separate from the
// work pool. The work pool stays free for fn() and writeJobHeartbeat();
// the lock + unlock happen on the same session, so no "you don't own a
// lock of type ExclusiveLock" warnings and no concurrent-unlock race.
let lockClient = null;
let lockClientReady = null;
function getLockClient() {
  if (!lockClient) {
    // A single long-lived client reserved for advisory lock bookkeeping.
    // Reused across every runJob call; the lock is acquired + released
    // on this same session, so it never races with a concurrent session.
    const connectionString =
      process.env.DATABASE_URL ||
      `postgres://${process.env.POSTGRES_USER || 'postgres'}:${encodeURIComponent(
        process.env.POSTGRES_PASSWORD || 'postgres'
      )}@${process.env.POSTGRES_HOST || '127.0.0.1'}:${process.env.POSTGRES_PORT || '5432'}/${process.env.POSTGRES_DB || 'gate_monitor'}`;
    lockClient = new pg.Client({ connectionString });
    lockClientReady = lockClient.connect().then(() => lockClient).catch((err) => {
      lockClient = null;
      lockClientReady = null;
      console.error('[worker] lock-client connect error:', err.message);
      throw err;
    });
  }
  return lockClientReady;
}

async function runJob(name, fn) {
  const pool = getWorkerDbPool();
  let acquired = false;
  let client = null;
  try {
    client = await getLockClient();
    const { rows } = await client.query(
      "SELECT pg_try_advisory_lock(hashtext($1)) AS locked",
      [`worker:${name}`]
    );
    acquired = Boolean(rows[0]?.locked);
    if (!acquired) {
      console.log(`[worker] ${name} skipped — another worker holds the lock`);
      return;
    }
    const startedAt = Date.now();
    let jobError = null;
    try {
      await fn();
    } catch (err) {
      jobError = err;
    }
    await writeJobHeartbeat(name, !jobError, jobError);
    console.log(`[worker] ${name} finished in ${Date.now() - startedAt}ms${jobError ? ` (error: ${jobError.message})` : ''}`);
    // Release on the SAME session that acquired the lock.
    await client.query("SELECT pg_advisory_unlock(hashtext($1))", [`worker:${name}`]);
    acquired = false;
    if (jobError) {
      console.error(`[worker] ${name} failed:`, jobError);
    }
  } catch (err) {
    if (acquired && client) {
      try { await client.query("SELECT pg_advisory_unlock(hashtext($1))", [`worker:${name}`]); } catch {}
    }
    await writeJobHeartbeat(name, false, err);
    console.error(`[worker] ${name} lock/run error:`, err.message);
  }
}

async function rotateAuditLogs() {
  await auditLogRotation();
}

const jobs = [
  { name: 'rate-limit-cleanup', ms: 5 * 60 * 1000, run: () => runJob('rate-limit-cleanup', cleanupRateLimits) },
  { name: 'notification-dispatch', ms: 30 * 1000, run: () => runJob('notification-dispatch', dispatchNotifications) },
  { name: 'notification-retry', ms: 5 * 60 * 1000, run: () => runJob('notification-retry', retryNotifications) },
  { name: 'cleanup-ephemeral', ms: 15 * 60 * 1000, run: () => runJob('cleanup-ephemeral', cleanupEphemeral) },
  { name: 'audit-log-rotation', ms: 60 * 60 * 1000, run: () => runJob('audit-log-rotation', rotateAuditLogs) },
  { name: 'cleanup-movement-logs', ms: 24 * 60 * 60 * 1000, run: () => runJob('cleanup-movement-logs', cleanupMovementLogs) },
  { name: 'hard-delete-expired', ms: 60 * 60 * 1000, run: () => runJob('hard-delete-expired', hardDeleteExpired) },
  { name: 'operator-action-maintenance', ms: 5 * 60 * 1000, run: () => runJob('operator-action-maintenance', async () => {
    await runOperatorActionMaintenance();
  }) },
  { name: 'infra-snapshot', ms: 60 * 1000, run: () => runJob('infra-snapshot', collectInfraSnapshot) },
  { name: 'infra-forecaster', ms: 5 * 60 * 1000, run: () => runJob('infra-forecaster', runInfraForecaster) },
  // Batch I3: SLO snapshot — evaluate each active SLO's PromQL query and
  // record availability/burn_rate into public.slo_snapshots.
  { name: 'slo-snapshot', ms: 5 * 60 * 1000, run: () => runJob('slo-snapshot', sloSnapshot) },
  // Batch J2: dual-control re-arm — complete rearm requests that have two
  // distinct approvals and flip the auto_* automation_controls back on.
  { name: 'rearm-automation-controls', ms: 60 * 1000, run: () => runJob('rearm-automation-controls', completeRearmRequests) },
  // Academic/Hostel/Mess subsystems (20270131000005–08):
  //  - confirmation SLA: escalate overdue permission stages (reads
  //    ops_rules('leave_threshold','auto_escalation')).
  //  - mess poll close: finalize interest polls at closes_at, notify committee.
  //  - mess anomaly: flag scripted / reverse-engineered scan patterns.
  { name: 'confirmation-sla', ms: 5 * 60 * 1000, run: () => runJob('confirmation-sla', confirmationSla) },
  { name: 'mess-poll-close', ms: 1 * 60 * 1000, run: () => runJob('mess-poll-close', messPollClose) },
  { name: 'mess-anomaly-daily', ms: 60 * 60 * 1000, run: () => runJob('mess-anomaly-daily', messAnomalyDaily) },
  // Sentinel security sweep (20271231000003): evaluate active sentinel_rules
  // against live operational tables every 5m; upserts security_incidents.
  // Read-only vs Gate data; writes only to sentinel's own tables.
  { name: 'sentinel-sweep', ms: 5 * 60 * 1000, run: () => runJob('sentinel-sweep', sentinelSweep) },
  // Student academic / hostel / mess reminder jobs (20270131000047-49):
  //  - attendance-sub-threshold: nightly flag students below 75% (+ 75–78% warn)
  //    to the student + their registered guardian.
  //  - due-date-reminders: hourly reminders for assignments / library / fees /
  //    mess opt-out cutoffs due within 24h, quiet-hours aware (in_app only).
  { name: 'attendance-sub-threshold', ms: 24 * 60 * 60 * 1000, run: () => runJob('attendance-sub-threshold', attendanceSubThresholdAlert) },
  { name: 'due-date-reminders', ms: 60 * 60 * 1000, run: () => runJob('due-date-reminders', dueDateReminders) },
  { name: 'mess-secret-rotate', ms: 6 * 60 * 60 * 1000, run: () => runJob('mess-secret-rotate', runMessSecretRotate) },
  { name: 'mess-conversion-track', ms: 15 * 60 * 1000, run: () => runJob('mess-conversion-track', runMessConversionTrack) },
  { name: 'sos-lease', ms: 30 * 1000, run: () => runJob('sos-lease', runSosLease) },
  { name: 'sos-escalate', ms: 30 * 1000, run: () => runJob('sos-escalate', runSosEscalate) },
  { name: 'guard-ping-check', ms: 2 * 60 * 1000, run: () => runJob('guard-ping-check', runGuardPingCheck) },
  { name: 'shift-auto-close', ms: 5 * 60 * 1000, run: () => runJob('shift-auto-close', runShiftAutoClose) },
  { name: 'feed-expire', ms: 15 * 60 * 1000, run: () => runJob('feed-expire', runFeedExpire) },
  { name: 'achievement-auto', ms: 24 * 60 * 60 * 1000, run: () => runJob('achievement-auto', runAchievementAuto) },
  { name: 'leaderboard-refresh', ms: 60 * 60 * 1000, run: () => runJob('leaderboard-refresh', runLeaderboardRefresh) },
  { name: 'presence-reconcile', ms: 5 * 60 * 1000, run: () => runJob('presence-reconcile', runPresenceReconcile) },
  // Student Communication Hub: keep class/department/global student groups
  // wired to their student audiences (runs every 5 min; idempotent).
  { name: 'chat-group-sync', ms: 5 * 60 * 1000, run: () => runJob('chat-group-sync', chatGroupSync) },
  // Backup & Maintenance Center (20270131000037):
  { name: 'backup-maintenance', ms: 30 * 60 * 1000, run: () => runJob('backup-maintenance', runBackupMaintenance) },
  // Campus OS lifecycle: auto-expire announcements + tombstone archived KB chunks.
  { name: 'campus-lifecycle', ms: 5 * 60 * 1000, run: () => runJob('campus-lifecycle', runCampusLifecycleSweep) },
  // Hot->cold retention sweep (1-yr hot audit -> 8-yr cold R2 ledger; windows read from JSONB policy).
  { name: 'retention-cold-archive', ms: 60 * 60 * 1000, run: () => runJob('retention-cold-archive', runRetentionColdArchive) },
  // Transactional outbox relay: claims PENDING rows, pushes to SSE/Redis,
  // marks SENT. Exponential backoff + DEAD_LETTER after 5 retries.
  { name: 'outbox-relay', ms: 30 * 1000, run: () => runJob('outbox-relay', runOutboxRelay) },
  // DB-trigger integrity checks: claims INTEGRITY_CHECK_REQUIRED outbox rows
  // (enqueued by the thin fn_enqueue_integrity_check triggers) and runs the
  // scoped reconcile on the web side — detect → persist → route → notify.
  { name: 'integrity-check-consumer', ms: 30 * 1000, run: () => runJob('integrity-check-consumer', runIntegrityCheckConsumer) },
  // Registration & roster provisioning: syncs verified/grouped/mutated
  // registration outbox events into student_details.year/section so the
  // faculty roll-call / lab-batch / attendance views stay consistent.
  { name: 'registration-provisioning', ms: 60 * 1000, run: () => runJob('registration-provisioning', runRegistrationProvisioning) },
  // Deadline watch sweep: curfew breaches + SLA escalations + calendar rollovers.
  { name: 'deadline-sweep', ms: 60 * 1000, run: () => runJob('deadline-sweep', runDeadlineSweep) },
  // Agent feedback loop: abstention clustering + LLM circuit-breaker.
  { name: 'agent-loop', ms: 5 * 60 * 1000, run: () => runJob('agent-loop', runAgentLoop) },
  // AUTOPILOT outbox bridge: publishes unpublished autopilot_runtime events
  // into gate_monitor.domain_outbox (cross-DB, at-least-once).
  { name: 'autopilot-outbox-bridge', ms: 30 * 1000, run: () => runJob('autopilot-outbox-bridge', autopilotOutboxRelayRun) },
  // Agent execution dispatcher: claims QUEUED agent_executions (FOR UPDATE SKIP
  // LOCKED), drives the observed state machine (queued→starting→running→
  // completed/failed), enforces budgets, honours cancellation intent, and
  // recovers stuck executions. Execution plane for the agent control plane.
  { name: 'agent-execution-dispatcher', ms: 15 * 1000, run: () => runJob('agent-execution-dispatcher', runAgentExecutionDispatcher) },
];

// The pg LISTEN channel for operator_action_pending is a dedicated client
// (not a pooled connection) so a long-lived LISTEN never competes with the
// jobs that share the 5-connection worker pool. Start it once; the loop
// re-listens on disconnect.
startOperatorActionListener().catch((err) => {
  console.error('[worker] operator-actions listener failed to start:', err.message);
});

// --- UniversityOS autonomous layer (merged in-app; source: universityos/) ---
// Closed-loop execution: a read-only gate snapshot (worker/universityos.js)
// runs every cycle, and its result is wired into the agent trace feed so
// the agent command center shows what the autonomous layer observed —
// the universityos repo is now part of THIS product, not a separate one.
import { snapshot as universityosSnapshot } from "./universityos.js";

async function universityosClosedLoopRun() {
  const pool = getWorkerDbPool();
  try {
    const snap = await universityosSnapshot(pool);
    const started = Date.now();
    await pool
      .query(
        `INSERT INTO public.agent_traces
           (request_id, session_id, user_id, actor_role, lane, tool_name, tool_status,
            knowledge_match_type, draft_emitted, latency_ms)
         VALUES ($1, $2, NULL, $3, 'tool', 'universityos-gate-snapshot', $4, NULL, false, $5)`,
        [
          `uni-${Date.now()}`,
          null,
          "system",
          snap.errors.length === 0 ? "ok" : "error",
          Math.max(0, Date.now() - started),
        ],
      )
      .catch((e) => console.warn("[universityos-closed-loop] trace persist failed:", e?.message ?? e));
    console.log(`[agent-loop] universityos closed-loop snapshot ok (errors=${snap.errors.length})`);
  } catch (err) {
    console.warn("[agent-loop] universityos closed-loop snapshot failed:", err?.message ?? err);
  }
}

jobs.push({
  name: "universityos-closed-loop",
  ms: 5 * 60 * 1000,
  run: () => runJob("universityos-closed-loop", universityosClosedLoopRun),
});

for (const job of jobs) {
  job.run(); // run once on start (idempotent); then repeat on interval
  setInterval(job.run, job.ms);
}

console.log(
  `[worker] scheduled jobs: ${jobs.map((j) => `${j.name} (${j.ms / 60000}m)`).join(', ')}`
);

// Start the restricted operations agent (binds to 127.0.0.1:3002).
// It is started here so that a crash in the main worker loop does not
// take down the ops agent, and so the health check on 3002 covers it.
console.log('[worker] ops-agent started on 127.0.0.1:3002');

