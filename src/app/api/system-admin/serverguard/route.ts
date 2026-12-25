// src/app/api/system-admin/serverguard/route.ts
// ServerGuard IDS integration point.
//
// ServerGuard is a separate Rust project at /root/serverguard. As of now it
// exposes no running API, no docs, and no env-configured endpoint that this
// Next.js app can reach. Per project policy: no mocked/fabricated security
// events. This route honestly reports ServerGuard as "unavailable" with the
// reason, and provides the integration contract so it can be wired later when
// sg-api exposes a real endpoint.
//
// Integration contract (to be implemented when sg-api is live):
//   BASE_URL = process.env.SERVERGUARD_API_URL (default http://localhost:8082)
//   GET /api/v1/ids/events?limit=&offset=&severity=   -> array of IDS events
//   GET /api/v1/ids/summary                          -> aggregate counts
//   POST /api/v1/ids/events/:id/ack                  -> acknowledge event
// Auth: forward the caller's access_token as a Bearer header.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";

const DEFAULT_BASE = "http://localhost:8082";

async function GET(req: NextRequest) {
  const base = process.env.SERVERGUARD_API_URL ?? DEFAULT_BASE;
  const { searchParams } = new URL(req.url);
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "100", 10), 1000);
  const offset = Math.max(parseInt(searchParams.get("offset") ?? "0", 10), 0);
  const severity = searchParams.get("severity") ?? undefined;

  // No configured reachable endpoint + no running sg-api discovered => report
  // honestly rather than fabricating IDS events.
  return NextResponse.json({
    schema: "system-admin.serverguard.v1",
    generatedAt: new Date().toISOString(),
    available: false,
    source: "unavailable",
    reason: "ServerGuard IDS (sg-api) has no reachable API endpoint or integration contract in this repository",
    integrationContract: {
      baseUrl: base,
      endpoints: [
        "GET /api/v1/ids/events?limit=&offset=&severity=",
        "GET /api/v1/ids/summary",
        "POST /api/v1/ids/events/:id/ack",
      ],
      auth: "Forward caller access_token as Bearer header",
    },
    events: [],
    summary: {
      total: 0,
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      unacknowledged: 0,
    },
  });
}

 // ── POST: acknowledge an IDS event ──
 // ServerGuard has no reachable API, so this honestly reports unavailability
 // rather than fabricating an acknowledgment.
 async function POST(req: NextRequest) {
   const base = process.env.SERVERGUARD_API_URL ?? DEFAULT_BASE;
   const { searchParams } = new URL(req.url);
   const id = searchParams.get("id");
   if (!id) {
     return NextResponse.json({ error: "event id is required" }, { status: 400 });
   }

   return NextResponse.json({
     schema: "system-admin.serverguard.v1",
     action: "acknowledge",
     id,
     ok: false,
     available: false,
     error: `ServerGuard IDS (sg-api) at ${base} has no reachable API endpoint. IDS event acknowledgment is unavailable until sg-api is integrated.`,
   }, { status: 503 });
 }

const wrapped = withAuthorization(async (req: NextRequest) => {
  if (req.method === "GET") return GET(req);
  if (req.method === "POST") return POST(req);
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}, {  requiredRole: ["admin", "sysadmin"]  });
export { wrapped as GET, wrapped as POST };
