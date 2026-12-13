import { withIamAuth } from "@/lib/identity/authz";
import { dashboardService } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET() {
  const security = await dashboardService.security();
  return ok(security);
}

export const GET = withIamAuth("view_users", handleGET);
