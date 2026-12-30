// src/app/api/version/route.ts
// GET /api/version — app version info.
// Public endpoint.

import { NextRequest } from "next/server";
import { ok } from "@/server/http/response";

export async function GET(_req: NextRequest) {
  return ok({
    version: "1.0.0",
    name: "monitoring",
    env: process.env.NODE_ENV ?? "development",
    buildTime: new Date().toISOString(),
  });
}
