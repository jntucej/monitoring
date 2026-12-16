// Scaffold residue from scripts/scaffold-fix.mjs ("TODO: replace with your
// real repository/service call"). The POST previously returned 201 with
// {id, ...payload} while writing nothing. No UI consumer calls this route
// (verified by grep). It now answers honestly instead of faking persistence.
import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { TIER } from "@/server/policy/roles";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };

async function implGet(_req: NextRequest, _ctx: Ctx) {
  return NextResponse.json(
    { success: false, error: { code: "NOT_IMPLEMENTED", message: "admin/test is a scaffold stub with no backing store; use the resource-specific /api/admin/* endpoints." } },
    { status: 501 },
  );
}

async function implPost(_req: NextRequest, _ctx: Ctx) {
  return NextResponse.json(
    { success: false, error: { code: "NOT_IMPLEMENTED", message: "admin/test is a scaffold stub with no backing store; use the resource-specific /api/admin/* endpoints." } },
    { status: 501 },
  );
}

export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
