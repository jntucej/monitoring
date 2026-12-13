import { withIamAuth } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { sessionService, repos } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await repos.user.get(id);
  if (!user) return notFound("user not found");
  const sessions = await sessionService.listByUser(id);
  return ok(sessions);
}

export const GET = withIamAuth("view_sessions", handleGET);
