import { dashboardService } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function GET() {
  const summary = await dashboardService.summary();
  return ok(summary);
}
