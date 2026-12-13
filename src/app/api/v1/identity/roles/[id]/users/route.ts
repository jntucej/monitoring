import { withIamAuth } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { repos } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const users = await repos.role.usersFor(id);
  if (!users.length) return notFound("no users assigned");
  return ok(users.map((u) => ({ id: u.id, institutionalId: u.institutionalId, fullName: u.fullName, role: u.role })));
}

export const GET = withIamAuth("view_users", handleGET);
