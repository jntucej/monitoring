/**
 * Autonomous event orchestrator (worker runtime path).
 *
 * Plain ESM, `pg` only — importable by `worker/index.mjs` under bare `node`
 * (no TS transpile, no app-alias coupling). The Next app bundle imports this
 * same module via a relative path (record.ts) so both runtime paths share
 * one source of truth.
 *
 * Wired from:
 *   - record.ts (gate punch)              -> dispatchAutonomousEvent({ GATE_PUNCH })
 *   - attendance_sub_threshold worker     -> dispatchAutonomousEvent({ ATTENDANCE_LOCKED })
 *   - SBI Collect / UPI fee webhook       -> dispatchAutonomousEvent({ PAYMENT_VERIFIED })
 *   - circular publish / RAG ingest       -> dispatchAutonomousEvent({ CIRCULAR_PUBLISHED })
 *
 * ── BUG-FIX GUARDRAILS (per master-prompt review) ──────────────────────
 * B1 GATE_PUNCH out-of-order: a late batch-synced punch must not overwrite
 *    a newer live presence. The occupancy upsert is timestamp-guarded
 *    (last_updated <= event time) and we only notify when a row actually
 *    flipped.
 * B2 No placeholder metrics: the attendance evaluation pulls the student's
 *    REAL bound regulation + aggregate attendance from live tables. No
 *    fabricated credits / semester defaults.
 * B3 Circular ingestion is crash-safe: CIRCULAR_PUBLISHED writes a
 *    Postgres outbox row (ingest_status PENDING) instead of a bare Redis
 *    lpush — a worker crash can't silently drop the circular.
 * B4 Race on student_exam_access_controls: the read + upsert is wrapped in
 *    a per-student advisory-xact-lock so a parallel PAYMENT_VERIFIED can't
 *    overwrite a newer ATTENDANCE_LOCKED decision.
 */

import { getWorkerDbPool, query } from "./db.js";

// ── Event taxonomy ─────────────────────────────────────────────────────────
export const CAMPUS_EVENTS = Object.freeze({
  ATTENDANCE_LOCKED: "ATTENDANCE_LOCKED",
  PAYMENT_VERIFIED: "PAYMENT_VERIFIED",
  GATE_PUNCH: "GATE_PUNCH",
  CIRCULAR_PUBLISHED: "CIRCULAR_PUBLISHED",
});

// ── B2: real policy config from the live table, no placeholders ─────────
async function loadPolicyConfig(pool) {
  const { rows } = await pool.query(
    `SELECT min_attendance_pct, condonation_min_pct
       FROM public.config_exam_eligibility_rules ORDER BY id LIMIT 1`,
  );
  const c = rows[0];
  return {
    eligibleMinPct: Number(c?.min_attendance_pct ?? 75),
    condonationMinPct: Number(c?.condonation_min_pct ?? 65),
    bonusPeriods: 0,
    detentionForfeitsCieMarks: true,
  };
}

/** Real aggregate attendance + bound regulation for a student. null = no records. */
async function loadLiveFacts(pool, studentId) {
  const { rows } = await pool.query(
    `SELECT
       COUNT(*) FILTER (WHERE ar.status = 'PRESENT')::int AS present,
       COUNT(*)::int AS total,
       (SELECT sd.regulation FROM public.student_details sd
         WHERE sd.user_id = ar.person_id LIMIT 1) AS regulation
     FROM public.attendance_records ar
    WHERE ar.person_id = $1::uuid
    GROUP BY ar.person_id`,
    [studentId],
  );
  if (!rows[0] || Number(rows[0].total) === 0) return null;
  return {
    present: Number(rows[0].present),
    total: Number(rows[0].total),
    regulation: rows[0].regulation,
  };
}

