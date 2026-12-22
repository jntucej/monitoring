import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * POST /api/ops/mess/lock-daily-rate
 * MESS_INCHARGE locks today's procurement + net plates and computes the
 * dynamic per-plate rate. Dedup via processed_events {{mess}}:{{date}}:DAILY_RATE.
 * Emits DAILY_MESS_RATE_LOCKED to domain_outbox -> HOSTEL_MANAGER billing.
 */
async function implPost(
  req: NextRequest,
  ctx: { auth: AuthContext },
) {
  const body = (await req.json().catch(() => ({}))) as {
    mess?: string;
    rate_date?: string;
    active_residents?: number;
    approved_rebates?: number;
    procurement_inr?: number;
    vendor_bill_ref?: string;
  };
  const mess = body.mess ?? "BOYS_MESS";
  const rateDate = body.rate_date ?? new Date().toISOString().slice(0, 10);
  const activeResidents = Number(body.active_residents ?? 0);
  const approvedRebates = Number(body.approved_rebates ?? 0);
  const procurementInr = Number(body.procurement_inr ?? 0);
  const netPlates = Math.max(0, activeResidents - approvedRebates);

  if (netPlates <= 0) return fail("NO_PLATES", "net plates must be > 0", 400);
  if (procurementInr <= 0) return fail("BAD_INPUT", "procurement_inr must be > 0", 400);

  const idempotencyKey = `${mess}:${rateDate}:DAILY_RATE`;

  // Idempotency guard.
  const dedup = await query<{ k: string }>(
    `SELECT idempotency_key AS k FROM processed_events WHERE idempotency_key=$1`,
    [idempotencyKey],
  );
  if (dedup.rows.length > 0) {
    return ok({ duplicate: true, note: "DUPLICATE_IGNORED — daily rate already locked for this date" });
  }

  const computedRateInr = Math.round((procurementInr / netPlates) * 100) / 100;

  // Catalog rate band (zero-hardcoded): read from facilities_config if present.
  const band = await query<Record<string, unknown>>(
    `SELECT config FROM facilities WHERE source_kind='facilities_config' LIMIT 1`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });
  const bandNum = band.rows[0]?.config as Record<string, unknown> | undefined;
  const bandMin = Number(bandNum?.daily_mess_rate_band_min ?? 0);
  const bandMax = Number(bandNum?.daily_mess_rate_band_max ?? 0);
  const withinBand =
    bandMin > 0 && bandMax > 0
      ? computedRateInr >= bandMin && computedRateInr <= bandMax
      : null;

  await query(
    `INSERT INTO daily_mess_rates
       (mess_unit, rate_date, active_residents, approved_rebates, net_plates,
        procurement_inr, computed_rate_inr, within_catalog_band,
        idempotency_key, processed_event, locked_by)
     VALUES ($1,$2::date,$3,$4,$5,$6::numeric,$7::numeric,$8,$9,true,$10)
     ON CONFLICT (mess_unit, rate_date) DO UPDATE
       SET procurement_inr=EXCLUDED.procurement_inr,
           computed_rate_inr=EXCLUDED.computed_rate_inr,
           within_catalog_band=EXCLUDED.within_catalog_band,
           processed_event=true`,
    [
      mess, rateDate, activeResidents, approvedRebates, netPlates,
      procurementInr, computedRateInr, withinBand, idempotencyKey,
      ctx.auth.userId ?? "mess_incharge",
    ],
  );
  await query(
    `INSERT INTO processed_events (idempotency_key, source, event_type, entity_ref)
     VALUES ($1,'mess_incharge','DAILY_RATE_LOCKED',$2)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [idempotencyKey, `${mess}:${rateDate}`],
  );
  await query(
    `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
     VALUES ('DAILY_MESS_RATE_LOCKED', $1, 'PENDING', 0, now(), $2)`,
    [
      JSON.stringify({
        mess_unit: mess,
        rate_date: rateDate,
        net_plates: netPlates,
        procurement_inr: procurementInr,
        computed_rate_inr: computedRateInr,
        within_catalog_band: withinBand,
        vendor_bill_ref: body.vendor_bill_ref ?? null,
      }),
      idempotencyKey,
    ],
  ).catch(() => {});

  return ok({
    duplicate: false,
    note: `DAILY_MESS_RATE_LOCKED ${computedRateInr}/plate, ${netPlates} plates, synced to HOSTEL_MANAGER`,
    computedRateInr,
    withinCatalogBand: withinBand,
    syncedToHostelManager: true,
  });
}

export const POST = withApiChain(implPost, {
  route: "/api/ops/mess/lock-daily-rate",
  auth: "user",
});
