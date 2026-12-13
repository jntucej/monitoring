import { withIamAuth } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { userService, repos } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await repos.user.get(id);
  if (!user) return notFound("user not found");
  const identities = await repos.identity.listByUser(id);
  return ok({ user: user.institutionalId, identities });
}

export const GET = withIamAuth("view_users", handleGET);
