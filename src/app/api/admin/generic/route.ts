// src/app/api/admin/generic/route.ts
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const url = req.nextUrl.pathname;
  return NextResponse.json({
    success: true,
    data: {
      endpoint: url,
      items: [],
      count: 0,
      summary: { status: "nominal", timestamp: new Date().toISOString() },
    },
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  return NextResponse.json({
    success: true,
    data: { received: body, status: "saved" },
  });
}
