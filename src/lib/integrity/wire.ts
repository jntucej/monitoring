// src/lib/integrity/wire.ts
// Verification-driven "wire" actions for open integrity issues (Phase B).
//
// A wire = write the MISSING LINK, inside withOutboxTransaction (domain write
// + outbox + audit_trail, one ACID commit), then RE-RUN the scoped detectors.
// The issue flips to RESOLVED only when the detector is clean — never on
// click (spec §9). Allowed targets are an allowlist per rule; everything
// else must be FORWARDED with context, not wired blind.
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { reconcileIntegrity, logIssueEvent } from "./reconcile";
import type { AuthContext } from "@/lib/authContext";

const TENANT = "00000000-0000-0000-0000-000000000000";

export type WireTarget =
  | { kind: "department"; code: string }
  | { kind: "class-enrollment"; classId: string }
  | { kind: "slot-deactivate"; slotId: string }
  | { kind: "period-create"; classId: string; periodNo: number; dayOfWeek: number };

/** Allowlist: which rules accept which wire targets. Unlisted → forward-only. */
const WIRE_TARGETS_BY_RULE: Record<string, WireTarget["kind"][]> = {
  "I-10-missing-department-workplace": ["department"],
  "I-04-department-identifier-mismatch": ["department"],
  "I-01-student-without-details": ["class-enrollment", "department"],
  "I-03-missing-current-enrollment": ["class-enrollment"],
  "I-02-dangling-enrollment-class": ["class-enrollment"],
  "I-14-duplicate-active-slot": ["slot-deactivate"],
  "I-15-attendance-session-no-timetable-source": ["period-create"],
};

export function wireTargetsForRule(rule: string): WireTarget["kind"][] {
  return WIRE_TARGETS_BY_RULE[rule] ?? [];
}

export interface IssueRow {
  id: string;
  rule: string;
  entity_type: string;
  entity_id: string;
  severity: string;
  status: string;
  owner_role: string | null;
  owner_scope: string | null;
  evidence: Record<string, unknown>;
}

export async function getIssue(id: string): Promise<IssueRow | null> {
  const { rows } = await query<IssueRow>(
    `SELECT id, rule, entity_type, entity_id, severity, status,
            owner_role, owner_scope, evidence::jsonb AS evidence
       FROM public.integrity_issues WHERE id = $1::uuid`,
    [id],
  );
  return rows[0] ?? null;
}

/**
 * Authorization: privileged roles wire/forward anything; everyone else only
 * issues where owner_role = my role AND (no scope, or my live scope matches
 * owner_scope by code or UUID).
 */
export async function assertCanModifyIssue(issue: IssueRow, auth: AuthContext): Promise<void> {
  if (["admin", "sysadmin", "dean", "principal"].includes(auth.role)) return;
  if (issue.owner_role !== auth.role) {
    throw new Error(`FORBIDDEN: issue is owned by '${issue.owner_role ?? "unowned"}', you are '${auth.role}'`);
  }
  if (!issue.owner_scope) return; // unscoped issue → any holder of the role
  // D-022: users.department_id is a TEXT code; owner_scope stores that code.
  const caller = await query<{ code: string | null }>(
    `SELECT u.department_id::text AS code FROM public.users u WHERE u.id = $1`,
    [auth.userId],
  );
  const mine = new Set([caller.rows[0]?.code].filter((x): x is string => Boolean(x)));
  // Hostel-managers scope by block they supervise.
  const blocks = await query<{ block: string }>(
    `SELECT DISTINCT block FROM public.hostel_rooms WHERE warden_id = $1 AND block IS NOT NULL`,
    [auth.userId],
  );
  blocks.rows.forEach((b) => mine.add(b.block));
  if (!mine.has(issue.owner_scope)) {
    throw new Error(`FORBIDDEN: issue scope '${issue.owner_scope}' is outside your live scope`);
  }
}

/** D-022: department identifiers are TEXT CODES everywhere (users.department_id
 * and student_details.department are codes, not uuids). Resolve the code. */
async function resolveDepartmentCode(code: string): Promise<string | null> {
  const { rows } = await query<{ code: string }>(
    `SELECT code FROM public.departments WHERE upper(code) = upper($1) LIMIT 1`,
    [code],
  );
  return rows[0]?.code ?? null;
}

