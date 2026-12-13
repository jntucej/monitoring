import { NextRequest } from "next/server";
import { repos } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const qs = req.nextUrl.searchParams;
  const type = qs.get("type") ?? undefined;
  const events = await repos.audit.list(type as never);
  return ok(events);
}
