// src/app/api/system-admin/serverguard/route.ts
// ServerGuard IDS integration point.
//
// Proxies to the real ServerGuard sg-api HTTP backend (Rust, Axum) running at
// SERVERGUARD_API_URL (default http://localhost:8082). All data is real;
// nothing is fabricated.
//
// Integration contract (implemented by sg-api):
//   GET  /api/v1/ids/events?limit=&offset=&severity=   -> array of IDS events
//   GET  /api/v1/ids/summary                          -> aggregate counts
//   POST /api/v1/ids/events/:id/ack                  -> acknowledge event
// Auth: forward the caller's access_token as a Bearer header to sg-api.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";

const DEFAULT_BASE = "http://localhost:8082";

function baseUrl(req: NextRequest) {
  return process.env.SERVERGUARD_API_URL ?? DEFAULT_BASE;
}

function forwardToken(req: NextRequest): string | undefined {
  const raw = req.headers.get("authorization") ?? "";
  const m = raw.match(/^Bearer\s+(.+)$/i);
  if (m) return m[1].trim();
  const cookie = req.cookies.get("access_token")?.value;
  return cookie || undefined;
}

async function fetchSgApi(
  req: NextRequest,
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const token = forwardToken(req);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return fetch(`${baseUrl(req)}${path}`, { ...init, headers });
}

async function GET(req: NextRequest) {
  const base = baseUrl(req);
  const { searchParams } = new URL(req.url);
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "100", 10), 1000);
  const offset = Math.max(parseInt(searchParams.get("offset") ?? "0", 10), 0);
  const severity = searchParams.get("severity") ?? undefined;

  const eventsUrl = new URL(`/api/v1/ids/events`, base);
  eventsUrl.searchParams.set("limit", String(limit));
  eventsUrl.searchParams.set("offset", String(offset));
  if (severity) eventsUrl.searchParams.set("severity", severity);

  let eventsResp: Response;
  let summaryResp: Response;
  try {
    [eventsResp, summaryResp] = await Promise.all([
      fetchSgApi(req, eventsUrl.toString()),
      fetchSgApi(req, "/api/v1/ids/summary"),
    ]);
  } catch {
    // sg-api unreachable: report honestly rather than fabricating IDS events.
    return NextResponse.json(
      {
        schema: "system-admin.serverguard.v1",
        generatedAt: new Date().toISOString(),
        available: false,
        source: "unavailable",
        reason: `ServerGuard IDS (sg-api) at ${base} is not reachable.`,
        events: [],
        summary: {
          total: 0,
          critical: 0,
          high: 0,
          medium: 0,
          low: 0,
          unacknowledged: 0,
        },
      },
      { status: 503 },
    );
  }

  if (!eventsResp.ok || !summaryResp.ok) {
    return NextResponse.json(
      {
        schema: "system-admin.serverguard.v1",
        generatedAt: new Date().toISOString(),
        available: false,
        source: "unavailable",
        reason: `ServerGuard IDS (sg-api) at ${base} returned an error (events ${eventsResp.status}, summary ${summaryResp.status}).`,
        events: [],
        summary: {
          total: 0,
          critical: 0,
          high: 0,
          medium: 0,
          low: 0,
          unacknowledged: 0,
        },
      },
      { status: 502 },
    );
  }

  const eventsJson = await eventsResp.json();
  const summaryJson = await summaryResp.json();

  const rawEvents: Array<{
    id: string;
    severity: string;
    source: string;
    message: string;
    timestamp: string | null;
    acknowledged: boolean;
  }> = Array.isArray(eventsJson.events) ? eventsJson.events : [];

  const summary = summaryJson.summary ?? {
    total: 0,
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    unacknowledged: 0,
  };

  return NextResponse.json({
    schema: "system-admin.serverguard.v1",
    generatedAt: new Date().toISOString(),
    available: true,
    source: "serverguard",
    reason: "",
    events: rawEvents,
    summary: {
      total: Number(summary.total ?? 0),
      critical: Number(summary.critical ?? 0),
      high: Number(summary.high ?? 0),
      medium: Number(summary.medium ?? 0),
      low: Number(summary.low ?? 0),
      unacknowledged: Number(summary.unacknowledged ?? 0),
    },
  });
}

async function POST(req: NextRequest) {
  const base = baseUrl(req);
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "event id is required" }, { status: 400 });
  }

  let ackResp: Response;
  try {
    ackResp = await fetchSgApi(
      req,
      `/api/v1/ids/events/${encodeURIComponent(id)}/ack`,
      {
        method: "POST",
        body: JSON.stringify({ action: "acknowledge" }),
      },
    );
  } catch {
    return NextResponse.json(
      {
        schema: "system-admin.serverguard.v1",
        action: "acknowledge",
        id,
        ok: false,
        available: false,
        error: `ServerGuard IDS (sg-api) at ${base} is not reachable.`,
      },
      { status: 503 },
    );
  }

  if (!ackResp.ok) {
    const body = (await ackResp.json().catch(() => ({}))) as Record<string, unknown>;
    return NextResponse.json(
      {
        schema: "system-admin.serverguard.v1",
        action: "acknowledge",
        id,
        ok: false,
        available: true,
        error: body.message ?? `ack failed (HTTP ${ackResp.status})`,
      },
      { status: ackResp.status >= 500 ? 502 : ackResp.status },
    );
  }

  return NextResponse.json({
    schema: "system-admin.serverguard.v1",
    action: "acknowledge",
    id,
    ok: true,
    available: true,
  });
}

const wrapped = withAuthorization(async (req: NextRequest) => {
  if (req.method === "GET") return GET(req);
  if (req.method === "POST") return POST(req);
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}, { requiredRole: ["admin", "sysadmin"] });
export { wrapped as GET, wrapped as POST };
