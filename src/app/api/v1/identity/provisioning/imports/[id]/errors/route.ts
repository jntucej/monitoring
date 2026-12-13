import { NextRequest } from "next/server";
import { importService } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const batch = await importService.get(id);
  if (!batch) return notFound("import not found");
  return ok(batch.errors);
}
