// /api/cron/integrity-reconcile — POST
// Periodic integrity reconciliation (audit 2026-12-29, spec §4/§10 Phase 3–4).
//
// Runs the read-only detectors, persists open integrity_issues, routes each
// to the authorized role + canonical scope, and resolves (with verification)
// any issue whose detector no longer returns the record. Idempotent: re-running
// against unchanged data refreshes last_detected_at only.
//
// This is the "eventual detection" path for directly-inserted records: even if
// no outbox/trigger fired, the scheduled scan will surface a person that is
// missing required relationships as a persistent, evidence-backed, role-routed
// issue.
//
// Bounded to operator scope; requires the cron secret (requireCronAuth).

import { errMsg } from "@/lib/err-msg";
import { NextRequest } from "next/server";
import { requireCronAuth } from "@/server/http/cron-auth";
import { reconcileIntegrity, type DetectedSource } from "@/lib/integrity/reconcile";

export async function POST(req: NextRequest) {
  const unauthorized = requireCronAuth(req);
  if (unauthorized) return unauthorized;

  // Optional scoping (DB-trigger path): { entityIds: string[], source: 'DB_TRIGGER' }
  // Omitted body = full sweep (the hourly reconciler path).
  let entityIds: string[] | undefined;
  let source: DetectedSource | undefined;
  try {
    const body = await req.json().catch(() => null);
    if (body?.entityIds?.length) {
      entityIds = body.entityIds.filter((x: unknown) => typeof x === "string").slice(0, 200);
    }
    if (body?.source && ["API", "IMPORT", "DB_TRIGGER", "RECONCILER"].includes(body.source)) {
      source = body.source;
    }
  } catch {
    /* body is optional */
  }

  try {
    const result = await reconcileIntegrity({
      actorId: null,
      actorRole: "system/integrity-scan",
      source,
      focusEntityIds: entityIds,
    });
    return Response.json({
      success: true,
      data: result,
    });
  } catch (e) {
    return Response.json({ success: false, error: errMsg(e) }, { status: 500 });
  }
}
