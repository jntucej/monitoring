import { NextRequest } from "next/server";
import { providerService } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await providerService.update(id, { enabled: false }, "system");
  if (!p) return notFound("provider not found");
  return ok(p);
}
