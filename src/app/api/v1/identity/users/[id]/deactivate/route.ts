import { NextRequest } from "next/server";
import { userService } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await userService.deactivate(id, "system");
  if (!u) return notFound("user not found");
  return ok(u);
}
