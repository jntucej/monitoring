/**
 * Integrity check consumer (DB-trigger path, audit 2026-12-29 Phase 2).
 *
 * The thin DB triggers (fn_enqueue_integrity_check) enqueue INTEGRITY_CHECK_REQUIRED
 * rows into domain_outbox whenever users / student_details / faculty_assignments /
 * class_rosters change — including raw `psql` inserts (zero blind spots).
 *
 * This consumer (30s, FOR UPDATE SKIP LOCKED) claims those rows and asks the
 * WEB side to run the SCOPED integrity reconcile via the cron endpoint:
 * detect → upsert integrity_issues (detected_source='DB_TRIGGER') → route to
 * the owning role → notify the owner on new/reopened/resolved transitions.
 *
 * Business logic stays in TS (detectors, owner routing, notifications);
 * this job is transport + orchestration only — same split as outbox_relay.js.
 *
 * Crash-safety: rows stuck in PROCESSING past STUCK_RECOVERY_MINUTES are
 * requeued so the queue never dead-locks. Backoff mirrors the outbox relay
 * (exponential, DEAD_LETTER after 5 attempts).
 */

import { getWorkerDbPool } from "../db.js";

const MAX_BATCH = 20;
const STUCK_RECOVERY_MINUTES = 5;
const MAX_RETRIES = 5;
const WEB_BASE = process.env.NEXT_PUBLIC_APP_URL || "http://web:3000";

async function recoverStuck(pool) {
  const { rows } = await pool.query(
    `UPDATE public.domain_outbox
        SET status = 'PENDING', next_retry_at = NOW()
      WHERE event_type = 'INTEGRITY_CHECK_REQUIRED'
        AND status = 'PROCESSING'
        AND processed_at IS NULL
        AND created_at < NOW() - make_interval(mins => $1)
      RETURNING id`,
    [STUCK_RECOVERY_MINUTES],
  );
  return rows.length;
}

/** Claim due INTEGRITY_CHECK_REQUIRED rows (SKIP LOCKED — multi-replica safe). */
async function claimBatch(pool, limit) {
  const { rows } = await pool.query(
    `UPDATE public.domain_outbox
        SET status = 'PROCESSING'
      WHERE id IN (
        SELECT id FROM public.domain_outbox
         WHERE event_type = 'INTEGRITY_CHECK_REQUIRED'
           AND status = 'PENDING'
           AND next_retry_at <= NOW()
         ORDER BY created_at
         LIMIT $1
         FOR UPDATE SKIP LOCKED
      )
      RETURNING id, payload, attempts`,
    [limit],
  );
  return rows;
}

async function markSent(pool, id) {
  await pool.query(
    `UPDATE public.domain_outbox SET status = 'SENT', processed_at = NOW() WHERE id = $1`,
    [id],
  );
}

async function markRetry(pool, row, err) {
  const attempts = Number(row.attempts) + 1;
  const backoffSec = Math.min(300, 10 * 2 ** (attempts - 1));
  const dead = attempts >= MAX_RETRIES;
  await pool.query(
    `UPDATE public.domain_outbox
        SET attempts = $2, status = $3,
            next_retry_at = NOW() + ($4 || ' seconds')::interval,
            last_error = $5
      WHERE id = $1`,
    [row.id, attempts, dead ? "DEAD_LETTER" : "PENDING", String(backoffSec), String(err.message || err).slice(0, 500)],
  );
  return dead;
}

/**
 * Run the scoped reconcile on the web side. All entities in the batch are
 * sent in one call (reconcile is idempotent + transition-notifying).
 */
async function runScopedReconcile(entityIds) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    const e = new Error("CRON_SECRET not set on worker; cannot call integrity reconcile");
    e.code = "NO_SECRET";
    throw e;
  }
  const res = await fetch(`${WEB_BASE}/api/cron/integrity-reconcile`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-cron-secret": cronSecret },
    body: JSON.stringify({ entityIds, source: "DB_TRIGGER" }),
    signal: AbortSignal.timeout(120_000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(`integrity-reconcile failed: HTTP ${res.status} ${json?.error ?? ""}`);
  }
  return json.data;
}

export async function runIntegrityCheckConsumer(limit = MAX_BATCH) {
  const pool = getWorkerDbPool();
  const started = Date.now();
  let claimed = 0;
  let sent = 0;
  let deadLettered = 0;

  // 1. Crash-safety first (never abort the tick on recovery failure).
  try {
    const recovered = await recoverStuck(pool);
    if (recovered > 0) {
      console.log(`[integrity-check-consumer] recovered ${recovered} stuck row(s) → PENDING`);
    }
  } catch (err) {
    console.error("[integrity-check-consumer] stuck recovery failed:", err.message);
  }

  // 2. Claim the due batch.
  let rows;
  try {
    rows = await claimBatch(pool, limit);
  } catch (err) {
    console.error("[integrity-check-consumer] claim failed:", err.message);
    return { claimed: 0, sent: 0, deadLettered: 0, error: String(err.message) };
  }
  claimed = rows.length;
  if (rows.length === 0) return { claimed, sent, deadLettered, ms: Date.now() - started };

  // 3. One reconcile for the whole batch.
  //    focus:false rows (config tables: classes/subjects/class_periods) mean
  //    the blast radius is wider than the mutated row — run the FULL sweep.
  //    v1 payloads (no focus field) keep scoped semantics.
  const needsFullSweep = rows.some((r) => r.payload?.focus === false);
  const entityIds = needsFullSweep
    ? []
    : [...new Set(
        rows
          .map((r) => r.payload?.entityId)
          .filter((id) => typeof id === "string" && id.length > 0),
      )];

  try {
    if (needsFullSweep || entityIds.length > 0) {
      const result = await runScopedReconcile(entityIds); // [] = full sweep
      console.log(
        `[integrity-check-consumer] ${needsFullSweep ? "full-sweep" : `scoped (${entityIds.length})`} reconcile: ` +
          `detected=${result.detected} created=${result.created} assigned=${result.assigned} resolved=${result.resolved} notified=${result.notified}`,
      );
    }
    // Success (or nothing to reconcile): mark every claimed row SENT.
    for (const row of rows) await markSent(pool, row.id);
    sent = rows.length;
  } catch (err) {
    for (const row of rows) {
      const dead = await markRetry(pool, row, err);
      if (dead) deadLettered++;
    }
    console.error(
      `[integrity-check-consumer] batch failed (${err.message}); ${deadLettered} dead-lettered, rest backed off`,
    );
    return { claimed, sent, deadLettered, ms: Date.now() - started, error: String(err.message) };
  }

  return { claimed, sent, deadLettered, ms: Date.now() - started };
}
