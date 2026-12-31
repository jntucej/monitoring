// src/app/api/parent/consent/route.ts
// GET  /api/parent/consent — ward pass-consent queue derived from real
//      public.location_passes rows where student_details.guardian_id = parent.
// POST /api/parent/consent — approve or decline a ward's pass consent.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

interface WardRow {
  user_id: string;
  name: string | null;
  roll: string | null;
}

interface PassRow {
  id: string;
  user_id: string;
  requester_name: string;
  reason: string;
  guardian_status: string;
  from_datetime: string;
  to_datetime: string;
  requested_at: string;
}

const REASON_TO_CODE: Record<string, string> = {
  "Home Out": "outpass_home",
  home_out: "outpass_home",
  "Day Out": "local_outing",
  Day_Pass: "local_outing",
  day_pass: "local_outing",
  daily_outing: "local_outing",
  Outing: "local_outing",
  "Daily Outing": "local_outing",
  Leave: "overnight_out",
  "Special Leave": "overnight_out",
  "Weekend Outing": "overnight_out",
  Regular: "local_outing",
  Emergency: "emergency_leave",
};

function mapStatus(guardianStatus: string): "pending" | "approved" | "declined" {
  if (guardianStatus === "REJECTED" || guardianStatus === "DECLINED") return "declined";
  if (guardianStatus === "PENDING") return "pending";
  return "approved";
}

async function wardsFor(parentId: string): Promise<WardRow[]> {
  const { rows } = await query<WardRow>(
    `SELECT sd.user_id, u.name, sd.roll
       FROM public.student_details sd
       JOIN public.users u ON u.id = sd.user_id
      WHERE sd.guardian_id = $1::uuid`,
    [parentId],
  );
  return rows;
}

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const wards = await wardsFor(ctx.auth.userId);
    if (wards.length === 0) return ok([]);

    const wardIds = wards.map((w) => w.user_id);
    const wardMap = new Map(wards.map((w) => [w.user_id, w]));

    const { rows } = await query<PassRow>(
      `SELECT id::text AS id, user_id::text AS user_id, requester_name, reason,
              guardian_status,
              from_datetime::text AS from_datetime,
              to_datetime::text AS to_datetime,
              requested_at::text AS requested_at
         FROM public.location_passes
        WHERE user_id = ANY($1::uuid[])
        ORDER BY requested_at DESC
        LIMIT 100`,
      [wardIds],
    );

    const items = rows.map((p) => {
      const ward = wardMap.get(p.user_id);
      return {
        id: p.id,
        wardName: ward?.name ?? p.requester_name ?? "Ward",
        code: REASON_TO_CODE[p.reason] ?? p.reason.toLowerCase().replace(/\s+/g, "_"),
        status: mapStatus(p.guardian_status),
        expiresAt: p.to_datetime,
        from: p.from_datetime,
        to: p.to_datetime,
      };
    });

    return ok(items);
  } catch (err) {
    console.error("parent/consent GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load consents.", 500);
  }
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const body = (await req.json().catch(() => null)) as {
      id?: string;
      passId?: string;
      action?: string;
    } | null;
    const passId = body?.passId ?? body?.id;
    const action = (body?.action ?? "").toLowerCase();
    if (!passId) return fail("VALIDATION_ERROR", "id or passId is required", 400);
    if (!["approve", "approved", "decline", "declined"].includes(action)) {
      return fail("VALIDATION_ERROR", "action must be approve or decline", 400);
    }
    const decision = action.startsWith("approve") ? "APPROVE" : "DECLINE";

    const wards = await wardsFor(ctx.auth.userId);
    const wardIds = wards.map((w) => w.user_id);
    if (wardIds.length === 0) return fail("NOT_FOUND", "No wards linked to this parent", 404);

    const target = await query<{ guardian_status: string }>(
      `SELECT guardian_status
         FROM public.location_passes
        WHERE id = $1::uuid AND user_id = ANY($2::uuid[])`,
      [passId, wardIds],
    );
    if (target.rows.length === 0) return fail("NOT_FOUND", "Pass not found for your ward", 404);

    const nextStatus = decision === "APPROVE" ? "APPROVED_PARENT" : "REJECTED";
    await query(
      `UPDATE public.location_passes
          SET guardian_status = $2,
              guardian_approver_id = $3::uuid
        WHERE id = $1::uuid`,
      [passId, nextStatus, ctx.auth.userId],
    );

    return ok({
      id: passId,
      status: nextStatus === "REJECTED" ? "declined" : "approved",
      guardianStatus: nextStatus,
    });
  } catch (err) {
    console.error("parent/consent POST:", err);
    return fail("INTERNAL_ERROR", "Failed to update consent.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["parent", "guardian"],
});

export const POST = withMutationGuard(handlePost, {
  requiredRole: ["parent", "guardian"],
  rateLimit: { keyPrefix: "parent-consent", maxRequests: 30, windowMs: 60_000 },
});
