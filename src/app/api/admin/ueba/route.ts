import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/postgres";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withAuthorization } from "@/middleware/authorization";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(_req: NextRequest, { auth: _auth }: { auth: AuthContext }) {
  try {
    const [spikes, offHours, impossibleTravel] = await Promise.all([
      query("SELECT * FROM public.v_ueba_volume_spikes LIMIT 50"),
      query("SELECT * FROM public.v_ueba_off_hours_privileged LIMIT 50"),
      query("SELECT * FROM public.v_ueba_impossible_travel LIMIT 50"),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        volumeSpikes: spikes.rows,
        offHoursPrivileged: offHours.rows,
        impossibleTravel: impossibleTravel.rows,
      },
    });
  } catch (err: unknown) {
    log.error({ msg: "admin.ueba.get.failed", err: String(err) });
    return NextResponse.json({ success: false, error: { message: "Failed to load UEBA data." } }, { status: 500 });
  }
}

async function handlePost(_req: NextRequest, { auth: _auth }: { auth: AuthContext }) {
  try {
    await query("REFRESH MATERIALIZED VIEW CONCURRENTLY public.v_user_baseline");
    return NextResponse.json({ success: true, message: "Baseline refreshed successfully" });
  } catch {
    // If concurrent refresh fails (e.g. first run), try standard refresh
    try {
      await query("REFRESH MATERIALIZED VIEW public.v_user_baseline");
      return NextResponse.json({ success: true, message: "Baseline refreshed successfully" });
    } catch (err: unknown) {
      log.error({ msg: "admin.ueba.refresh.failed", err: String(err) });
      return NextResponse.json({ success: false, error: { message: "Failed to refresh UEBA baseline." } }, { status: 500 });
    }
  }
}

export const GET = withAuthorization(handleGet, { requiredRole: ["sysadmin", "admin"] });
export const POST = withMutationGuard(handlePost, {requiredRole: ["sysadmin"]});
