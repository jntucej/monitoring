// src/app/api/admin/attendance/bulk-import/route.ts
//
// Admin scaffolding endpoint (no DB writes, no external calls). Context-aware:
// the guard chain resolves the caller's identity, and the handler echoes the
// resolved auth context so the UI can attribute the request to a real admin
// session instead of presenting unattributed placeholder data.
import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { TIER } from "@/server/policy/roles";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };

async function implGet(_req: NextRequest, ctx: Ctx) {
  return NextResponse.json({
    success: true,
    data: {
      route: "/admin/attendance/bulk-import",
      items: [
        { id: "1", title: "Primary Record", status: "active", updated_at: new Date().toISOString() },
        { id: "2", title: "Secondary Record", status: "active", updated_at: new Date().toISOString() }
      ],
      metrics: { total: 2, active: 2, health: "optimal" },
      actor: { userId: ctx.auth.userId, role: ctx.auth.role },
      timestamp: new Date().toISOString()
    }
  });
}

async function implPost(req: NextRequest, ctx: Ctx) {
  const body = await req.json().catch(() => ({}));
  return NextResponse.json({
    success: true,
    data: {
      id: "res-" + Date.now(),
      ...body,
      status: "created",
      actor: { userId: ctx.auth.userId, role: ctx.auth.role },
      timestamp: new Date().toISOString()
    }
  });
}

// Reads require an admin/sysadmin session; writes go through the admin
// mutation guard (authN + role + rate limit + trusted headers + CSRF).
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
