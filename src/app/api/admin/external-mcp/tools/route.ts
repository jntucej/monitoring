import { NextResponse } from "next/server";
import "@/lib/mcp/register-external-tools";
import { getExternalReadOnlyTools } from "@/lib/mcp/external-read-only-registry";
import { withAuthorization } from "@/middleware/authorization";

// Admin/sysadmin only — enforced by withAuthorization's framework default for
// /api/admin/* paths (no explicit requiredRole needed; matches the sibling
// clients/kill-switch routes). Previously this was a bare export with no auth.
async function handleGet() {
  const tools = getExternalReadOnlyTools().map((t) => ({
    name: t.name,
    title: t.title,
    description: t.description,
    risk: t.risk,
    domain: t.name.split(".")[0],
  }));

  return NextResponse.json({ tools });
}

export const GET = withAuthorization(handleGet);