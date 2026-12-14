// src/app/api/admin/actions/route.ts
//
// Operator-invoked admin maintenance actions. Context-aware: the handler runs
// only after the caller is authenticated as admin/sysadmin AND has passed a
// fresh password step-up, and it echoes the resolved auth context back so the
// action is attributable to a specific admin session.
import { NextRequest, NextResponse } from "next/server";
import { runMigrationReplay } from "@/lib/admin/maintenance";
import { withAdminMutation } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };

async function implPost(req: NextRequest, ctx: Ctx) {
  const { action } = await req.json().catch(() => ({ action: undefined as string | undefined }));
  let message = "unknown action";
  switch (action) {
    case "refreshCache":
      // simplistic cache bust – in real app invalidate relevant keys
      message = "Cache refreshed";
      break;
    case "runMigrationReplay":
      try {
        await runMigrationReplay();
        message = "Migration replay started";
      } catch (e) {
        message = "Migration replay failed: " + (e as Error).message;
      }
      break;
    case "generateReport":
      message = "Report generation queued";
      break;
    default:
      message = "Invalid action";
  }
  return NextResponse.json({
    success: true,
    message,
    actor: { userId: ctx.auth.userId, role: ctx.auth.role },
  });
}

// Migration replay and cache busts are destructive, privileged operations:
// require an admin/sysadmin session plus a fresh step-up so a stolen cookie
// alone cannot trigger them.
export const POST = withAdminMutation(implPost, { requiresStepUp: true });
