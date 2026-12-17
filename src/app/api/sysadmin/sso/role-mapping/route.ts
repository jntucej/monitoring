import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { listSsoRoleMappings } from "@/lib/sso-role-mapping";

async function handleGet(
  _req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  // Sysadmin only for full audit view
  if (auth.role !== "sysadmin") {
    return NextResponse.json(
      { success: false, error: { code: "FORBIDDEN", message: "Sysadmin required." } },
      { status: 403 },
    );
  }

  try {
    const mappings = await listSsoRoleMappings();
    return NextResponse.json({ success: true, data: mappings });
  } catch (error) {
    console.error("[sysadmin/sso/role-mapping] failed:", error);
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: "Could not load SSO role mappings." } },
      { status: 500 },
    );
  }
}

export const GET = withAuthorization(handleGet);