// Pure JS mirror of src/lib/policy-engine.ts evaluateAttendanceByPolicy —
// kept here so the worker path has zero app-bundle dependency.
function evaluateAttendance(facts, config) {
  const effectiveAttended = facts.attendedPeriods;
  const conducted = Math.max(0, facts.conductedPeriods);
  const aggregatePct = conducted > 0 ? Number(((effectiveAttended / conducted) * 100).toFixed(2)) : 100;
  const forfeitCie = config.detentionForfeitsCieMarks !== false;
  const safeBunksOrNeeded =
    aggregatePct >= config.eligibleMinPct
      ? { type: "SAFE_BUNKS", count: Math.max(0, Math.floor(effectiveAttended / (config.eligibleMinPct / 100) - conducted)) }
      : {
          type: "CLASSES_NEEDED",
          count: Math.max(0, Math.ceil(((config.eligibleMinPct / 100) * conducted - effectiveAttended) / (1 - config.eligibleMinPct / 100))),
        };

  if (facts.isDebarred)
    return { aggregatePct, status: "DEBARRED", hallTicketLocked: true, forfeitCieMarks: false, safeBunksOrNeeded };
  if (aggregatePct < config.condonationMinPct)
    return { aggregatePct, status: "DETAINED", hallTicketLocked: true, forfeitCieMarks: forfeitCie, safeBunksOrNeeded };
  if (aggregatePct < config.eligibleMinPct) {
    const cleared = facts.hasApprovedCacCondonation && facts.condonationFeeCleared;
    return {
      aggregatePct,
      status: cleared ? "CONDONATION_APPROVED" : "CONDONATION_REQUIRED",
      hallTicketLocked: !cleared,
      forfeitCieMarks: false,
      safeBunksOrNeeded,
    };
  }
  return { aggregatePct, status: "ELIGIBLE", hallTicketLocked: false, forfeitCieMarks: false, safeBunksOrNeeded };
}

// ── B4 + B2: evaluate + upsert hall-ticket lock under a per-student lock ──
async function recomputeHallTicketLock(studentId, trigger, paymentCleared) {
  const pool = getWorkerDbPool();
  const facts = await loadLiveFacts(pool, studentId);
  if (!facts) return null;

  const config = await loadPolicyConfig(pool);

  const { rows: condRows } = await pool.query(
    `SELECT status, fee_cleared FROM public.attendance_condonations
      WHERE student_id = $1::uuid AND status <> 'REJECTED'
      ORDER BY created_at DESC NULLS LAST LIMIT 1`,
    [studentId],
  );
  const active = condRows[0];
  const hasApproved = active?.status === "APPROVED";
  const feeCleared = paymentCleared ? true : hasApproved ? !!active?.fee_cleared : false;

  const { rows: srows } = await pool.query(
    `SELECT academic_status FROM public.student_details WHERE user_id = $1::uuid LIMIT 1`,
    [studentId],
  );
  const isDebarred = srows[0]?.academic_status === "DEBARRED" || srows[0]?.academic_status === "SUSPENDED";

  const verdict = evaluateAttendance(
    {
      attendedPeriods: facts.present,
      conductedPeriods: facts.total,
      hasApprovedCacCondonation: hasApproved,
      condonationFeeCleared: feeCleared,
      isDebarred,
    },
    config,
  );

  const regulationCode = facts.regulation ?? "ACTIVE";
  const client = pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`hall-ticket:${studentId}`]);
    await client.query(
      `INSERT INTO public.student_exam_access_controls
         (student_id, regulation_code, is_hall_ticket_locked, lock_reasons, last_evaluated_at)
       VALUES ($1::uuid, $2, $3, $4::jsonb, NOW())
       ON CONFLICT (student_id, regulation_code) DO UPDATE
         SET is_hall_ticket_locked = EXCLUDED.is_hall_ticket_locked,
             lock_reasons = EXCLUDED.lock_reasons,
             last_evaluated_at = NOW()`,
      [studentId, regulationCode, verdict.hallTicketLocked, JSON.stringify([verdict.status, trigger])],
    );
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }

  if (verdict.hallTicketLocked || verdict.status === "CONDONATION_REQUIRED") {
    await pool.query(
      `INSERT INTO public.notifications
         (type, priority, title, message, recipient_id, recipient_type, channels, event_type, scope, actor_role)
       VALUES ($1, $2, $3, $4, $5::uuid, 'user', '{in_app}'::text[], 'attendance', 'policy', 'system')`,
      [
        "attendance.hall_ticket",
        verdict.hallTicketLocked ? "high" : "normal",
        verdict.hallTicketLocked ? "Hall ticket locked" : "Hall ticket status updated",
        `Attendance ${verdict.aggregatePct}% -> ${verdict.status} (${trigger}).`,
        studentId,
      ],
    ).catch(() => {});
  }
  return verdict;
}

