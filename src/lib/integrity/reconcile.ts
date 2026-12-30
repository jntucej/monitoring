// src/lib/integrity/reconcile.ts
// Persistence + routing + verification for integrity issues.
//
// Acceptance condition (2026-12-29): a person inserted directly into the DB
// without its required relationships must EVENTUALLY appear as a PERSISTENT,
// evidence-backed issue assigned to the correct authorized role — and REMAIN
// unresolved until the relationship is actually corrected and re-verified.
//
// Idempotent: re-running against an unchanged dataset refreshes
// last_detected_at only; re-detection of a corrected record flips the issue
// to RESOLVED (verification-driven, never click-driven).

import { query } from "@/lib/postgres";
import { runIntegrityDetection, type IntegrityIssue } from "@/lib/integrity-center";
import { resolveIssueOwner } from "./owner";
import { publishNotification } from "@/lib/notifications/bus";

export interface ReconcileResult {
  detected: number;
  created: number;
  reaffirmed: number;
  resolved: number;
  assigned: number;
  notified: number;
}

export type DetectedSource = "API" | "IMPORT" | "DB_TRIGGER" | "RECONCILER";

/**
 * Run every detector, upsert the open issues, route unassigned ones to the
 * authorized role + canonical scope, and resolve any persisted issue whose
 * detector no longer returns the record.
 *
 * `focusEntityIds` scopes the run (DB-trigger path): only issues for those
 * entities are upserted/re-verified, so a mutation event does not re-ping
 * unrelated open issues. `source` records how this run was triggered.
 */
