import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { correctScan } from "@/lib/db";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { assertCsrf } from "@/lib/csrf";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { ScanDirection, ExitReason } from "@/lib/types";
import { log } from "@/lib/log";

function getScanId(req: NextRequest): string {
  const parts = new URL(req.url).pathname.split("/").filter(Boolean);
  const idx = parts.indexOf("scan");
  return idx >= 0 ? parts[idx + 1] ?? "" : "";
}

/**
 * GET /api/gate/scan/[id]
 *
 * One movement/scan record in full, for the /movements/[id] detail page.
 * Includes the person it belongs to and any correction that superseded it,
 * so a reviewer can follow the chain instead of guessing from a list row.
 */
async function handleGet(req: NextRequest) {
  const scanId = getScanId(req);
  if (!scanId) {
    return NextResponse.json(
      { success: false, error: { code: "MISSING_SCAN_ID", message: "scan id required" } },
      { status: 400 },
    );
  }

  const { rows } = await query<Record<string, unknown>>(
    `SELECT m.*,
            u.name            AS person_name,
            u.role            AS person_role,
            u.unique_id       AS person_unique_id,
            u.department_id   AS person_department
       FROM public.movement_logs m
       LEFT JOIN public.users u ON u.id = m.user_id
      WHERE m.id = $1
      LIMIT 1`,
    [scanId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  const row = rows[0];
  if (!row) {
    return NextResponse.json(
      { success: false, error: { code: "SCAN_NOT_FOUND", message: "Movement record not found" } },
      { status: 404 },
    );
  }

  const corrections = await query<Record<string, unknown>>(
    `SELECT id, direction, reason, correction_reason, timestamp, operator_name
       FROM public.movement_logs
      WHERE original_log_id = $1
      ORDER BY timestamp ASC`,
    [scanId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  const original = row.original_log_id
    ? await query<Record<string, unknown>>(
        `SELECT id, direction, reason, timestamp, operator_name
           FROM public.movement_logs
          WHERE id = $1
          LIMIT 1`,
        [row.original_log_id as string],
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; })
    : { rows: [] as Record<string, unknown>[] };

  return NextResponse.json({
    success: true,
    data: {
      movement: {
        id: row.id,
        personId: row.user_id,
        personName: row.person_name ?? null,
        personRole: row.person_role ?? null,
        personUniqueId: row.person_unique_id ?? null,
        personDepartment: row.person_department ?? null,
        direction: row.direction,
        reason: row.reason ?? null,
        gateId: row.location_id ?? null,
        locationName: row.location_name ?? null,
        operatorName: row.operator_name ?? null,
        timestamp: row.timestamp,
        isManual: Boolean(row.is_manual),
        isCorrection: Boolean(row.is_correction),
        correctionReason: row.correction_reason ?? null,
        originalLogId: row.original_log_id ?? null,
        eventType: row.event_type ?? null,
        verificationMethod: row.verification_method ?? null,
        purposeCode: row.purpose_code ?? null,
        outcome: row.outcome ?? null,
        watchlistHit: Boolean(row.watchlist_hit),
        curfewViolation: Boolean(row.curfew_violation),
        duplicateScan: Boolean(row.duplicate_scan),
        photoUrl: row.photo_url ?? null,
        geo: row.geo ?? null,
        subjectRef: row.subject_ref ?? null,
        payload: row.payload ?? null,
      },
      corrections: corrections.rows,
      original: original.rows[0] ?? null,
    },
  });
}

async function handlePatch(
  req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;

  const scanId = getScanId(req);
  if (!scanId) {
    return NextResponse.json(
      { success: false, error: { code: "MISSING_SCAN_ID", message: "scan id required" } },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const newDirection = body.direction as ScanDirection | undefined;
  const newReason = body.reason as ExitReason | undefined;
  const reason = String(body.reason_text ?? body.correctionReason ?? "").trim();

  if (!newDirection || !["IN", "OUT"].includes(newDirection)) {
    return NextResponse.json(
      { success: false, error: { code: "INVALID_DIRECTION", message: "direction must be IN or OUT" } },
      { status: 400 }
    );
  }
  if (!reason) {
    return NextResponse.json(
      { success: false, error: { code: "MISSING_REASON", message: "correctionReason is required" } },
      { status: 400 }
    );
  }

  const supabase = getSupabaseServiceClient();
  const { data: original, error: findErr } = await supabase
    .from("movement_logs")
    .select("id, location_id, operator_id, is_correction")
    .eq("id", scanId)
    .limit(1)
    .maybeSingle();

  if (findErr || !original) {
    return NextResponse.json(
      { success: false, error: { code: "SCAN_NOT_FOUND", message: "Scan not found" } },
      { status: 404 }
    );
  }

  if (original.is_correction) {
    return NextResponse.json(
      { success: false, error: { code: "ALREADY_CORRECTED", message: "This scan is itself a correction — cannot correct again" } },
      { status: 409 }
    );
  }

  // GATE-01 fix: the operator scope check in correctScan compares the scan's
  // gate against the CALLER's gate. Passing the scan's own location_id (as
  // before) made the check always true, so any authenticated user could
  // correct any scan. Resolve the caller's CURRENT gate fresh from the DB
  // (JWT-embedded gateId goes stale after claim-gate), mirroring
  // /api/gate/scan (route.ts:40-48).
  const dbGate = await query<{ location_id: string | null }>(
    "SELECT location_id FROM public.users WHERE id = $1 LIMIT 1",
    [auth.userId]
  ).catch(() => null);
  const callerGateId = dbGate?.rows[0]?.location_id ?? auth.gateId;

  const corrected = await correctScan(
    scanId,
    newDirection,
    newReason,
    reason,
    auth.userId,
    auth.email ?? auth.userId,
    auth.role,
    callerGateId
  );

  if (!corrected) {
    return NextResponse.json(
      { success: false, error: { code: "CORRECTION_FAILED", message: "Correction could not be recorded" } },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true, data: corrected });
}

export const GET = withApiChain(handleGet, {
  route: "/api/gate/scan/[id]",
  auth: "user",
  requiredRole: [
    "admin", "sysadmin", "supervisor", "principal", "vice_principal",
    "dean", "hod", "guardian", "parent", "operator",
  ],
  rateLimit: { keyPrefix: "gate_scan_detail", maxRequests: 60 },
});

export const PATCH = withApiChain(handlePatch, {
  route: "/api/gate/scan/[id]",
  auth: "user",
  // GATE-01: corrections rewrite movement/occupancy/audit state — mutation-tier
  // roles only. (Previously no requiredRole: any authenticated user, incl.
  // students, could correct any scan within the 1h window.)
  requiredRole: ["operator", "supervisor", "principal", "admin", "sysadmin"],
  csrf: true,
  rateLimit: {
  windowMs: 60_000,
  maxRequests: 20,
},
});
