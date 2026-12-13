import { withIamAuth } from "@/lib/identity/authz";
import { repos } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET() {
  const perms = await repos.role.permissions();
  return ok(perms);
}

export const GET = withIamAuth("view_users", handleGET);
