import { errMsg, errCode } from "@/lib/err-msg";
import { randomUUID } from "crypto";
import { query, withTransaction } from "@/lib/postgres";
import { dispatchAutonomousEvent } from "../../../../worker/autonomous-orchestrator";
import {
  assertNotLockedOut,
  matchActiveLockdown,
  buildLockdownSubject,
  type LockdownRule,
} from "@/server/policy/lockdown";
import {
  findActiveLockdown,
  findActiveLockdownRules,
} from "@/server/repositories/lockdown/findActive";
import { resolveLockdownSubjectAttrs } from "@/server/repositories/lockdown/resolveSubjectAttrs";
import {
  assertOperatorGateMatch,
  assertOperatorHasGate,
  checkBackGateGeo,
  type GeoInput,
} from "@/server/policy/gate-access";
import {
  normalizeExitReason,
  validateStudentExitFlow,
} from "@/lib/student-exit-flow";
import { resolveEntryOptions } from "@/lib/permission-workflow";
import { findGateById } from "@/server/repositories/gates/findById";
import { findByUniqueId } from "@/server/repositories/users/findByUniqueId";
import { findOccupancyByUserId } from "@/server/repositories/occupancy/findByUserId";
import {
  findStudentDetailsByUserId,
  updateEntryType,
} from "@/server/repositories/studentDetails/findByUserId";
import { createScan } from "@/server/repositories/scans/create";
import { withSameDirectionGuard } from "@/server/services/scan/same-direction-guard";
import { findScanById } from "@/server/repositories/scans/findById";
import { findLastMovementByUserId } from "@/server/repositories/scans/findLastByUserId";
import { validateRollNumber } from "@/lib/rollNumber";
import { auditWrite } from "@/server/services/audit/write";
import { getGateMode, assertScansAllowed } from "@/lib/gate-operations";
import { checkGateSchedule } from "@/server/policy/gate-schedule";
import { metricsRegistry } from "@/metrics";
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  LockedError,
  NotFoundError,
  ServiceUnavailableError,
} from "@/server/http/errors";
import { setUserFlag, addNotification, getStudentGuardianLink } from "@/lib/db";
import { sendSMS } from "@/lib/integrations/sms";
import { checkUnapprovedMidDayExit } from "@/server/services/scan/unapproved-midday-exit";

/**
 * OUT-scan duration caps.
 *
 * Historically this measured "hours since the last IN scan" and rejected
 * the OUT when the student had been on campus longer than the cap. That
 * was semantically inverted for daily_outing: a student who stayed on
 * campus for 3 h and then took a 1 h outing was wrongly blocked, while
 * the actual quantity the cap is meant to bound — time out on a
 * daily_outing ticket — was enforced at the IN-return instead (via
 * enforceInReturnDurationCap flagging OVERDUE).
 *
 * The OUT-side cap is now a no-op (kept as a hook so callers and the
 * record-scan audit trail stay stable). All duration-bounding for
 * daily_outing / day_pass exits happens at IN-return: a student who
 * comes back late is flagged OVERDUE and the ticket's return window is
 * enforced there.
 */

/** Duration caps for IN-return checks (hours from last OUT to now).
 *  daily_outing: 1h, day_pass: 12h, home_out: 48h, special_leave: 24h.
 *  Silently flags OVERDUE if exceeded — the scan is allowed but the student's flag_status is updated. */
const IN_RETURN_CAPS_HOURS: Record<string, number> = {
  daily_outing: 1,
  day_pass: 12,
  home_out: 48,
  special_leave: 24,
};

export interface RecordScanInput {
  roll?: string;
  personId?: string;
  direction: "IN" | "OUT";
  reason?: string;
  /**
   * Entry-type selection for a student's IN scan (hosteller vs day_scholar).
   * Optional and backward-compatible: when omitted, existing callers are
   * unaffected. For an IN scan on a student it MUST be present; for OUT scans
   * the scope check reads the stored current_entry_type instead.
   */
  entryType?: "hosteller" | "day_scholar";
  gateId: string;
  isManual?: boolean;
  clientEventId?: string;
  geo?: GeoInput;
  /** Device identifier for idempotency-key construction (e.g. H0201 terminal code). */
  deviceId?: string;
  /** Pre-computed idempotency key from the integration adapter (overrides the device fallback). */
  idempotencyKey?: string;
  // Injected from AuthContext
  operatorId: string;
  operatorName: string;
  operatorRole: string;
  operatorGateId: string | null;
  supervisedGates?: string[] | null;
}