export async function reconcileIntegrity(opts?: {
  actorId?: string | null;
  actorRole?: string;
  source?: DetectedSource;
  focusEntityIds?: string[];
}): Promise<ReconcileResult> {
  const actorId = opts?.actorId ?? null;
  const actorRole = opts?.actorRole ?? "system/integrity-scan";
  const source: DetectedSource = opts?.source ?? "RECONCILER";
  const focus = opts?.focusEntityIds?.length ? new Set(opts.focusEntityIds) : null;
  const result: ReconcileResult = { detected: 0, created: 0, reaffirmed: 0, resolved: 0, assigned: 0, notified: 0 };

  // 1. Detect (read-only).
  const detected = await runIntegrityDetection();
  result.detected = detected.length;

  // Transitions this run: issues that are NEW or REOPENED — the only ones
  // that get a notification (hourly re-scans must not re-ping the owner).
  const transitions: Array<{
    id: string;
    rule: string;
    entity: string;
    entityId: string;
    severity: string;
    state: "NEW" | "REOPENED";
  }> = [];

  for (const issue of detected) {
    const entityId = extractEntityId(issue);
    if (!entityId) continue; // rule without a single affected record
    if (focus && !focus.has(entityId)) continue; // DB-trigger path: stay scoped

    // 2. Idempotently persist the open issue. The live unique index is
    //    (rule, entity_type, entity_id, STATUS) — one row per status — so a
    //    plain ON CONFLICT (rule, entity_type, entity_id) has no matching
    //    arbiter. We therefore upsert in SELECT-then-branch form:
    //      • an OPEN-family row exists      → re-affirm (UPDATE)
    //      • only a RESOLVED row exists    → flip it to REOPENED
    //      • no row at all                 → INSERT a new OPEN row
    // Second runs find the OPEN/REOPENED row and only UPDATE it (idempotent).
    const evidenceJson = JSON.stringify({ expected: issue.expected, actual: issue.actual, evidence: issue.evidence });
    const modulesJson = JSON.stringify(issue.affectedModules ?? []);
    const OPEN_FAMILY = `status IN ('OPEN','ACKNOWLEDGED','IN_PROGRESS','REOPENED')`;
    const openRow = await query<{ id: string; status: string }>(
      `SELECT id, status FROM public.integrity_issues
        WHERE rule = $1 AND entity_type = $2 AND entity_id = $3::uuid AND ${OPEN_FAMILY}
        LIMIT 1`,
      [issue.issueId, issue.entity, entityId],
    );

    let up: { id: string; status: string; is_new: boolean };
    if (openRow.rows[0]) {
      const e = openRow.rows[0];
      await query(
        `UPDATE public.integrity_issues
            SET severity = $2,
                evidence = $3::jsonb,
                affected_modules = $4::jsonb,
                recommended_correction = $5,
                detected_source = COALESCE(detected_source, $6),
                last_detected_at = now(),
                updated_at = now()
          WHERE id = $1`,
        [e.id, issue.severity, evidenceJson, modulesJson, issue.recommendedCorrection, source],
      );
      up = { id: e.id, status: e.status, is_new: false };
    } else {
      const resolvedRow = await query<{ id: string }>(
        `SELECT id FROM public.integrity_issues
          WHERE rule = $1 AND entity_type = $2 AND entity_id = $3::uuid AND status = 'RESOLVED'
          LIMIT 1`,
        [issue.issueId, issue.entity, entityId],
      );
      if (resolvedRow.rows[0]) {
        // Previously resolved but the detector fires again → reopen it.
        await query(
          `UPDATE public.integrity_issues
              SET status = 'REOPENED',
                  resolved_at = NULL,
                  resolved_by = NULL,
                  severity = $2,
                  evidence = $3::jsonb,
                  affected_modules = $4::jsonb,
                  recommended_correction = $5,
                  detected_source = COALESCE(detected_source, $6),
                  last_detected_at = now(),
                  updated_at = now()
            WHERE id = $1`,
          [resolvedRow.rows[0].id, issue.severity, evidenceJson, modulesJson, issue.recommendedCorrection, source],
        );
        up = { id: resolvedRow.rows[0].id, status: "REOPENED", is_new: false };
      } else {
        const ins = await query<{ id: string; status: string }>(
          `INSERT INTO public.integrity_issues
             (rule, entity_type, entity_id, severity, status, evidence, affected_modules,
              recommended_correction, first_detected_at, last_detected_at, detected_source)
           VALUES ($1, $2, $3::uuid, $4, 'OPEN', $5::jsonb, $6::jsonb, $7, now(), now(), $8)
           RETURNING id, status`,
          [issue.issueId, issue.entity, entityId, issue.severity, evidenceJson, modulesJson, issue.recommendedCorrection, source],
        );
        up = { id: ins.rows[0].id, status: "OPEN", is_new: true };
      }
    }
    if (!up) continue;
    result.created++; // insert and upsert both return a row; "created" = detected-and-persisted

    if (up.is_new || up.status === "REOPENED") {
      transitions.push({
        id: up.id,
        rule: issue.issueId,
        entity: issue.entity,
        entityId,
        severity: issue.severity,
        state: up.is_new ? "NEW" : "REOPENED",
      });
    }

    // 3. Route: only while OPEN and unowned — never overwrite a human's assignment.
    const cur = await query<{ owner_role: string | null; assigned_user_id: string | null }>(
      `SELECT owner_role, assigned_user_id FROM public.integrity_issues WHERE id = $1`,
      [up.id],
    );
    const ownerRow = cur.rows[0];
    if (ownerRow && !ownerRow.assigned_user_id && !ownerRow.owner_role) {
      const owner = await resolveIssueOwner(issue);
      await query(
        `UPDATE public.integrity_issues SET owner_role = $2, owner_scope = $3, updated_at = now() WHERE id = $1`,
        [up.id, owner.ownerRole, owner.ownerScope],
      );
      await logIssueEvent(up.id, "ASSIGNED", actorId, actorRole, {
        owner_role: owner.ownerRole,
        owner_scope: owner.ownerScope,
        rationale: owner.rationale,
      });
      result.assigned++;
    }
  }

  // 3b. Notify the owning role about every NEW / REOPENED issue from this run.
  //     Transition-based: re-scans of unchanged open issues stay silent.
  for (const t of transitions) {
    const { rows: ownerRows } = await query<{ owner_role: string | null }>(
      `SELECT owner_role FROM public.integrity_issues WHERE id = $1`,
      [t.id],
    );
    const ownerRole = ownerRows[0]?.owner_role ?? "sysadmin";
    const delivered = await publishNotification({
      eventType: "integrity_issue",
      scope: `role:${ownerRole}`,
      payload: {
        rule: t.rule,
        entity: t.entity,
        entity_id: t.entityId,
        severity: t.severity,
        owner_role: ownerRole,
        state: t.state,
      },
      priority: t.severity === "critical" ? "urgent" : t.severity === "high" ? "high" : "normal",
      actorRole,
    });
    result.notified += delivered;
    await logIssueEvent(t.id, t.state === "NEW" ? "NOTIFIED" : "REOPENED", actorId, actorRole, {
      state: t.state,
      owner_role: ownerRole,
      delivered,
    });
  }

  // 4. Verification: a persisted non-RESOLVED issue whose detector no longer
  //    returns that record has been corrected → RESOLVED (with audit event).
  const openIssues = await query<{ id: string; rule: string; entity_type: string; entity_id: string }>(
    `SELECT id, rule, entity_type, entity_id
       FROM public.integrity_issues
      WHERE status IN ('OPEN','ACKNOWLEDGED','IN_PROGRESS','REOPENED')`,
  );
  for (const row of openIssues.rows) {
    if (focus && !focus.has(row.entity_id)) continue; // stay scoped on the trigger path
    const stillDetected = detected.some(
      (i) => i.issueId === row.rule && i.entity === row.entity_type && extractEntityId(i) === row.entity_id,
    );
    if (!stillDetected) {
      const { rows: ownerRows } = await query<{ owner_role: string | null }>(
        `SELECT owner_role FROM public.integrity_issues WHERE id = $1`,
        [row.id],
      );
      await query(
        `UPDATE public.integrity_issues
           SET status = 'RESOLVED', resolved_at = now(), resolved_by = $2,
               resolution_note = 're-detection confirms the required relationship now resolves',
               updated_at = now()
         WHERE id = $1`,
        [row.id, actorId],
      );
      await logIssueEvent(row.id, "RESOLVED", actorId, actorRole, {
        verifier: "integrity-reconcile",
        note: "Detector no longer returns this record; relationship verified present.",
      });
      // Tell the owning role the issue is verified-closed.
      const ownerRole = ownerRows[0]?.owner_role ?? "sysadmin";
      await publishNotification({
        eventType: "integrity_resolved",
        scope: `role:${ownerRole}`,
        payload: {
          rule: row.rule,
          entity: row.entity_type,
          entity_id: row.entity_id,
          owner_role: ownerRole,
        },
        priority: "low",
        actorRole,
      });
      result.resolved++;
    }
  }

  // 5. Re-affirmation bookkeeping: how many open issues were refreshed.
  const stillOpen = await query<{ n: number }>(
    `SELECT count(*)::int AS n FROM public.integrity_issues WHERE status = 'OPEN'`,
  );
  result.reaffirmed = stillOpen.rows[0]?.n ?? 0;

  return result;
}

/**
 * The entity id a detection points at. Student/faculty issues carry the user
 * id; class issues the class id; rule families without a single affected
 * record (outbox aging) return null and are skipped from persistence.
 */
function extractEntityId(issue: IntegrityIssue): string | null {
  const a = issue.affected ?? {};
  const cand =
    a.userId ?? a.studentId ?? a.student ?? a.facultyId ?? a.faculty ?? a.classId ?? a.class ??
    a.slotId ?? a.recordId ?? a.assignmentId ?? a.allotment;
  return typeof cand === "string" && cand.length > 0 ? cand : null;
}

export async function logIssueEvent(
  issueId: string,
  type: string,
  actorId: string | null,
  actorRole: string,
  details: Record<string, unknown>,
): Promise<void> {
  await query(
    `INSERT INTO public.integrity_issue_events (issue_id, event_type, actor_id, actor_role, details)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [issueId, type, actorId, actorRole, JSON.stringify(details)],
  );
}
