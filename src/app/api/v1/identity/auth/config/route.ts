import { withIamAuth } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { authService } from "@/lib/identity/services";
import { ok, bad } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET(_req: NextRequest) {
  try {
    return ok(authService.config());
  } catch (e) {
    return bad("INTERNAL_ERROR", e instanceof Error ? e.message : "failed", 500);
  }
}

export const GET = withIamAuth("manage_settings", handleGET);
