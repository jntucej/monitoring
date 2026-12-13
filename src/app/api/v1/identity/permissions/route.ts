import { repos } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function GET() {
  const perms = await repos.role.permissions();
  return ok(perms);
}
