// src/app/api/admin/external-mcp/context/route.ts
// GET /api/admin/external-mcp/context — external MCP context for admin.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT count(*) as mcp_servers FROM public.external_mcp_servers WHERE is_active = true`
    ).catch(() => ({ rows: [{ mcp_servers: 0 }] }));

    return ok({
      mcpServers: Number(rows[0]?.mcp_servers ?? 0),
      context: "external",
      status: "connected",
    });
  } catch (err) {
    console.error("admin/external-mcp/context GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load external MCP context.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
