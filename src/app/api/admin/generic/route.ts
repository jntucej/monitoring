// src/app/api/admin/generic/route.ts
//
// Generic admin scaffolding endpoint (no DB writes). Context-aware: the guard
// chain resolves the caller's identity and the handler echoes that resolved
// auth context so the UI can attribute the request to a real admin session.
import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { TIER } from "@/server/policy/roles";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };

async function implGet(req: NextRequest, ctx: Ctx) {
  return NextResponse.json({
    success: true,
    data: {
      endpoint: req.nextUrl.pathname,
      items: [],
      count: 0,
      summary: { status: "nominal", timestamp: new Date().toISOString() },
      actor: { userId: ctx.auth.userId, role: ctx.auth.role },
    },
  });
}

async function implPost(req: NextRequest, ctx: Ctx) {
  const body = await req.json().catch(() => ({}));
  return NextResponse.json({
    success: true,
    data: {
      received: body,
      status: "saved",
      actor: { userId: ctx.auth.userId, role: ctx.auth.role },
    },
  });
}

// Reads require an admin/sysadmin session; writes go through the admin
// mutation guard (authN + role + rate limit + trusted headers + CSRF).
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
