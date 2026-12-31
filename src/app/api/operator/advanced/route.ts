// src/app/api/operator/advanced/route.ts
// Operator "advanced console" surface. Every field is backed by live tables:
//   • operator profile  → public.users + active shift_duty_sessions/security_shifts
//   • metrics           → public.movement_logs + public.location_exceptions (today)
//   • recentScans       → open location_exceptions + recent movement_logs
//   • quickTools        → public.location_devices
// POST:
//   resolve_exception   → resolves a location_exceptions row
//   toggle_mode         → flips this operator's gate device active/retired state
import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { TIER } from "@/server/policy/roles";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

type Ctx = { auth: AuthContext };

interface OperatorProfile {
  name: string | null;
  location_name: string | null;
  shift_start: string | null;
  shift_end: string | null;
}

async function loadOperator(userId: string): Promise<OperatorProfile> {
  const [userRes, dutyRes] = await Promise.all([
    query<{ name: string | null; location_name: string | null }>(
      `SELECT u.name, l.name AS location_name
         FROM public.users u
         LEFT JOIN public.locations l ON l.id = u.location_id
        WHERE u.id = $1::uuid
        LIMIT 1`,
      [userId],
    ),
    query<{ starts_at: string; ends_at: string }>(
      `SELECT sds.started_at::text AS starts_at, ss.ends_at::text AS ends_at
         FROM public.shift_duty_sessions sds
         JOIN public.shift_post_assignments spa ON spa.id = sds.shift_post_assignment_id
         JOIN public.security_shifts ss ON ss.id = spa.shift_id
        WHERE sds.operator_id = $1::uuid
          AND sds.ended_at IS NULL
        ORDER BY sds.started_at DESC
        LIMIT 1`,
      [userId],
    ),
  ]);
  const duty = dutyRes.rows[0];
  return {
    name: userRes.rows[0]?.name ?? null,
    location_name: userRes.rows[0]?.location_name ?? null,
    shift_start: duty?.starts_at ?? null,
    shift_end: duty?.ends_at ?? null,
  };
}