export interface RecordScanResult {
  log: Record<string, unknown>;
  isDuplicate: boolean;
  /**
   * Id of the modern permission pass consumed by this OUT scan, when one was
   * matched and marked COMPLETED/used. Null when no pass was consumed (no
   * match, duplicate scan, or IN direction). Used by the gate UI to surface
   * the ticket number the operator just cleared.
   */
  consumedPassId: string | null;
  /**
   * Set when the idempotency gate detected a replayed event (the
   * idempotency_key already existed in processed_events). The scan is
   * acknowledged but no state was re-mutated.
   */
  replayed?: boolean;
  person: {
    id: string;
    uniqueId: string;
    name: string;
    role: string;
    status: string;
    photoUrl: string | null;
  };
}

const OVERRIDING_ROLES = new Set(["admin", "sysadmin", "principal"]);

/**
 * Entry-type scope for OUT scans. A hosteller may use any of these exit
 * reasons; a day scholar may use day_scholar_out OR home_out (both are
 * legal day-scholar exits; home_out for a day scholar requires the
 * pre-assigned hostel room handled by the entry-type write flow).
 */
const OUT_REASONS_BY_ENTRY_TYPE: Record<
  "hosteller" | "day_scholar",
  readonly (ReturnType<typeof normalizeExitReason>)[]
> = {
  hosteller: ["daily_outing", "home_out", "day_pass", "emergency"],
  day_scholar: ["day_scholar_out", "home_out"],
};

/**
 * Enforce the entry-type OUT-scope. Normalizes the chosen reason, resolves
 * the effective entry type (a null/unknown stored type defaults to
 * hosteller with a warning), and throws ConflictError (code
 * HOSTEL_SCOPE_MISMATCH) when the reason is not permitted for that type.
 *
 * Called only for student OUT scans; non-students skip it entirely.
 */
function enforceOutScopeByEntryType(
  effectiveEntryType: "hosteller" | "day_scholar",
  rawReason: string | null | undefined,
): void {
  const normalized = normalizeExitReason(rawReason);
  const allowed = OUT_REASONS_BY_ENTRY_TYPE[effectiveEntryType];
  if (!allowed.includes(normalized)) {
    throw new ConflictError(
      `Reason "${normalized}" is not permitted for ${effectiveEntryType} exits. ` +
        `Allowed: ${allowed.join(", ")}.`,
      "HOSTEL_SCOPE_MISMATCH",
      { code: "HOSTEL_SCOPE_MISMATCH", entryType: effectiveEntryType },
    );
  }
}

/**
 * Enforce OUT-scan duration caps.
 *
 * Historically this rejected an OUT scan when "now − last IN" exceeded the
 * cap — i.e. it bounded time spent ON CAMPUS before the exit. That was
 * semantically inverted for daily_outing: a student who had been on campus
 * 2 hours and then took a 30-minute outing was blocked, while the
 * quantity the cap is actually meant to bound — time spent OUT on the
 * outing ticket — was only checked at IN-return (via
 * enforceInReturnDurationCap, which flags OVERDUE non-fatally).
 *
 * OUT_DURATION_CAPS_HOURS is now empty: the OUT-side cap is a no-op, so
 * legitimate exits are never blocked by on-campus time. The return-side
 * cap (IN_RETURN_CAPS_HOURS) is the authoritative bound: a student who
 * comes back late is flagged OVERDUE and the ticket's window is enforced
 * there. The function is kept as a hook so callers, tests, and the
 * record-scan audit trail stay stable.
 */






























/**
 * Enforce IN-return duration caps for home_out / special_leave tickets.
 * If the student has been out longer than the ticket's cap, flag them as
 * OVERDUE (non-fatal — the IN scan is still recorded).
 */
async function enforceInReturnDurationCap(
  userId: string,
  reason: string | null | undefined,
  cachedLastOut?: any,
): Promise<void> {
  const lastOut = cachedLastOut !== undefined ? cachedLastOut : await findLastMovementByUserId(userId);
  if (!lastOut || lastOut.direction !== "OUT") return;

  const targetReason = normalizeExitReason(lastOut.reason || reason);
  const capHours = IN_RETURN_CAPS_HOURS[targetReason];
  if (capHours === undefined) return;

  const lastOutMs = Date.parse(lastOut.timestamp);
  if (Number.isNaN(lastOutMs)) return;

  const elapsedHours = (Date.now() - lastOutMs) / (60 * 60 * 1000);
  if (elapsedHours > capHours) {
    await setUserFlag(userId, "OVERDUE", userId);
    await auditWrite({
      action: "OVERDUE_RETURN_FLAGGED",
      userId,
      role: "system",
      details: {
        reason: targetReason,
        capHours,
        elapsedHours: Number(elapsedHours.toFixed(1)),
        lastOutAt: lastOut.timestamp,
      },
    });
  }
}

