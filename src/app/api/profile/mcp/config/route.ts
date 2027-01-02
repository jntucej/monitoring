import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const clientId = req.nextUrl.searchParams.get("clientId");
  if (!clientId) return fail("VALIDATION_ERROR", "clientId is required", 400);

  const { rows } = await query<{ client_id: string; name: string; status: string }>(
    `SELECT client_id::text AS client_id, name, status
       FROM public.external_mcp_clients
      WHERE client_id = $1::uuid AND owner_id = $2::uuid`,
    [clientId, ctx.auth.userId],
  );
  if (!rows.length) return fail("NOT_FOUND", "Client not found", 404);

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://your-domain.com";
  const config = {
    mcpServers: {
      cejos: {
        transport: "streamable-http",
        url: `${baseUrl}/api/mcp`,
        headers: {
          Authorization: "Bearer ${CEJOS_ACCESS_TOKEN}",
          "X-CEJOS-Client-Id": clientId,
        },
      },
    },
  };

  return ok({
    clientId,
    name: rows[0].name,
    status: rows[0].status,
    serverUrl: `${baseUrl}/api/mcp`,
    transport: "streamable-http",
    authType: "Bearer token",
    config,
    env: {
      CEJOS_MCP_URL: `${baseUrl}/api/mcp`,
      CEJOS_ACCESS_TOKEN: "your_access_token",
      CEJOS_MCP_CLIENT_ID: clientId,
    },
  });
}

export const GET = withAuthorization(handleGet);