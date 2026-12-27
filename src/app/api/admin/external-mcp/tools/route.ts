import { NextResponse } from "next/server";
import "@/lib/mcp/register-external-tools";
import { getExternalReadOnlyTools } from "@/lib/mcp/external-read-only-registry";

export async function GET() {
  // Server-side auth check would go here (requireAuth, requireRole)
  // For now, return the tool list for admin management
  const tools = getExternalReadOnlyTools().map((t) => ({
    name: t.name,
    title: t.title,
    description: t.description,
    risk: t.risk,
    domain: t.name.split(".")[0],
  }));

  return NextResponse.json({ tools });
}