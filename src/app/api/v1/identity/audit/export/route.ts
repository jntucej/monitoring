import { NextResponse } from "next/server";
import { repos } from "@/lib/identity/services";

export const dynamic = "force-dynamic";

export async function GET() {
  const events = await repos.audit.list();
  const csv = ["id,type,actor,target,occurredAt", ...events.map((e) => `${e.id},${e.type},${e.actorId},${e.targetId},${e.occurredAt}`)].join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename=identity-audit-${Date.now().toString(36)}.csv`,
    },
  });
}
