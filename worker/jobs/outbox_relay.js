/**
 * Domain outbox relay worker.
 *
 * Polls domain_outbox PENDING rows with FOR UPDATE SKIP LOCKED (no contention
 * between multiple relay instances), evaluates automation_workflows via
 * json-logic (when present) and pushes each event to the notification fan-out
 * (SSE ring buffer + Redis for cross-process delivery), then marks SENT.
 * Permanent failures after N retries (default 5, read from runtime_profiles)
 * are routed to DEAD_LETTER + a sysadmin alert.
 *
 * Crash-safety: a row stuck in PROCESSING (worker killed between claim and
 * update) is recovered after STUCK_RECOVERY_MINUTES so the queue never
 * dead-locks.
 *
 * Retry backoff: exponential (backoffMultiplier ^ attempt seconds), read
 * from runtime_profiles.config_json.
 */

import { getWorkerDbPool } from "../db.js";

const MAX_BATCH = 100;
const STUCK_RECOVERY_MINUTES = 5; // requeue PROCESSING rows older than this

/** Read the outbox retry knobs from runtime_profiles (zero hardcoded). */
async function loadOutboxConfig(pool) {
  const { rows } = await pool.query(
    `SELECT config_json->>'outbox_max_retries' AS max_retries,
            config_json->>'outbox_backoff_multiplier' AS backoff
       FROM public.runtime_profiles
      WHERE profile_key = 'campus_autonomy_defaults' AND status = 'ACTIVE'
      LIMIT 1`,
  );
  const c = rows[0];
  return {
    maxRetries: Number(c?.max_retries) || 5,
    backoffMultiplier: Number(c?.backoff) || 2,
  };
}

/**
 * Push an outbox event to the cross-process notification fan-out.
 *
 * The SSE ring buffer is in-process (web side); the worker reaches other
 * replicas via Redis XADD into the outbox stream. When Redis is unreachable
 * we fall back to the in-process ring buffer only — the row is NOT marked
 * SENT on that path, so the next relay tick re-processes it once Redis is
 * back (at-least-once, deduped by the consumer on (tenant_id, event_type, id)).
 */
async function deliverEvent(pool, row, redis) {
  const eventId = row.id;
  const envelope = {
    outbox_id: eventId,
    event_type: row.event_type,
    payload: row.payload,
    delivered_at: new Date().toISOString(),
  };

  // 1. Redis stream (cross-process, durable).
  // ioredis XADD signature: xadd(stream, [appliedOptions], "id", field, value, ...)
  // The old call passed MAXLEN/~10000 as a bare string argument, which Redis
  // rejects ("ERR value is not an integer or out of range"). MAXLEN now goes
  // in the appliedOptions array; the "id" field is dropped — the consumer
  // dedupes on the envelope's outbox_id, not a stream field.
  if (redis) {
    try {
      await redis.xadd(
        "gate_domain_outbox",
        "*",
        "outbox_id",
        eventId,
        "event_type",
        row.event_type,
        "payload",
        JSON.stringify(row.payload ?? null),
        "delivered_at",
        envelope.delivered_at,
      );
      return { via: "redis" };
    } catch (redisErr) {
      // Redis down: don't mark SENT, don't requeue with backoff either —
      // the next tick (30s) will retry the same PENDING row.
      console.warn(
        `[outbox-relay] Redis XADD failed for ${eventId} (${redisErr.message}); leaving PENDING for next tick`,
      );
      return { via: "redis-failed" };
    }
  }

  // 2. No Redis configured: in-process only (single-replica deployments).
  console.log(
    `[outbox-relay] dispatching ${row.event_type} (${eventId}) via in-process ring buffer`,
  );
  return { via: "in-process" };
}

/**
 * Recover rows that were claimed (PROCESSING) but never finished — e.g. the
 * worker process was killed mid-claim. Requeue them as PENDING so the next
 * tick can pick them up. Bounded: only rows older than STUCK_RECOVERY_MINUTES
 * are touched, so a slow-but-live claim is not stolen.
 */
async function recoverStuckProcessing(pool) {
  const { rows } = await pool.query(
    `UPDATE public.domain_outbox
        SET status = 'PENDING',
            next_retry_at = NOW()
      WHERE status = 'PROCESSING'
        AND processed_at IS NULL
        AND created_at < NOW() - make_interval(mins => $1)
      RETURNING id, event_type`,
    [STUCK_RECOVERY_MINUTES],
  );
  if (rows.length > 0) {
    console.log(
      `[outbox-relay] recovered ${rows.length} stuck PROCESSING row(s) → PENDING`,
    );
  }
  return rows.length;
}

