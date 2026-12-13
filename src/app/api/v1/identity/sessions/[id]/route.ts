import { NextRequest } from "next/server";
import { sessionService, repos } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sessions = await sessionService.listByUser(id);
  const session = sessions.find((s) => s.id === id);
  if (!session) return notFound("session not found");
  return ok(session);
}

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await sessionService.revoke(id, "system");
  if (!s) return notFound("session not found");
  return ok(s);
}
