import { withIamAuth } from "@/lib/identity/authz";
import { importService } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET() {
  const batches = await importService.list();
  return ok(batches);
}

export const GET = withIamAuth("view_users", handleGET);
