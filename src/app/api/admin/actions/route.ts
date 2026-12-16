// Operator-invoked admin maintenance actions. Requires admin/sysadmin +
// fresh step-up. Only actions with a real implementation report success;
// refreshCache/generateReport previously returned "Cache refreshed" /
// "Report generation queued" while doing nothing — they now return 501.
import { NextRequest, NextResponse } from "next/server";
import { runMigrationReplay } from "@/lib/admin/maintenance";
import { withAdminMutation } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };

const NOT_IMPLEMENTED = new Set(["refreshCache", "generateReport"]);

async function implPost(req: NextRequest, ctx: Ctx) {
  const { action } = await req.json().catch(() => ({ action: undefined as string | undefined }));
  const actor = { userId: ctx.auth.userId, role: ctx.auth.role };
  if (action && NOT_IMPLEMENTED.has(action)) {
    return NextResponse.json(
      { success: false, error: { code: "NOT_IMPLEMENTED", message: `Action "${action}" is not implemented; no cache was refreshed and no report was queued.` }, actor },
      { status: 501 },
    );
  }
  switch (action) {
    case "runMigrationReplay": {
      try {
        await runMigrationReplay();
        return NextResponse.json({ success: true, message: "Migration replay started", actor });
      } catch (e) {
        return NextResponse.json(
          { success: false, error: { code: "INTERNAL_ERROR", message: "Migration replay failed: " + (e as Error).message }, actor },
          { status: 500 },
        );
      }
    }
    default:
      return NextResponse.json(
        { success: false, error: { code: "BAD_REQUEST", message: "Invalid action" }, actor },
        { status: 400 },
      );
  }
}

// Destructive, privileged operations: admin/sysadmin + fresh step-up.
export const POST = withAdminMutation(implPost, { requiresStepUp: true });
