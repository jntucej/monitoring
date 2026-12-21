// src/app/api/sysadmin/s5-power-schedule/route.ts
// GET  /api/sysadmin/s5-power-schedule
// POST /api/sysadmin/s5-power-schedule
//
// Sysadmin settings page for the S5 auto power-off / wake chain.
//
// The host powers off at a configured time each night (default 23:00 IST)
// only when the preflight marker is present and all live re-validations
// pass. It wakes via the CMOS RTC alarm (default 04:00 IST).
//
// GET returns:
//   config — persisted intent from system_settings ('s5_power_schedule')
//   live   — DB-observable state (worker heartbeat age, open SOS count).
//            Host-observable state (RTC alarm, marker, timer units) is not
//            accessible from inside the web container; the page notes that
//            a host deploy is required for timer changes to take effect.
//
// POST body: { enabled: boolean, poweroff_time: "HH:MM", rtc_wake_time: "HH:MM" }
// Persists to system_settings.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

export interface S5Config {
  enabled: boolean;
  poweroff_time: string; // "HH:MM" IST
  rtc_wake_time: string;  // "HH:MM" IST
  preflight_time?: string;
  updated_at: string | null;
}

export interface S5Live {
  worker_heartbeat_age_s: number | null;
  open_sos_count: number;
}

const DEFAULTS: Omit<S5Config, "updated_at"> = {
  enabled: true,
  poweroff_time: "23:00",
  rtc_wake_time: "04:00",
  preflight_time: "22:45",
};

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function timeMinus(hhmm: string, deltaMin: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const total = (h * 60 + m - deltaMin + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

async function getStoredConfig(): Promise<S5Config> {
  try {
    const { rows } = await query<{ value: string; updated_at: string }>(
      `SELECT value, updated_at FROM public.system_settings WHERE id = 's5_power_schedule' LIMIT 1`,
    );
    if (rows[0]) {
      const raw = JSON.parse(rows[0].value) as Partial<S5Config>;
      return { ...DEFAULTS, ...raw, updated_at: rows[0].updated_at };
    }
    return { ...DEFAULTS, updated_at: null };
  } catch (err) {
    log.error({ msg: "s5.getStoredConfig.failed", err: String(err) });
    return { ...DEFAULTS, updated_at: null };
  }
}

async function getLive(): Promise<S5Live> {
  const [hbRes, sosRes] = await Promise.allSettled([
    query(
      `SELECT GREATEST(EXTRACT(EPOCH FROM (NOW() - MAX(last_run_at)))::bigint, 0)::bigint AS age_s
         FROM public.worker_job_heartbeats
        WHERE job_name IN ('outbox-relay','notification-dispatch','sos-escalate','infra-snapshot')`,
    ),
    query(
      `SELECT COUNT(*)::int AS n FROM public.sos_requests
        WHERE status NOT IN ('resolved','RESOLVED','CLOSED','cancelled')`,
    ),
  ]);
  const hbAge =
    hbRes.status === "fulfilled" && hbRes.value.rows[0]
      ? Number(hbRes.value.rows[0].age_s)
      : null;
  const sosCount =
    sosRes.status === "fulfilled" ? Number(sosRes.value.rows[0]?.n ?? 0) : 0;
  return { worker_heartbeat_age_s: hbAge, open_sos_count: sosCount };
}

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const [config, live] = await Promise.all([getStoredConfig(), getLive()]);
  return ok({ config, live });
}

async function handlePost(req: NextRequest, _ctx: { auth: AuthContext }) {
  const body = (await req.json().catch(() => ({}))) as Partial<S5Config>;

  const enabled = typeof body.enabled === "boolean" ? body.enabled : DEFAULTS.enabled;
  const poweroffTime =
    typeof body.poweroff_time === "string" && TIME_RE.test(body.poweroff_time)
      ? body.poweroff_time
      : DEFAULTS.poweroff_time;
  const rtcWakeTime =
    typeof body.rtc_wake_time === "string" && TIME_RE.test(body.rtc_wake_time)
      ? body.rtc_wake_time
      : DEFAULTS.rtc_wake_time;
  const preflightTime = timeMinus(poweroffTime, 15);

  try {
    await query(
      `INSERT INTO public.system_settings (id, value)
       VALUES ('s5_power_schedule', $1::text)
       ON CONFLICT (id) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [
        JSON.stringify({
          enabled,
          poweroff_time: poweroffTime,
          rtc_wake_time: rtcWakeTime,
          preflight_time: preflightTime,
        }),
      ],
    );
    return ok({
      saved: true,
      enabled,
      poweroff_time: poweroffTime,
      rtc_wake_time: rtcWakeTime,
      preflight_time: preflightTime,
    });
  } catch (err) {
    log.error({ msg: "s5.saveConfig.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to save S5 power schedule.", 500);
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/sysadmin/s5-power-schedule",
  auth: "user",
  requiredRole: ["sysadmin"],
  rateLimit: { keyPrefix: "s5_get", maxRequests: 60 },
});

export const POST = withApiChain(handlePost, {
  route: "/api/sysadmin/s5-power-schedule",
  auth: "user",
  requiredRole: ["sysadmin"],
  rateLimit: { keyPrefix: "s5_post", maxRequests: 10 },
});