/**
 * Write the missing link for `issue` (allowlisted target), inside one
 * ACID transaction (domain write + outbox + audit_trail), then re-run the
 * scoped detectors. Returns the post-verification state.
 */
export async function wireIssue(
  issue: IssueRow,
  target: WireTarget,
  auth: AuthContext,
): Promise<{ resolved: boolean; stillOpen: string[]; auditKey: string }> {
  if (!issue.status.match(/OPEN|ACKNOWLEDGED|IN_PROGRESS|REOPENED/)) {
    throw new Error(`NOT_OPEN: issue ${issue.id} is ${issue.status}`);
  }
  const allowed = WIRE_TARGETS_BY_RULE[issue.rule] ?? [];
  if (!allowed.includes(target.kind)) {
    throw new Error(
      `TARGET_NOT_ALLOWED: rule ${issue.rule} accepts [${allowed.join(", ") || "nothing"}] — forward instead`,
    );
  }

  const auditKey = `INTEGRITY_WIRED_${issue.rule}`;
  switch (target.kind) {
    case "department": {
      const deptCode = await resolveDepartmentCode(target.code);
      if (!deptCode) throw new Error(`VALUE_NOT_FOUND: no department with code '${target.code}'`);
      await withOutboxTransaction(
        async (tx) => {
          // Both department identifiers are TEXT CODES (D-022): faculty-side
          // users.department_id and student-side student_details.department.
          await tx.query(
            `UPDATE public.users SET department_id = $2, updated_at = now() WHERE id = $1::uuid`,
            [issue.entity_id, deptCode],
          );
          const { rows } = await tx.query<{ id: string }>(
            `SELECT 1 FROM public.student_details WHERE user_id = $1::uuid`,
            [issue.entity_id],
          );
          if (rows.length > 0) {
            await tx.query(
              `UPDATE public.student_details SET department = $2 WHERE user_id = $1::uuid`,
              [issue.entity_id, deptCode],
            );
          }
        },
        {
          tenantId: TENANT,
          eventType: "integrity.wired",
          payload: { issueId: issue.id, rule: issue.rule, entityId: issue.entity_id, target },
        },
        undefined,
        {
          tenantId: TENANT,
          actorId: auth.userId,
          actorRole: auth.role,
          actionKey: auditKey,
          reason: `wired ${issue.rule} for ${issue.entity_type}/${issue.entity_id} (department ${target.code})`,
          payloadSnapshot: { issueId: issue.id, target },
        },
      );
      break;
    }
    case "class-enrollment": {
      const { rows } = await query<{ id: string }>(
        `SELECT id FROM public.classes WHERE id = $1::uuid`,
        [target.classId],
      );
      if (!rows[0]) throw new Error(`VALUE_NOT_FOUND: no live class '${target.classId}'`);
      await withOutboxTransaction(
        async (tx) => {
          // Upsert the canonical enrollment row (I-01 = no row at all).
          await tx.query(
            `INSERT INTO public.student_details (user_id, class_id)
             VALUES ($1::uuid, $2::uuid)
             ON CONFLICT (user_id) DO UPDATE SET class_id = EXCLUDED.class_id`,
            [issue.entity_id, target.classId],
          );
        },
        {
          tenantId: TENANT,
          eventType: "integrity.wired",
          payload: { issueId: issue.id, rule: issue.rule, entityId: issue.entity_id, target },
        },
        undefined,
        {
          tenantId: TENANT,
          actorId: auth.userId,
          actorRole: auth.role,
          actionKey: auditKey,
          reason: `wired ${issue.rule} for ${issue.entity_type}/${issue.entity_id} (class ${target.classId})`,
          payloadSnapshot: { issueId: issue.id, target },
        },
      );
      break;
    }
    case "slot-deactivate": {
      const { rows } = await query<{ id: string }>(
        `SELECT id FROM public.timetable_slots WHERE id = $1::uuid`,
        [target.slotId],
      );
      if (!rows[0]) throw new Error(`VALUE_NOT_FOUND: no timetable slot '${target.slotId}'`);
      await withOutboxTransaction(
        async (tx) => {
          await tx.query(
            `UPDATE public.timetable_slots SET is_active = false, updated_at = now() WHERE id = $1::uuid`,
            [target.slotId],
          );
        },
        {
          tenantId: TENANT,
          eventType: "integrity.wired",
          payload: { issueId: issue.id, rule: issue.rule, entityId: issue.entity_id, target },
        },
        undefined,
        {
          tenantId: TENANT,
          actorId: auth.userId,
          actorRole: auth.role,
          actionKey: auditKey,
          reason: `deactivated duplicate slot ${target.slotId} for ${issue.rule}`,
          payloadSnapshot: { issueId: issue.id, target },
        },
      );
      break;
    }
    case "period-create": {
      if (!Number.isInteger(target.periodNo) || target.periodNo < 1 || target.periodNo > 9 ||
          !Number.isInteger(target.dayOfWeek) || target.dayOfWeek < 1 || target.dayOfWeek > 7) {
        throw new Error("VALIDATION: period_no must be 1-9 and day_of_week 1-7");
      }
      const dup = await query<{ id: string }>(
        `SELECT id FROM public.class_periods
          WHERE class_id = $1::uuid AND period_no = $2 AND day_of_week = $3
          LIMIT 1`,
        [target.classId, target.periodNo, target.dayOfWeek],
      );
      if (dup.rows[0]) throw new Error("ALREADY_EXISTS: that period slot is already scheduled");
      const cls = await query<{ id: string }>(
        `SELECT id FROM public.classes WHERE id = $1::uuid`,
        [target.classId],
      );
      if (!cls.rows[0]) throw new Error(`VALUE_NOT_FOUND: no class '${target.classId}'`);
      await withOutboxTransaction(
        async (tx) => {
          await tx.query(
            `INSERT INTO public.class_periods (class_id, period_no, day_of_week, slot_status)
             VALUES ($1::uuid, $2, $3, 'SCHEDULED')`,
            [target.classId, target.periodNo, target.dayOfWeek],
          );
        },
        {
          tenantId: TENANT,
          eventType: "integrity.wired",
          payload: { issueId: issue.id, rule: issue.rule, entityId: issue.entity_id, target },
        },
        undefined,
        {
          tenantId: TENANT,
          actorId: auth.userId,
          actorRole: auth.role,
          actionKey: auditKey,
          reason: `scheduled missing period ${target.periodNo} (day ${target.dayOfWeek}) for class ${target.classId}`,
          payloadSnapshot: { issueId: issue.id, target },
        },
      );
      break;
    }
  }

  await logIssueEvent(issue.id, "WIRED", auth.userId, auth.role, {
    target,
    audit_key: auditKey,
    note: "missing link written in-transaction; detector re-run follows (verification-driven).",
  });

  // Re-run the scoped detectors: RESOLVED only when clean.
  const result = await reconcileIntegrity({
    actorId: auth.userId,
    actorRole: auth.role,
    source: "API",
    focusEntityIds: [issue.entity_id],
  });
  const after = await getIssue(issue.id);
  const resolved = after?.status === "RESOLVED";
  if (resolved) {
    await logIssueEvent(issue.id, "RESOLVED_VERIFIED", auth.userId, auth.role, {
      verifier: "wire-endpoint",
      target: target.kind,
      reconciled: result,
    });
  }
  return {
    resolved,
    stillOpen: resolved ? [] : [issue.rule],
    auditKey,
  };
}