async function implGet(_req: NextRequest, ctx: Ctx) {
  try {
    const userId = ctx.auth.userId;
    const [profile, countsRes, exceptionsOpenRes, movementsRes, exceptionRowsRes, devicesRes] =
      await Promise.all([
        loadOperator(userId),
        query<{ total: string; in_today: string; out_today: string }>(
          `SELECT COUNT(*)::text AS total,
                  COUNT(*) FILTER (WHERE direction = 'IN')::text AS in_today,
                  COUNT(*) FILTER (WHERE direction = 'OUT')::text AS out_today
             FROM public.movement_logs
            WHERE operator_id = $1::uuid
              AND timestamp::date = CURRENT_DATE`,
          [userId],
        ),
        query<{ count: string }>(
          `SELECT COUNT(*)::text AS count
             FROM public.location_exceptions
            WHERE status IN ('open','reviewed','assigned','investigating')
              AND (operator_id = $1::uuid OR assigned_to = $1::uuid OR operator_id IS NULL)`,
          [userId],
        ),
        query<{
          id: string;
          student_name: string | null;
          roll_number: string | null;
          direction: string;
          timestamp: string;
          is_correction: boolean;
          correction_reason: string | null;
        }>(
          `SELECT ml.id::text AS id, u.name AS student_name, u.unique_id AS roll_number,
                  ml.direction, ml.timestamp::text AS timestamp,
                  ml.is_correction, ml.correction_reason
             FROM public.movement_logs ml
             LEFT JOIN public.users u ON u.id = ml.user_id
            WHERE ml.operator_id = $1::uuid
            ORDER BY ml.timestamp DESC
            LIMIT 15`,
          [userId],
        ),
        query<{
          id: string;
          sub_ref: string | null;
          sub_type: string | null;
          category: string | null;
          created_at: string;
        }>(
          `SELECT id::text AS id, subject_ref AS sub_ref, subject_type AS sub_type,
                  exception_category AS category, created_at::text AS created_at
             FROM public.location_exceptions
            WHERE status IN ('open','reviewed','assigned','investigating')
              AND (operator_id = $1::uuid OR assigned_to = $1::uuid OR operator_id IS NULL)
            ORDER BY created_at DESC
            LIMIT 10`,
          [userId],
        ),
        query<{ id: string; kind: string; serial: string; status: string }>(
          `SELECT d.id::text AS id, d.kind, d.serial, d.status
             FROM public.location_devices d
            WHERE d.location_id = (
                    SELECT location_id FROM public.users WHERE id = $1::uuid
                  )
              AND d.status <> 'retired'
            ORDER BY d.created_at DESC
            LIMIT 8`,
          [userId],
        ),
      ]);

    const counts = countsRes.rows[0] ?? { total: "0", in_today: "0", out_today: "0" };

    const recentScans = [
      ...exceptionRowsRes.rows.map((e) => ({
        id: e.id,
        studentName: e.sub_ref ?? "Unidentified subject",
        rollNumber: e.sub_type ?? undefined,
        direction: "—",
        time: e.created_at,
        status: `Flagged (${e.category ?? "exception"})`,
      })),
      ...movementsRes.rows.map((m) => ({
        id: m.id,
        studentName: m.student_name ?? "Unknown person",
        rollNumber: m.roll_number ?? undefined,
        direction: m.direction,
        time: m.timestamp,
        status: m.is_correction
          ? `Flagged (Corrected${m.correction_reason ? `: ${m.correction_reason}` : ""})`
          : "Verified",
      })),
    ].slice(0, 20);

    const quickTools = devicesRes.rows.map((d) => ({
      id: d.id,
      label: d.serial ? `${d.kind} · ${d.serial}` : d.kind,
      active: ["active", "online", "ok"].includes(String(d.status).toLowerCase()),
    }));

    const shiftTime =
      profile.shift_start && profile.shift_end
        ? `${new Date(profile.shift_start).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          })} – ${new Date(profile.shift_end).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          })}`
        : undefined;

    return ok({
      operator: {
        id: userId,
        name: profile.name ?? undefined,
        locationName: profile.location_name ?? undefined,
        shiftTime,
        status: profile.shift_start && !profile.shift_end ? "On duty" : profile.shift_start ? "On duty" : "Off duty",
      },
      metrics: {
        scansToday: Number(counts.total),
        successfulIn: Number(counts.in_today),
        successfulOut: Number(counts.out_today),
        flaggedExceptions: Number(exceptionsOpenRes.rows[0]?.count ?? 0),
      },
      recentScans,
      quickTools,
      actor: { userId, role: ctx.auth.role },
    });
  } catch (err) {
    log.error({ msg: "operator.advanced.get.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to fetch operator state.", 500);
  }
}

async function implPost(req: NextRequest, ctx: Ctx) {
  try {
    const body = (await req.json().catch(() => null)) as {
      action?: unknown;
      scanId?: unknown;
      reason?: unknown;
      deviceId?: unknown;
    } | null;
    const action = typeof body?.action === "string" ? body.action : "";

    if (action === "resolve_exception") {
      const scanId = typeof body?.scanId === "string" ? body.scanId.trim() : "";
      const reason =
        typeof body?.reason === "string" && body.reason.trim()
          ? body.reason.trim().slice(0, 500)
          : "Cleared by operator";
      if (!scanId) return fail("VALIDATION", "scanId is required", 400);

      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(scanId);
      if (!isUuid) return fail("VALIDATION", "scanId must be a UUID", 400);

      const res = await query<{ id: string }>(
        `UPDATE public.location_exceptions
            SET status = 'resolved',
                resolved_by = $2::uuid,
                resolved_at = now(),
                resolution_action = 'CLEARED_BY_OPERATOR',
                notes = COALESCE(notes || E'\n', '') || $3
          WHERE id = $1::uuid
            AND status <> 'resolved'
          RETURNING id::text AS id`,
        [scanId, ctx.auth.userId, reason],
      );
      if (res.rows.length === 0) {
        return fail("NOT_FOUND", "Open exception not found for this scan.", 404);
      }

      await query(
        `INSERT INTO public.audit_logs
           (action, user_id, user_name, user_role, details, timestamp)
         SELECT 'EXCEPTION_RESOLVED', u.id, u.name, $2,
                $3::jsonb, now()
           FROM public.users u WHERE u.id = $1::uuid`,
        [
          ctx.auth.userId,
          ctx.auth.role,
          JSON.stringify({ scanId, reason, source: "operator/advanced" }),
        ],
      ).catch((e) => log.error({ msg: "operator.advanced.audit.failed", err: String(e) }));

      return ok({
        success: true,
        scanId,
        message: `Exception ${scanId} resolved.`,
        actor: { userId: ctx.auth.userId, role: ctx.auth.role },
      });
    }

    if (action === "toggle_mode") {
      const deviceId = typeof body?.deviceId === "string" ? body.deviceId.trim() : "";
      if (!deviceId) return fail("VALIDATION", "deviceId is required", 400);
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(deviceId);
      if (!isUuid) return fail("VALIDATION", "deviceId must be a UUID", 400);

      const res = await query<{ id: string; status: string }>(
        `UPDATE public.location_devices
            SET status = CASE WHEN status = 'active' THEN 'maintenance' ELSE 'active' END,
                updated_at = now()
          WHERE id = $1::uuid
          RETURNING id::text AS id, status`,
        [deviceId],
      );
      if (res.rows.length === 0) return fail("NOT_FOUND", "Device not found.", 404);

      return ok({
        success: true,
        deviceId: res.rows[0].id,
        status: res.rows[0].status,
        message: "Operator mode updated successfully.",
        actor: { userId: ctx.auth.userId, role: ctx.auth.role },
      });
    }

    return fail("BAD_REQUEST", "Unknown operator action", 400);
  } catch (err) {
    log.error({ msg: "operator.advanced.post.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Operator action failed.", 500);
  }
}

export const GET = withAuthorization(implGet, { requiredRole: TIER.OPERATOR });
export const POST = withMutationGuard(implPost, { requiredRole: TIER.OPERATOR });