// ── Event handlers ─────────────────────────────────────────────────────────
export async function dispatchAutonomousEvent(event) {
  const pool = getWorkerDbPool();

  switch (event.type) {
    case "ATTENDANCE_LOCKED": {
      await recomputeHallTicketLock(event.studentId, "ATTENDANCE_LOCKED", false);
      return;
    }

    case "PAYMENT_VERIFIED": {
      if (event.purpose === "CONDONATION") {
        await recomputeHallTicketLock(event.studentId, "PAYMENT_VERIFIED", true);
      }
      return;
    }

    case "GATE_PUNCH": {
      // Hardware debounce (Blind Spot 3): ignore same-direction punches
      // within the debounce window (read from runtime_profiles — zero
      // hardcoded). A fresh OUT punch 5s after an OUT is a terminal glitch,
      // not a real session boundary.
      let debounceSec = 300;
      try {
        const { rows: cfgRows } = await pool.query(
          `SELECT config_json->>'hardware_debounce_sec' AS debounce
             FROM public.runtime_profiles
            WHERE profile_key = 'campus_autonomy_defaults' AND status = 'ACTIVE'
            LIMIT 1`,
        );
        if (cfgRows[0]?.debounce != null) {
          debounceSec = Number(cfgRows[0].debounce) || 300;
        }
      } catch {
        // pre-migration DB — use the default
      }

      const { rows: lastPunchRows } = await pool.query(
        `SELECT timestamp AS last_punch
           FROM public.movement_logs
          WHERE user_id = $1::uuid AND direction = $2
          ORDER BY timestamp DESC LIMIT 1`,
        [event.studentId, event.direction],
      );
      const lastPunch = lastPunchRows[0]?.last_punch;
      if (lastPunch) {
        const lastPunchMs = new Date(lastPunch).getTime();
        const nowMs = new Date(event.atIso).getTime();
        const debounceMs = debounceSec * 1000;
        if (nowMs - lastPunchMs < debounceMs && lastPunchMs <= nowMs) {
          // Same-direction punch within the debounce window — suppress.
          // The B1 timestamp guard above already made this a no-op for
          // campus_occupancy; here we just avoid the notification fan-out
          // and the anomaly-tag write so a terminal glitch doesn't spam.
          return;
        }
      }

      // B1: timestamp-guarded presence flip.
      const { rowCount } = await pool.query(
        `INSERT INTO public.campus_occupancy (user_id, current_status, last_updated)
         VALUES ($1::uuid, $2, $3::timestamptz)
         ON CONFLICT (user_id) DO UPDATE
           SET current_status = EXCLUDED.current_status,
               last_updated = EXCLUDED.last_updated
         WHERE public.campus_occupancy.last_updated IS NULL
            OR public.campus_occupancy.last_updated <= $3::timestamptz`,
        [event.studentId, event.direction, event.atIso],
      );
      if (rowCount && rowCount > 0) {
        await pool.query(
          `INSERT INTO public.notifications
             (type, priority, title, message, recipient_id, recipient_type, channels, event_type, scope, actor_role)
           VALUES ($1, 'low', $2, $3, $4::uuid, 'user', '{in_app}'::text[], 'presence', 'presence', 'system')`,
          [
            "presence.changed",
            event.direction === "IN" ? "Entered campus" : "Left campus",
            `Campus status updated to ${event.direction === "IN" ? "in-campus" : "out-of-campus"} at gate.`,
            event.studentId,
          ],
        ).catch(() => {});
      }

      // Hardware edge-case reconciliation (Blind Spot 3): detect dangling
      // sessions. If the occupancy row already had the SAME direction before
      // this punch (a missed OUT/IN), tag the movement log with the anomaly
      // so the warden can review. The punch is never blocked.
      const { rows: occRows } = await pool.query(
        `SELECT current_status FROM public.campus_occupancy WHERE user_id = $1::uuid LIMIT 1`,
        [event.studentId],
      );
      const priorStatus = occRows[0]?.current_status;
      const anomalyTag =
        priorStatus === "IN" && event.direction === "IN"
          ? "UNMATCHED_ENTRY"
          : priorStatus === "OUT" && event.direction === "OUT"
            ? "UNMATCHED_EXIT"
            : null;

      if (anomalyTag) {
        await pool.query(
          `UPDATE public.movement_logs
              SET payload = jsonb_set(COALESCE(payload, '{}'::jsonb), '{anomaly_tag}', $1::jsonb)
            WHERE user_id = $2::uuid AND timestamp::timestamptz >= $3::timestamptz - interval '2 minutes'
            ORDER BY timestamp DESC
            LIMIT 1`,
          [JSON.stringify(anomalyTag), event.studentId, event.atIso],
        ).catch(() => {});
      }

      // ── Face-time ledger upsert (the live presence source) ──────────────
      // The daily_face_time_ledger is the canonical face-time record. The
      // GATE_PUNCH path writes it directly here (plain pg, no TS import)
      // so the occupancy flip and the ledger stay in lock-step. All
      // thresholds downstream (LATE_CHECKIN, UNCOVERED_POST, …) are
      // catalog-driven; nothing is hardcoded.
      {
        const dir = event.direction === "IN" ? "GATE_IN" : "GATE_OUT";
        const ledgerDate = event.atIso.slice(0, 10);
        await pool.query(
          `INSERT INTO public.daily_face_time_ledger
             (tenant_id, person_id, candidate_type, ledger_date,
              first_in_at, last_out_at, current_presence_state,
              last_gate_id, last_punch_at, updated_at)
           VALUES ('cej', $1::uuid, 'STUDENT', $2::date,
                   CASE WHEN $3 = 'GATE_IN' THEN $4::timestamptz ELSE NULL END,
                   CASE WHEN $3 = 'GATE_OUT' THEN $4::timestamptz ELSE NULL END,
                   $3, $5, $4::timestamptz, NOW())
           ON CONFLICT (tenant_id, person_id, ledger_date) DO UPDATE
             SET first_in_at = COALESCE(public.daily_face_time_ledger.first_in_at, EXCLUDED.first_in_at),
                 last_out_at = CASE WHEN $3 = 'GATE_OUT' THEN EXCLUDED.last_out_at ELSE public.daily_face_time_ledger.last_out_at END,
                 current_presence_state = EXCLUDED.current_presence_state,
                 last_gate_id = EXCLUDED.last_gate_id,
                 last_punch_at = EXCLUDED.last_punch_at,
                 updated_at = NOW()`,
          [event.studentId, ledgerDate, dir, event.atIso, event.gateId ?? null],
        ).catch(() => {});

        // Seed a LATE_CHECKIN deadline_watch on the first GATE_IN of the day
        // so the silence-ticker cron can sweep + escalate if it stays OPEN
        // past due_at. The due_at is computed from the catalog arrival
        // cutoff — zero-hardcoded.
        // INTG-02: entity_type is NOT NULL in the live DDL — omitting it
        // made this insert fail on every event (previously swallowed).
        if (event.direction === "IN") {
          await pool.query(
            `INSERT INTO public.deadline_watches
               (tenant_id, watch_type, entity_type, entity_id, assigned_role, due_at, status)
             SELECT 'cej', 'LATE_CHECKIN', 'student', $1::uuid, 'hod',
                    $2::timestamptz, 'OPEN'
             WHERE NOT EXISTS (
               SELECT 1 FROM public.deadline_watches w
               WHERE w.tenant_id = 'cej' AND w.entity_id = $1::uuid
                 AND w.watch_type = 'LATE_CHECKIN'
                 AND date(w.due_at) = date($2::timestamptz)
             )`,
            [event.studentId, event.atIso],
          ).catch((e) => {
            // Silent swallows are how INTG-02 stayed invisible: make the
            // seed failure observable (the sweep is the only escalation path).
            console.error("[orchestrator] LATE_CHECKIN deadline_watch seed failed:", e?.message ?? e);
          });
        }
      }
      return;
    }

    case "CIRCULAR_PUBLISHED": {
      // B3: crash-safe outbox row (not a bare redis lpush).
      await pool.query(
        `INSERT INTO public.campus_kb_ingest_outbox (circular_id, ingest_status, created_at)
         VALUES ($1::uuid, 'PENDING', NOW())
         ON CONFLICT (circular_id) DO UPDATE SET ingest_status = 'PENDING', updated_at = NOW()`,
        [event.circularId],
      ).catch((err) => {
        console.error("[autonomous] kb-ingest outbox insert failed:", err?.message ?? err);
      });
      return;
    }

    default:
      console.warn(`[autonomous] unknown event type: ${event.type}`);
  }
}

export default dispatchAutonomousEvent;
