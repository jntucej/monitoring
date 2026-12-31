// /api/cron/[jobId]/trigger/route.ts
// Sysadmin "Run Now" trigger for any cron job. Forwards to /api/cron/:jobId
// with the same cron secret. Documented in docs/flow/sysadmin.mermaid (J6).

import { NextRequest, NextResponse } from "next/server";
import { requireCronAuth } from "@/server/http/cron-auth";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  const authErr = requireCronAuth(req);
  if (authErr) return authErr;

  const { jobId } = await params;
  if (!jobId || jobId.includes("..") || jobId.includes("/")) {
    return NextResponse.json({ success: false, error: "Invalid job id" }, { status: 400 });
  }

  const secret = req.headers.get("x-cron-secret") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const base = req.nextUrl.origin;
  const target = `${base}/api/cron/${jobId}`;

  try {
    const res = await fetch(target, {
      method: "POST",
      headers: {
        "x-cron-secret": secret,
        "content-type": "application/json",
      },
    });
    const body = await res.text();
    return new NextResponse(body, {
      status: res.status,
      headers: { "content-type": res.headers.get("content-type") ?? "application/json" },
    });
  } catch (e) {
    return NextResponse.json(
      { success: false, error: e instanceof Error ? e.message : "Trigger failed" },
      { status: 502 }
    );
  }
}
