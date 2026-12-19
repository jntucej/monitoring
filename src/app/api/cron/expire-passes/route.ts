// src/app/api/cron/expire-passes/route.ts
// POST /api/cron/expire-passes — cron: cancel stale PENDING/ESCALATED tickets
// and expire APPROVED-but-unused tickets past their grace window.

import { NextRequest, NextResponse } from "next/server";
import { requireCronAuth } from "@/server/http/cron-auth";
import { query, addAudit } from "@/lib/db";

export async function POST(req: NextRequest) {
  const unauthorized = requireCronAuth(req);
  if (unauthorized) return unauthorized;

  try {
    // 1. Cancel PENDING/ESCALATED tickets whose from_date passed 24h+ ago.
    const cancelled = await query<{ id: string; ticket_number: string }>(
      `UPDATE public.permissions
          SET status = 'CANCELLED',
              stage_history = stage_history || jsonb_build_array(
                jsonb_build_object('action','AUTO_CANCELLED','timestamp',NOW())
              ),
              updated_at = NOW()
        WHERE status IN ('PENDING','ESCALATED')
          AND from_date IS NOT NULL
          AND from_date < NOW() - INTERVAL '24 hours'
        RETURNING id, ticket_number`,
    );

    // 2. Expire APPROVED-but-unused tickets past to_date + grace.
    const expired = await query<{ id: string; ticket_number: string }>(
      `UPDATE public.permissions p
          SET status = 'EXPIRED',
              stage_history = p.stage_history || jsonb_build_array(
                jsonb_build_object('action','AUTO_EXPIRED','timestamp',NOW())
              ),
              updated_at = NOW()
        FROM public.config_exit_reasons c
        WHERE p.workflow_type = 'hostel'
          AND p.reason = c.code
          AND p.status = 'APPROVED'
          AND p.used_at IS NULL
          AND p.to_date IS NOT NULL
          AND p.to_date < NOW() - COALESCE(c.grace_minutes, 60) * INTERVAL '1 minute'
        RETURNING p.id, p.ticket_number`,
    );

    // 3. Expire location_passes (legacy store) past to_datetime + grace and sync
    //    the mirror. Approved location_passes previously never expired anywhere.
    const expiredGatePasses = await query<{ id: string; roll: string | null }>(
      `UPDATE public.location_passes gp
          SET final_status = 'EXPIRED',
              payload = COALESCE(gp.payload, '{}'::jsonb) || jsonb_build_object(
                'expiredAt', NOW(), 'expiredBy', 'cron/expire-passes')
        WHERE gp.final_status IN ('APPROVED','APPROVED_PARENT','APPROVED_ADMIN')
          AND gp.used_at IS NULL
          AND gp.to_datetime IS NOT NULL
          AND gp.to_datetime < NOW() - INTERVAL '60 minutes'
        RETURNING gp.id, gp.roll`,
    ).catch((e) => { console.error('[cron/expire-passes] location_passes sweep failed:', e); return { rows: [] as Array<{id:string; roll:string|null}>, rowCount: 0 }; });

    // Keep mirrors in sync for consumed passes (scan stamps permissions;
    // location_passes.used_at is the passes-API view of the same fact).
    try {
      const { syncGatePassConsumption } = await import('@/lib/gate-pass-mirror');
      const { rows: approvedPasses } = await query<{ id: string }>(
        `SELECT id FROM public.location_passes WHERE final_status = 'APPROVED' AND used_at IS NULL LIMIT 200`,
      );
      for (const p of approvedPasses) await syncGatePassConsumption(p.id);
    } catch (e) {
      console.error('[cron/expire-passes] gate-pass consumption sync failed:', e);
    }

    const systemUser = "00000000-0000-0000-0000-000000000000";
    for (const r of [...cancelled.rows, ...expired.rows]) {
      await addAudit({
        action: "PASS_AUTO_EXPIRED",
        userId: systemUser,
        details: { ticketNumber: r.ticket_number },
      });
    }
    for (const r of expiredGatePasses.rows) {
      await addAudit({
        action: "PASS_AUTO_EXPIRED",
        userId: systemUser,
        details: { gatePassId: r.id, roll: r.roll },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        cancelled: cancelled.rowCount ?? 0,
        expired: expired.rowCount ?? 0,
        expiredGatePasses: expiredGatePasses.rowCount ?? 0,
        cancelledTickets: cancelled.rows.map((r) => r.ticket_number),
        expiredTickets: expired.rows.map((r) => r.ticket_number),
        expiredGatePassIds: expiredGatePasses.rows.map((r) => r.id),
      },
    });
  } catch (err) {
    console.error("[cron/expire-passes] failed:", err);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Internal error" } },
      { status: 500 },
    );
  }
}
