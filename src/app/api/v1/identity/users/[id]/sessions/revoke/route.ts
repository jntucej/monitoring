import { NextRequest } from "next/server";
import { sessionService } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const count = await sessionService.revokeAll(id, "system");
  return ok({ revoked: count, userId: id });
}