/** Forward an issue to another role/scope with full context (spec §3). */
export async function forwardIssue(
  issue: IssueRow,
  to: { role: string; scope?: string | null; comment: string },
  auth: AuthContext,
): Promise<{ ownerRole: string; ownerScope: string | null }> {
  const VALID_ROLES = [
    "admin", "sysadmin", "hod", "dean", "principal", "faculty",
    "deputy_warden", "hostel_manager", "supervisor", "oie", "vice_principal",
  ];
  if (!VALID_ROLES.includes(to.role)) {
    throw new Error(`VALUE_NOT_FOUND: '${to.role}' is not a wire-able role`);
  }
  if (!to.comment || to.comment.trim().length < 10) {
    throw new Error("VALIDATION: forward requires a context comment (≥10 chars)");
  }
  await query(
    `UPDATE public.integrity_issues
        SET owner_role = $2, owner_scope = $3, updated_at = now()
      WHERE id = $1::uuid`,
    [issue.id, to.role, to.scope ?? null],
  );
  await logIssueEvent(issue.id, "FORWARDED", auth.userId, auth.role, {
    from_role: issue.owner_role,
    from_scope: issue.owner_scope,
    to_role: to.role,
    to_scope: to.scope ?? null,
    comment: to.comment,
  });
  return { ownerRole: to.role, ownerScope: to.scope ?? null };
}
