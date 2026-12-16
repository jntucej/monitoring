import { errMsg } from "@/lib/err-msg";
import { NextRequest, NextResponse } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";

/**
 * Real connectivity probe for a stored integration.
 * Previously this fabricated connected:true with a random 20-100ms latency.
 * Now it loads integration_configs[id].config, extracts a base URL
 * (config.baseUrl | config.url | config.endpoint), and performs a real
 * timed HTTP HEAD/GET. No URL configured => connected:false with reason.
 * Body-supplied URLs are never fetched (SSRF guard): only stored config.
 */
async function handlePost(req: NextRequest) {
  try {
    const { id } = await req.json().catch(() => ({} as { id?: string }));
    if (!id || typeof id !== "string") {
      return NextResponse.json({ success: false, error: { code: "BAD_REQUEST", message: "id is required" } }, { status: 400 });
    }
    let cfg: Record<string, unknown> = {};
    try {
      const { rows } = await query<{ config: Record<string, unknown> }>(
        `SELECT config FROM public.integration_configs WHERE id = $1`, [id]);
      cfg = rows[0]?.config ?? {};
    } catch { cfg = {}; }

    const rawUrl = cfg.baseUrl ?? cfg.url ?? cfg.endpoint;
    const testedAt = new Date().toISOString();
    if (typeof rawUrl !== "string" || !rawUrl) {
      return NextResponse.json({
        success: true,
        data: { id, connected: false, reason: "no endpoint url in integration config (config.baseUrl/url/endpoint)", testedAt },
      });
    }
    let url: URL;
    try { url = new URL(rawUrl); } catch {
      return NextResponse.json({ success: true, data: { id, connected: false, reason: "invalid endpoint url in config", testedAt } });
    }
    if (!/^https?:$/.test(url.protocol)) {
      return NextResponse.json({ success: true, data: { id, connected: false, reason: `unsupported scheme ${url.protocol}`, testedAt } });
    }
    const started = Date.now();
    try {
      const res = await fetch(url.toString(), { method: "GET", signal: AbortSignal.timeout(8000), redirect: "error" });
      return NextResponse.json({
        success: true,
        data: { id, connected: res.ok, status: res.status, responseTimeMs: Date.now() - started, testedAt },
      });
    } catch (e) {
      return NextResponse.json({
        success: true,
        data: { id, connected: false, reason: errMsg(e), responseTimeMs: Date.now() - started, testedAt },
      });
    }
  } catch (error) {
    return NextResponse.json({ success: false, error: { code: "SERVER_ERROR", message: errMsg(error) } }, { status: 500 });
  }
}

export const POST = withMutationGuard(handlePost, { requiredRole: ["sysadmin", "admin"] });
