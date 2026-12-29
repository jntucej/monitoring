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

    // 2. Upsert the open issue (idempotent on rule+entity_type+entity_id).
    //    A RESOLVED issue that the detector returns again flips to REOPENED.
    const up = await query<{ id: string; status: string; is_new: boolean }>(
      `INSERT INTO public.integrity_issues
         (rule, entity_type, entity_id, severity, status, evidence, affected_modules,
          recommended_correction, first_detected_at, last_detected_at, detected_source)
       VALUES ($1, $2, $3::uuid, $4, 'OPEN', $5::jsonb, $6::jsonb, $7, now(), now(), $8)
       ON CONFLICT (rule, entity_type, entity_id)
       DO UPDATE SET last_detected_at = now(),
                     severity = EXCLUDED.severity,
                     evidence = EXCLUDED.evidence,
                     affected_modules = EXCLUDED.affected_modules,
                     recommended_correction = EXCLUDED.recommended_correction,
                     status = CASE WHEN integrity_issues.status = 'RESOLVED'
                                   THEN 'REOPENED'
                                   ELSE integrity_issues.status
                              END,
                     detected_source = COALESCE(integrity_issues.detected_source, EXCLUDED.detected_source),
                     updated_at = now()
       RETURNING id, status, (xmax = 0) AS is_new`,
      [
        issue.issueId,
        issue.entity,
        entityId,
        issue.severity,
        JSON.stringify({ expected: issue.expected, actual: issue.actual, evidence: issue.evidence }),
        JSON.stringify(issue.affectedModules ?? []),
        issue.recommendedCorrection,
        source,
      ],
    ).then((r) => r.rows[0]);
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

async function logIssueEvent(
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
