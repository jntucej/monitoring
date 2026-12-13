import { dashboardService } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function GET() {
  const activity = await dashboardService.activity();
  return ok(activity);
}
