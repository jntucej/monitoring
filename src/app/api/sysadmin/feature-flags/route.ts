import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { getAllFlags } from "@/lib/feature-flags";

async function handleGet(
  _req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  if (auth.role !== "sysadmin") {
    return NextResponse.json(
      { success: false, error: { code: "FORBIDDEN", message: "Sysadmin required." } },
      { status: 403 },
    );
  }

  try {
    const flags = await getAllFlags();
    return NextResponse.json({ success: true, data: flags });
  } catch (error) {
    console.error("[sysadmin/feature-flags] failed:", error);
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: "Could not load feature flags." } },
      { status: 500 },
    );
  }
}

export const GET = withAuthorization(handleGet);
