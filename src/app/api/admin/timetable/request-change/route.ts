import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import {
  buildChangeRequestBundle,
  computeWorkloadDiff,
  resolveTimetableAuthority,
  scopeForAction,
  type AuditHistoryRow,
} from "@/lib/kernel/timetable-governance";
import { buildTimetableCatalog } from "@/server/services/autonomous/timetable-studio";
import {
  TIMETABLE_TENANT_ID,
  TIMETABLE_VIEW_ROLES,
} from "@/lib/timetable-roles";

/**
 * POST /api/admin/timetable/request-change — "Request Timetable Change".
 *
 * Available to EVERY view role (faculty, student, HOD, committee, admin, ...).
 * A caller who lacks authority is never dead-ended: the request is billed up
 * the Steward → Owner → Custodian chain and returns the complete context
 * bundle the next authority needs:
 *
 *   section_id, template_id, policy_version, conflict_linter_report,
 *   workload_diff, audit_history
 *
 * The request itself (outbox event + audit_trail + SLA deadline watch) commits
 * atomically through `withOutboxTransaction`.
 */
async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  const body = await req.json().catch(() => ({}));
  const reason = String(body.reason ?? "").trim();
  if (!reason) {
    return NextResponse.json(
      { success: false, error: { message: "reason is required" } },
      { status: 400 },
    );
  }

  try {
    const catalog = await buildTimetableCatalog(TIMETABLE_TENANT_ID, {
      role: auth.role,
      departmentId: auth.departmentId,
      userId: auth.userId,
    });

    const scope =
      typeof body.scope === "string" && body.scope
        ? body.scope
        : scopeForAction(String(body.action ?? "section_timetable"));

    const resolution = resolveTimetableAuthority(
      auth.role,
      scope,
      catalog.governance,
    );

    const template = catalog.template;
    const templateId = body.templateId ?? template?.id ?? null;
    const sectionId =
      body.sectionId ??
      (catalog.entries.length > 0
        ? [...new Set(catalog.entries.map((e) => e.sectionId))].join(",")
        : null);

    const linterReport = {
      valid:
        catalog.lintDiagnostics.filter((d) => d.severity === "error").length ===
        0,
      diagnostics: catalog.lintDiagnostics,
    };

    const workloadDiff = computeWorkloadDiff(
      catalog.allocations.map((a) => ({
        id: a.id,
        sectionId: a.sectionId,
        courseCode: a.courseCode,
        shortForm: a.shortForm,
        subjectName: a.subjectName,
        targetPeriods: a.targetPeriods,
        facultyIds: a.facultyIds,
      })),
      catalog.entries.map((e) => ({
        allocationId: e.allocationId,
        spanPeriods: e.spanPeriods,
      })),
    );

    let auditHistory: AuditHistoryRow[] = [];
    try {
      const auditRes = await query(
        `SELECT id::text AS id, action_key, actor_id::text AS actor_id,
                actor_role, created_at, payload_snapshot
           FROM public.audit_trail
          WHERE action_key LIKE 'timetable%'
          ORDER BY created_at DESC
          LIMIT 25`,
      );
      auditHistory = (auditRes?.rows ?? []) as AuditHistoryRow[];
    } catch {
      auditHistory = [];
    }

    const bundle = buildChangeRequestBundle({
      sectionId: sectionId ? String(sectionId) : null,
      templateId: templateId ? String(templateId) : null,
      policyVersion:
        (template?.policyVersionId as string | undefined) ||
        (template?.policy_version_id as string | undefined) ||
        null,
      linterReport,
      workloadDiff,
      auditHistory,
      requestedBy: auth.userId,
      requestedRole: auth.role,
      reason,
      scope,
      resolution,
    });

    const requestId = randomUUID();
    const dueAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const assignedRole =
      resolution.escalateToRoles[0] ??
      catalog.governance.tiers.find((t) => t.scope === scope)?.owner_roles[0] ??
      catalog.governance.tiers[0]?.steward_roles[0] ??
      "STEWARD";

    await withOutboxTransaction(
      async () => requestId,
      {
        tenantId: TIMETABLE_TENANT_ID,
        eventType: "TimetableChangeRequested",
        scopeFilter: { scope, template_id: templateId ?? null },
        payload: {
          request_id: requestId,
          context_bundle: bundle,
          forwarded_to_roles: resolution.escalateToRoles,
          next_authority: resolution.nextAuthority,
          assigned_role: assignedRole,
        },
      },
      {
        tenantId: TIMETABLE_TENANT_ID,
        watchType: "SLA_ESCALATION",
        entityId: requestId,
        assignedRole,
        dueAt,
      },
      {
        tenantId: TIMETABLE_TENANT_ID,
        actorId: auth.userId,
        actorRole: auth.role,
        actionKey: "timetable.change_requested",
        reason,
        payloadSnapshot: {
          request_id: requestId,
          scope,
          section_id: bundle.section_id,
          template_id: bundle.template_id,
          next_authority: bundle.next_authority,
          escalate_to_roles: bundle.escalate_to_roles,
        },
      },
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          requestId,
          dueAt,
          forwardedTo: resolution.escalateToRoles,
          nextAuthority: resolution.nextAuthority,
          allowed: resolution.allowed,
          contextBundle: bundle,
        },
      },
      { status: 201 },
    );
  } catch {
    return NextResponse.json(
      { success: false, error: { message: "Failed to submit change request" } },
      { status: 500 },
    );
  }
}

export const POST = withMutationGuard(handlePost, {
  requiredRole: TIMETABLE_VIEW_ROLES,
});
