import { NextRequest } from "next/server";
import { sessionService, repos } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await repos.user.get(id);
  if (!user) return notFound("user not found");
  const sessions = await sessionService.listByUser(id);
  return ok(sessions);
}