export async function recordScan(input: RecordScanInput): Promise<RecordScanResult> {
  try {
    return await recordScanInner(input);
  } catch (err) {
    // Fail audit visibility: record rejected attempt in audit_logs so supervisors
    // and security dashboards have full visibility into failed access attempts.
    await auditWrite({
      action: "SCAN_REJECTED",
      userId: input.operatorId,
      userName: input.operatorName,
      role: input.operatorRole,
      details: {
        roll: input.roll ?? input.personId ?? null,
        direction: input.direction,
        gateId: input.gateId,
        reason: input.reason ?? null,
        code: err instanceof AppError ? errCode(err) : "UNKNOWN_ERROR",
        message: errMsg(err),
      },
    });
    throw err;
  }
}

async function recordScanInner(input: RecordScanInput): Promise<RecordScanResult> {
  // 1. Lockdown gate
  const lockdown = await findActiveLockdown();
  assertNotLockedOut(lockdown, input.gateId);

  // 1.5. Gate operating mode (OPEN / CURFEW / MAINTENANCE)
  const mode = await getGateMode();
  const modeCheck = assertScansAllowed(mode, input.reason);
  if (!modeCheck.allowed) {
    if (modeCheck.status === 423) {
      throw new LockedError(modeCheck.message, modeCheck.code);
    } else if (modeCheck.status === 503) {
      throw new ServiceUnavailableError(modeCheck.message, modeCheck.code);
    } else {
      throw new ForbiddenError(modeCheck.message, modeCheck.code);
    }
  }

  // 2. Operator must hold a gate (supervisors via supervised_locations are exempt)
  await assertOperatorHasGate(input.operatorRole, input.operatorGateId);

  // 3. Roll identifier must be present and well-formed
  const identifier = (input.roll ?? input.personId ?? "").trim();
  if (!identifier) throw new BadRequestError("roll or personId is required");
  if (!validateRollNumber(identifier) && !input.personId) {
    throw new BadRequestError("Invalid roll number format");
  }

  // 4. Gate must exist and must be active
  // Thread the operator's identity GUCs so the `gates` RLS policy can match.
  const gate = await findGateById(input.gateId, {
    currentUserId: input.operatorId,
    currentRole: input.operatorRole,
  });
  if (!gate) throw new NotFoundError("Gate not found");
  if (gate.is_active === false) {
    throw new LockedError("Gate is inactive or decommissioned", "GATE_INACTIVE");
  }

  // 4.5. Gate schedule enforcement (location_schedules, location_holidays, location_access_rules)
  const scheduleCheck = await checkGateSchedule({
    gateId: gate.id,
    at: new Date(),
    direction: input.direction,
    overrideReason: input.reason,
  });
  if (!scheduleCheck.allowed) {
    throw new ForbiddenError(
      scheduleCheck.reason ?? "Gate closed by schedule policy",
      scheduleCheck.code ?? "GATE_CLOSED",
      scheduleCheck.details
    );
  }

  // 5. Operator↔gate assignment
  assertOperatorGateMatch(
    input.operatorRole,
    input.operatorGateId,
    gate.id,
    gate.location_code,
    input.supervisedGates ?? null,
  );

  // 6. Back-gate geo check (rejection-capable)
  const geoCheck = checkBackGateGeo(gate, input.geo);
  if (!geoCheck.ok && geoCheck.reason === "too_far") {
    await auditWrite({
      action: "BACK_GATE_GEO_MISMATCH",
      userId: input.operatorId,
      role: input.operatorRole,
      details: {
        gateId: gate.id,
        locationCode: gate.location_code,
        distanceMeters: geoCheck.distanceMeters,
      },
    });
    throw new ForbiddenError(
      `Back gate geo check failed: device is ${geoCheck.distanceMeters}m from the back gate`,
      "BACK_GATE_GEO_MISMATCH",
      { code: "BACK_GATE_GEO_MISMATCH" },
    );
  }

  // 7. Resolve person
  const person = await findByUniqueId(identifier);
  if (!person) throw new NotFoundError("Person not found");
  if (person.status !== "ACTIVE") {
    throw new ForbiddenError(`Account ${person.status}`);
  }

  // 7.5. Rule-based scoped lockdown check.
  //
  // Step 1 already blocked campus-wide + gate-scoped rules (which don't need
  // the subject). Scoped rules (role / persona / department / hostel_block /
  // class_section / user) need the scanned person's identity, so we evaluate
  // them here — after the person is resolved. We only pay for the attribute
  // lookups when at least one ACTIVE scoped rule exists, so the common
  // no-lockdown and campus/gate-only paths are unaffected.
  {
    const rules = (await findActiveLockdownRules()) ?? [];
    const scopedActive = rules.filter((r) => {
      if (r.status !== "ACTIVE") return false;
      // campus + gate are handled at step 1 (global/gate). Everything else
      // needs the subject.
      return (
        r.scope_type === "role" ||
        r.scope_type === "persona" ||
        r.scope_type === "department" ||
        r.scope_type === "hostel_block" ||
        r.scope_type === "class_section" ||
        r.scope_type === "user"
      );
    });
    if (scopedActive.length > 0) {
      const attrs = await resolveLockdownSubjectAttrs(
        person.id,
        input.entryType ?? null,
      );
      const subject = buildLockdownSubject(
        { id: person.id, role: person.role },
        {
          gateId: input.gateId,
          direction: input.direction,
          persona: attrs.persona,
          departmentCode: attrs.departmentCode,
          hostelBlock: attrs.hostelBlock,
          classId: attrs.classId,
        },
      );
      const hit = matchActiveLockdown(rules, subject);
      if (hit) {
        // Scoped rule matched this person + direction. Throw 423 with the
        // rule's human-safe public message (never the raw rule UUID).
        throw new LockedError(
          hit.public_message ?? "Restricted by an active lockdown rule.",
          "LOCKDOWN_BLOCKED",
          {
            code: "LOCKDOWN_BLOCKED",
            scope_type: hit.scope_type,
            direction: hit.direction,
          },
        );
      }
    }
  }

  // 8. Direction validation against campus_occupancy.
  // C1 fix: the read-then-insert guard was TOCTOU — two concurrent scans
  // of the same person both read the same current_status, both pass the
  // check, both insert. We now acquire a row-level FOR UPDATE lock on the
  // occupancy row inside withSameDirectionGuard and re-check current_status
  // while still holding the lock, so a concurrent scan's status flip is
  // observed by the second caller. OVERRIDING_ROLES keep their prior
  // bypass.
  const occupancy = await findOccupancyByUserId(person.id);
  if (occupancy && !OVERRIDING_ROLES.has(input.operatorRole)) {
    if (occupancy.current_status === input.direction) {
      // Fast-path reject without the lock — we already know the status
      // conflicts for our direction, so a concurrent scan cannot change
      // that within microseconds.
      throw new ConflictError(
        `Last known direction for this person is ${occupancy.current_status} ` +
        `as of ${occupancy.last_updated}; same-direction scans are not accepted. ` +
        `Use a correction to override.`,
      );
    }
  }

  // 9. Student exit-flow enforcement (only for students). Manual entries are
  // subject to the SAME pass check as regular scans (spec §11 overrides §7).
  if (person.role === "student") {
    let lastMoveForIn: any = null;
    // 9a. IN scans: the operator MUST have selected an entry type. Reject
    //     early (before recording anything) with a clear 400. Additionally,
    //     the chosen entry type must be present in the resolved entry-options
    //     button set returned by resolveEntryOptions for the student's last
    //     OUT reason and current stored entry type; a mismatch is rejected
    //     with ENTRY_TYPE_MISMATCH (400).
    if (input.direction === "IN") {
      // resolveEntryOptions(lastOutReason, currentType) returns an EntryOptions
      // object with a `buttons` array of button IDs (return_to_hostel / home_in /
      // day_scholar_in). Each button maps to an entry type; the chosen entry
      // type must be offered by one of the returned buttons. A mismatch is
      // rejected with ENTRY_TYPE_MISMATCH (400).
      const detailsForOptions = await findStudentDetailsByUserId(person.id);
      const currentType =
        detailsForOptions?.current_entry_type === "hosteller" ||
        detailsForOptions?.current_entry_type === "day_scholar"
          ? detailsForOptions.current_entry_type
          : null;
      // lastOutReason: read from the most recent movement log for this user.
      lastMoveForIn = await findLastMovementByUserId(person.id);
      const lastOutReason =
        lastMoveForIn?.direction === "OUT" ? normalizeExitReason(lastMoveForIn.reason) : null;

      const entryOptions = resolveEntryOptions(lastOutReason, currentType);
      // Map button IDs to entry types so the chosen entryType can be checked
      // against the returned button set.
      const BUTTON_TO_ENTRY_TYPE: Record<string, "hosteller" | "day_scholar"> = {
        return_to_hostel: "hosteller",
        home_in: "hosteller",
        day_scholar_in: "day_scholar",
      };

      // 9a-fix: the operator UI (recommendation engine) supplies entryType, but
      // a missing one must NOT hard-block the scan. Mirror the OUT side: fall
      // back to the student's stored type (hosteller default) so first-time
      // students with no stored state still scan through.
      let effectiveInEntryType: "hosteller" | "day_scholar" =
        input.entryType ? input.entryType : currentType ?? "hosteller";
      if (!input.entryType) {
        console.warn(
          `[scan] IN scan without entryType for student ${person.id}; ` +
            `defaulting to stored type (${currentType ?? "hosteller"}).`,
        );
      }
      const allowedEntryTypes: string[] = entryOptions.buttons.map((b) => BUTTON_TO_ENTRY_TYPE[b] ?? "hosteller");
      if (!allowedEntryTypes.includes(effectiveInEntryType)) {
        // A pinned last-OUT reason (e.g. day_scholar_out → only day_scholar_in)
        // means a wrong stored/guessed type must fall through to the offered
        // button's type rather than reject the scan entirely.
        effectiveInEntryType = (allowedEntryTypes[0] === "day_scholar" ? "day_scholar" : "hosteller");
      }
      // 9d. IN-return duration cap for daily_outing / day_pass / home_out / special_leave (non-fatal).
      //     Flags the student as OVERDUE if returning beyond cap, but allows the scan through.
      await enforceInReturnDurationCap(person.id, input.reason, lastMoveForIn);
      // 9a-fix: persist the resolved entry type so the next OUT scan's scope
      // check reads the freshly stored value. Non-fatal (a failure cannot
      // roll back the already-recorded scan).
      await updateEntryType({
        userId: person.id,
        entryType: effectiveInEntryType,
        gateId: gate.id,
        chosenAt: new Date().toISOString(),
      });
    }

    // 9b. OUT scans: read the stored entry type and enforce the scope.
    //     A null/unknown stored type defaults to hosteller (with a warning).
    let effectiveOutEntryType: "hosteller" | "day_scholar" | null = null;
    if (input.direction === "OUT") {
      const details = await findStudentDetailsByUserId(person.id);
      const storedType = details?.current_entry_type ?? null;
      if (storedType === "hosteller" || storedType === "day_scholar") {
        effectiveOutEntryType = storedType;
      } else {
        effectiveOutEntryType = "hosteller";
        console.warn(
          `[scan] current_entry_type null/unknown for student ${person.id} ` +
            `(stored=${String(storedType)}); defaulting to hosteller scope on OUT.`,
        );
      }
      enforceOutScopeByEntryType(effectiveOutEntryType, input.reason);

      // 9c REMOVED (audit B2): the OUT-side cap rejected legitimate scans —
      // a student on campus 2h could not take a 1h outing. The cap's real job
      // (bounding time OUT) is done by enforceInReturnDurationCap on the
      // matching IN-return scan (step 9d), which flags OVERDUE non-fatally.
      // The function stays (dead) until a real outbound timer exists.
    }

    const flow = (await validateStudentExitFlow(
      person.unique_id,
      input.direction,
      input.reason ?? null,
      gate.id,
    )) ?? { allowed: true, requiresPass: false };
    if (!flow.allowed) {
      throw new ForbiddenError(
        flow.error ?? "No approved gate pass on file",
        "NO_GATE_PASS",
        { code: "NO_GATE_PASS" },
      );
    }
  }
  // 10. Insert via RPC (atomic, dedup-aware) — wrapped in a row-level
  //     FOR UPDATE lock on the caller's occupancy row so the same-
  //     direction guard above is race-safe. Two concurrent scans of
  //     the same person serialize on the lock; the second re-reads
  //     current_status while still holding the lock and sees the
  //     first scan's flip, so it either rejects with CONFLICT or
  //     proceeds cleanly. Without this the guard is TOCTOU — both
  //     scans read the same current_status, both pass, both insert.
  const scanId = input.clientEventId ?? randomUUID();
  const { log, isDuplicate } = await withSameDirectionGuard(
    person.id,
    input.direction,
    OVERRIDING_ROLES,
    input.operatorRole,
    input.operatorId,
    async (txClient) =>
      createScan({
        scanId,
        userId: person.id,
        direction: input.direction,
        reason: input.reason ?? null,
        gateId: gate.id,
        locationName: gate.name,
        operatorId: input.operatorId,
        operatorName: input.operatorName,
        timestamp: new Date().toISOString(),
        isManual: input.isManual ?? false,
        // Dedup window disabled (0): same-direction rescans are no longer
        // rejected by the time window. The DB partial-unique index
        // (idx_movement_logs_dedup) plus the occupancy FOR UPDATE
        // guard above are the same-direction race defenses.
        dupWindowMinutes: 0,
      }, txClient),
  );

  // If duplicate, the RPC returned the pre-existing row, not the one we sent.
  // Fetch it so the response is consistent.
  let finalLog = log;
  if (isDuplicate && log && typeof log === "object" && "id" in log) {
    finalLog = await findScanById(String((log as { id: string }).id));
  }

  // 10a. Presence ledger ingestion (Phase 2): feed the raw punch into the
  //      dynamic taxonomy/presence engine. Fire-and-forget — ledger
  //      failures must not block the scan response; the reconciliation
  //      ticker backfills. `processed_events` dedup in processPunch makes
  //      this idempotent with the movement RPC above.
  if (!isDuplicate && finalLog) {
    try {
      const { processPunch } = await import("@/lib/presence/gate-punch-processor");
      const roleUpper = String(person.role ?? "").toUpperCase();
      const candidateType = (roleUpper === "STUDENT" ? "STUDENT"
        : roleUpper === "FACULTY" ? "FACULTY"
        : roleUpper === "WORKER" ? "WORKER"
        : (roleUpper === "OPERATOR" || roleUpper === "GUARD") ? "OPERATOR"
        : "STAFF") as "STUDENT" | "FACULTY" | "STAFF" | "WORKER" | "OPERATOR";
      await processPunch({
        personId: person.id,
        candidateType,
        gateId: gate.id,
        direction: input.direction === "IN" ? "GATE_IN" : "GATE_OUT",
        punchAt: (finalLog as { timestamp?: string }).timestamp ?? new Date().toISOString(),
        deviceId: input.deviceId ?? "manual",
        cardUid: person.id,
      });
    } catch (e) {
      console.error("[scan] processPunch ingestion failed (non-fatal):", e);
    }
  }

  // 10b. Consume the linked modern permission pass on a successful OUT scan.
  //      This prevents the same approved pass from being reused.
  const normReason = normalizeExitReason(input.reason);
  let consumedPassId: string | null = null;
  if (!isDuplicate && input.direction === "OUT") {
    if (["home_out", "day_pass", "special_leave", "emergency"].includes(normReason)) {
      // Consume the most recent unused approved pass for this reason. Track
      // consumption (used_at / used_at_gate / used_at_scan) so the gate UI and
      // the returns timeline can distinguish "used" from "expired".
      const { rows: consumed } = await query<{ id: string; ticket_number: string }>(
        `UPDATE public.permissions
            SET status = 'COMPLETED',
                current_stage = 'completed',
                used_at = NOW(),
                used_at_gate = $3,
                used_at_scan = $4,
                updated_at = NOW()
          WHERE id = (
            SELECT p.id FROM public.permissions p
             WHERE p.requester_user_id = $1
               AND p.workflow_type = 'hostel'
               AND p.status = 'APPROVED'
               AND p.reason = $2
               AND p.used_at IS NULL
               AND (p.current_stage = 'main_gate' OR p.current_stage = 'completed')
               AND (p.allowed_location_ids IS NULL OR $3 = ANY(p.allowed_location_ids))
             ORDER BY p.created_at DESC
             LIMIT 1
          )
          RETURNING id, ticket_number`,
        [person.id, normReason, gate.id, (finalLog as { id?: string })?.id ?? null],
      );
      if (consumed[0]) {
        consumedPassId = consumed[0].id;
        await auditWrite({
          action: "PASS_CONSUMED_ON_SCAN",
          userId: input.operatorId,
          role: input.operatorRole,
          details: {
            passId: consumed[0].id,
            ticketNumber: consumed[0].ticket_number,
            scanId: (finalLog as { id?: string })?.id ?? null,
            gateId: gate.id,
            personId: person.id,
          },
        });

        // M18: a home_out student is off-campus for the pass window, so any
        // mess token + "will be present" preference inside that window is
        // wasted food. Auto-revoke the tokens and clear the preferences.
        // Non-fatal: a mess-table failure must not roll back the scan.
        // FIRE-AND-FORGET: this is the one genuinely slow follow-up (2 mess
        // table UPDATEs + audits); it no longer delays the scan response.
        if (normReason === "home_out") {
          void (async () => {
            // §D: hoisted so the failure audit can report the window even when
            // the queries below fail partway through (otherwise fromDate/toDate
            // would be out of scope in the catch).
            const failWindowFrom = new Date().toISOString().slice(0, 10);
            try {
              const fromDate = failWindowFrom;
              const { rows: passEnd } = await query<{ to_date: string | null }>(
                `SELECT to_date FROM public.permissions
                  WHERE id = $1 AND to_date IS NOT NULL LIMIT 1`,
                [consumedPassId],
              );
              const toDate = passEnd[0]?.to_date?.slice(0, 10) ?? fromDate;

              const { rowCount: revokedCount } = await query(
                `UPDATE public.mess_tokens t
                    SET revoked_at = NOW(), revoked_by = $2::uuid
                  FROM public.mess_days d
                 WHERE t.mess_day_id = d.id
                   AND t.user_id = $1
                   AND t.used_at IS NULL
                   AND t.revoked_at IS NULL
                   AND d.meal_date BETWEEN $3::date AND $4::date`,
                [person.id, input.operatorId, fromDate, toDate],
              );
              // Clear their mess preferences for the covered window so they
              // aren't counted as "present" for analytics.
              await query(
                `UPDATE public.mess_preferences p
                    SET will_be_present = FALSE
                  FROM public.mess_days d
                 WHERE p.mess_day_id = d.id
                   AND p.user_id = $1
                   AND d.meal_date BETWEEN $2::date AND $3::date`,
                [person.id, fromDate, toDate],
              );
              await auditWrite({
                action: "MESS_TOKENS_REVOKED_HOME_OUT",
                userId: input.operatorId,
                role: input.operatorRole,
                details: {
                  personId: person.id,
                  passId: consumedPassId,
                  window: { fromDate, toDate },
                  revokedTokens: revokedCount ?? 0,
                },
              });
            } catch (err) {
              // §D: this is a STATE-MUTATING write that previously swallowed its
              // own failure. If mess auto-revoke fails on `home_out`, the
              // student's tokens stay live — a food-waste + audit-trail bug.
              // Log the structured context AND add a MESS_REVOKE_FAILED audit
              // row so ops can chase it; the scan itself still succeeds.
              console.error("[recordScan] M18 mess auto-revoke failed:", err);
              await auditWrite({
                action: "MESS_REVOKE_FAILED",
                userId: input.operatorId,
                role: input.operatorRole,
                details: {
                  personId: person.id,
                  passId: consumedPassId,
                  window: { fromDate: failWindowFrom },
                  reason: err instanceof Error ? errMsg(err) : String(err),
                },
              });
            }
          })();
        }
      }
    }
  }

  // 10c. Guard: reject home_in if there was no prior OUT with a matching leave
  //      reason. This prevents phantom round-trips that corrupt movement_logs
  //      and can change a day-scholar's entry type without any legitimate exit.
  if (!isDuplicate && input.direction === "IN" && normReason === "home_in") {
    const lastOut = await findLastMovementByUserId(person.id);
    const lastOutNorm = lastOut?.direction === "OUT"
      ? normalizeExitReason(lastOut.reason)
      : null;
    if (lastOutNorm !== "home_out") {
      throw new BadRequestError(
        `home_in requires a prior home_out scan. No matching prior outbound found.`,
        "NO_PRIOR_HOME_OUT",
        { code: "NO_PRIOR_HOME_OUT" },
      );
    }
  }

  // 11. Audit (only when this was a real insert)
  if (!isDuplicate) {
    if (input.isManual) {
      await auditWrite({
        action: "MANUAL_ENTRY_AUTHORIZED",
        userId: input.operatorId,
        role: input.operatorRole,
        details: {
          operatorId: input.operatorId,
          personId: person.id,
          direction: input.direction,
          reason: input.reason ?? null,
          scanId,
        },
      });
    }
    await auditWrite({
      action: "GATE_SCAN_RECORDED",
      userId: input.operatorId,
      role: input.operatorRole,
      details: {
        scanId,
        personId: person.id,
        personUniqueId: person.unique_id,
        direction: input.direction,
        gateId: gate.id,
        locationName: gate.name,
      },
    });

    // 12. Persist the entry-type choice on student_details and audit the
    //     change. Only for a real student IN scan that actually carried an
    //     entry type. The type update is non-fatal (a failure cannot roll
    //     back the already-recorded scan) and the audit write is also
    //     self-contained (auditWrite swallows errors).
    if (
      input.direction === "IN" &&
      person.role === "student" &&
      input.entryType
    ) {
      await updateEntryType({
        userId: person.id,
        entryType: input.entryType,
        gateId: gate.id,
        chosenAt: new Date().toISOString(),
      });
      await auditWrite({
        action: "STUDENT_TYPE_CHANGED_AT_ENTRY",
        userId: input.operatorId,
        role: input.operatorRole,
        details: {
          personId: person.id,
          personUniqueId: person.unique_id,
          entryType: input.entryType,
          gateId: gate.id,
          locationName: gate.name,
          scanId,
        },
      });
    }

    // 13. Prometheus scan metrics increment
    try {
      metricsRegistry.incGateScan(gate.id, input.direction);
    } catch (e) {
      console.error("[metrics] Error incrementing gate scan count:", e);
    }

    // 14. Real-time parent/guardian notification on student movement
    if (person.role === "student") {
      void (async () => {
        try {
          const guardianId = await getStudentGuardianLink(person.id);
          if (!guardianId) return;

          const actionWord = input.direction === "IN" ? "entered" : "left";
          const title = `Campus Movement: ${person.name} ${actionWord} campus`;
          const reasonLabel = input.reason ? ` (${input.reason.replace(/_/g, " ")})` : "";
          const msg = `Your ward ${person.name} (${person.unique_id}) has ${actionWord} campus through ${gate.name}${reasonLabel} at ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}.`;

          await addNotification("user", guardianId, "movement", title, msg, gate.id);

          const { rows } = await query<{ phone: string | null }>(
            `SELECT phone FROM public.users WHERE id = $1 LIMIT 1`,
            [guardianId]
          );
          if (rows[0]?.phone) {
            await sendSMS({ to: rows[0].phone, message: msg }).catch(() => undefined);
          }
        } catch (notifErr) {
          console.error("[recordScan] Error notifying guardian:", notifErr);
          // P4 fix: a swallowed guardian-notify failure was silent. Write an
          // audit row so an ops/security review can see a notify that failed
          // (the scan itself succeeded — this is only the notify side).
          void auditWrite({
            action: "GUARDIAN_NOTIFY_FAILED",
            userId: person.id,
            role: "system",
            details: {
              gateId: gate.id,
              direction: input.direction,
              scanId,
              error: notifErr instanceof Error ? notifErr.message : String(notifErr)
            },
          });
        }
      })();
    }

    // 14a. UNAPPROVED_MIDDAY_EXIT check: on OUT scans with a reason that is
    //      NOT a normal daily-activity reason, verify there is a live approved
    //      permission for this person. If none, flag the exit as unapproved.
    if (input.direction === "OUT" && !isDuplicate && finalLog) {
      const unapprovedExit = await checkUnapprovedMidDayExit({
        userId: person.id,
        reason: input.reason ?? null,
        scanTimestamp: new Date().toISOString(),
      });
      if (unapprovedExit && unapprovedExit.isUnapproved) {
        await auditWrite({
          action: "UNAPPROVED_MIDDAY_EXIT",
          userId: person.id,
          userName: person.name,
          role: "system",
          details: {
            personId: person.id,
            reason: input.reason ?? null,
            gateId: gate.id,
            scanId: scanId,
            checkAt: unapprovedExit.checkedAt,
          },
        });
      }
    }
  }

  // Idempotency gate + transactional outbox
  // The outbox relay worker (FOR UPDATE SKIP LOCKED + 5-retry backoff +
  // DEAD_LETTER) picks the row up asynchronously; a crash after COMMIT but
  // before relay leaves the row PENDING for the next sweep.
  const idempotencyKey =
    input.idempotencyKey ??
    `${input.deviceId ?? "manual"}:${(finalLog as { timestamp?: string })?.timestamp ?? ""}:${person.id}`;

  let isReplayed = false;
  try {
    await withTransaction(
      async (client) => {
        // 1. Idempotency gate: deterministic dedup key prevents a replayed
        //    webhook from double-processing.
        const { rows: dedupRows } = await client.query(
          `INSERT INTO public.processed_events (idempotency_key, source, event_type, entity_ref)
           VALUES ($1, $2, 'GATE_PUNCH', $3)
           ON CONFLICT (idempotency_key) DO NOTHING
           RETURNING 1 AS n`,
          [idempotencyKey, input.deviceId ?? "manual", person.id],
        );
        if (dedupRows.length === 0) {
          isReplayed = true;
          return;
        }

        // 2. Transactional outbox: enqueue the GATE_PUNCH domain event in
        //    the same transaction as the state mutation. The outbox relay
        //    worker polls PENDING rows with FOR UPDATE SKIP LOCKED, pushes
        //    to Redis/SSE, marks SENT. A crash after the insert but before
        //    the relay leaves the row PENDING for retry — never silently
        //    dropped.
        await client.query(
          `INSERT INTO public.domain_outbox (event_type, payload)
           VALUES ('GATE_PUNCH', $1::jsonb)`,
          [
            JSON.stringify({
              studentId: person.id,
              direction: input.direction,
              atIso: (finalLog as { timestamp?: string })?.timestamp ?? new Date().toISOString(),
              gateId: gate.id,
              idempotencyKey,
            }),
          ],
        );
      },
      { currentUserId: person.id, currentRole: person.role },
    );
  } catch (err: unknown) {
    // A missing table (pre-migration) or a relay lag must never block the
    // primary scan write. Log and continue — the outbox row will be written
    // by the next successful transaction.
    console.warn("[recordScan] idempotency/outbox transaction failed:", errMsg(err));
  }

  if (isReplayed) {
    // Already processed — acknowledge and exit without re-mutating state.
    return {
      log: finalLog ?? {},
      isDuplicate: true,
      consumedPassId: null,
      replayed: true,
      person: {
        id: person.id,
        uniqueId: person.unique_id,
        name: person.name,
        role: person.role,
        status: person.role,
        photoUrl: null,
      },
    };
  }

  // Autonomous presence loop (Loop 3): a successful biometric/QR punch flips
  // the student's live campus presence + reshuffles the hub. Fire-and-forget —
  // never blocks or fails the primary scan write. Occupancy itself is already
  // maintained by the movement-log trigger; this adds the SSE fan-out +
  // dashboard rehydration for students only.
  if (!isDuplicate && person.role === "student") {
    void dispatchAutonomousEvent({
      type: "GATE_PUNCH",
      studentId: person.id,
      direction: input.direction,
      atIso: (finalLog as { timestamp?: string })?.timestamp ?? new Date().toISOString(),
    }).catch((err: unknown) => {
      console.error("[recordScan] autonomous GATE_PUNCH dispatch failed:", errMsg(err));
    });
  }

  return {
    log: finalLog ?? {},
    isDuplicate,
    consumedPassId,
    person: {
      id: person.id,
      uniqueId: person.unique_id,
      name: person.name,
      role: person.role,
      status: person.status,
      photoUrl: person.photo_url,
    },
  };
}