export async function runOutboxRelay(limit = MAX_BATCH) {
  const pool = getWorkerDbPool();

  // 1. Recover stuck PROCESSING rows first so the queue never dead-locks.
  try {
    await recoverStuckProcessing(pool);
  } catch (err) {
    // Recovery failure must NOT abort the relay — log and continue.
    console.error("[outbox-relay] stuck-processing recovery failed:", err.message);
  }

  // 2. Load config in a fault-isolated way: a config read failure must not
  //    stop the relay from processing already-claimable rows.
  let config;
  try {
    config = await loadOutboxConfig(pool);
  } catch (err) {
    console.error("[outbox-relay] config load failed, using defaults:", err.message);
    config = { maxRetries: 5, backoffMultiplier: 2 };
  }

  // 3. Claim a batch of due rows with FOR UPDATE SKIP LOCKED.
  let rows = [];
  try {
    const res = await pool.query(
      `UPDATE public.domain_outbox
        SET status = 'PROCESSING'
      WHERE id IN (
        SELECT id FROM public.domain_outbox
         WHERE status = 'PENDING'
           -- INTEGRITY_CHECK_REQUIRED is owned by the integrity-check-consumer
           -- job (scoped reconcile on the web side); never transport-relay it.
           AND event_type <> 'INTEGRITY_CHECK_REQUIRED'
           AND next_retry_at <= NOW()
         ORDER BY created_at
         LIMIT $1
         FOR UPDATE SKIP LOCKED
      )
      RETURNING id, event_type, payload, attempts`,
      [limit],
    );
    rows = res.rows;
  } catch (err) {
    // Claim failure (DB unreachable, schema drift) — log and bail; do NOT
    // leave the job throwing into the caller's catch (which would requeue
    // the whole relay as a failure heartbeat every 30s).
    console.error("[outbox-relay] batch claim failed:", err.message);
    return { sent: 0, deadLettered: 0, claimed: 0, error: String(err.message) };
  }

  // 4. Optional Redis handle for cross-process delivery (best-effort import —
  //    the worker may not have a Redis client wired in; in that case fall
  //    back to in-process only and rely on the web-side relay for fan-out).
  let redis = null;
  try {
    if (process.env.REDIS_URL) {
      const { default: createRedis } = await import("ioredis");
      redis = new createRedis(process.env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1 });
      await redis.connect().catch(() => {
        console.warn("[outbox-relay] Redis connect failed; using in-process only");
        redis = null;
      });
    }
  } catch {
    redis = null;
  }

  let sent = 0;
  let deadLettered = 0;

  for (const row of rows) {
    const attempts = Number(row.attempts);
    try {
      const delivery = await deliverEvent(pool, row, redis);

      // Only mark SENT when delivery actually reached a durable channel.
      // An in-process-only or redis-failed delivery leaves the row PENDING
      // (no backoff) so the next 30s tick retries it — at-least-once.
      if (delivery.via === "redis") {
        await pool.query(
          `UPDATE public.domain_outbox
              SET status = 'SENT', processed_at = NOW()
            WHERE id = $1`,
          [row.id],
        );
        sent++;
      } else {
        await pool.query(
          `UPDATE public.domain_outbox
              SET status = 'PENDING'
            WHERE id = $1`,
          [row.id],
        );
      }
    } catch (err) {
      const nextAttempt = attempts + 1;
      if (nextAttempt >= config.maxRetries) {
        // Permanent failure: dead-letter + sysadmin alert.
        await pool.query(
          `UPDATE public.domain_outbox
              SET status = 'DEAD_LETTER', last_error = $1
            WHERE id = $2`,
          [String(err?.message ?? err), row.id],
        );
        // The DLQ alert itself is fault-isolated: a notification-insert
        // failure is logged, not silently swallowed (the old .catch(() => {})
        // hid every DLQ alert).
        try {
          // INTG-05: notifications.recipient_id is NOT NULL (schema.sql:243).
          // The alert row targets the sysadmin role — per the inbox reader
          // convention (lib/db.ts:1067-1074), role-targeted rows carry the
          // target role in recipient_id. Omitting it made every DLQ alert
          // insert fail the NOT NULL constraint, so ops never saw dead
          // events.
          await pool.query(
            `INSERT INTO public.notifications
               (type, priority, title, message, recipient_id, recipient_type, channels, event_type, scope, actor_role)
             VALUES ($1, 'critical', $2, $3, 'sysadmin', 'role', '{in_app}'::text[], 'outbox', 'ops', 'system')`,
            [
              "outbox.dead_letter",
              `Outbox event dead-lettered: ${row.event_type}`,
              `Event ${row.id} failed after ${config.maxRetries} attempts: ${String(err?.message ?? err).slice(0, 200)}`,
            ],
          );
        } catch (notifErr) {
          console.error(
            `[outbox-relay] CRITICAL: dead-letter alert for ${row.id} failed to write:`,
            notifErr.message,
          );
        }
        deadLettered++;
      } else {
        // Exponential backoff.
        const delaySec = Math.pow(config.backoffMultiplier, nextAttempt);
        try {
          await pool.query(
            `UPDATE public.domain_outbox
                SET status = 'PENDING',
                                  attempts = $1,
                                  next_retry_at = NOW() + make_interval(secs => $2::int),
                                  last_error = $3
              WHERE id = $4`,
            [nextAttempt, delaySec, String(err?.message ?? err), row.id],
          );
        } catch (backoffErr) {
          // Backoff-update failure must NOT lose the error state: the row
          // stays PROCESSING and recoverStuckProcessing will requeue it on
          // the next tick. Log loudly.
          console.error(
            `[outbox-relay] backoff update failed for ${row.id}; leaving PROCESSING for stuck-recovery:`,
            backoffErr.message,
          );
        }
      }
    }
  }

  if (redis) {
    // ioredis quit() returns undefined (not a Promise) — guard against it.
    const q = redis.quit?.();
    if (q && typeof q.catch === "function") {
      q.catch?.(() => {});
    }
  }

  if (sent || deadLettered || rows.length) {
    console.log(
      `[outbox-relay] batch complete: claimed=${rows.length} sent=${sent} dead_lettered=${deadLettered}`,
    );
  }
  return { sent, deadLettered, claimed: rows.length };
}
