// Admin generic endpoint. Previously echoed any POST body back as "saved"
// with no persistence. No UI consumer calls this route (verified by grep).
// It now answers honestly: an empty, attributed read; writes are refused
// instead of pretending to persist.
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
      actor: { userId: ctx.auth.userId, role: ctx.auth.role },
    },
  });
}

async function implPost(_req: NextRequest, _ctx: Ctx) {
  return NextResponse.json(
    { success: false, error: { code: "NOT_IMPLEMENTED", message: "Generic admin writes are not implemented; use the resource-specific /api/admin/* endpoints." } },
    { status: 501 },
  );
}

export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
