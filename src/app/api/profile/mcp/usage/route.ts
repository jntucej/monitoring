import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { getAuditRecords } from "@/lib/mcp/security/audit-trail";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const clientId = req.nextUrl.searchParams.get("clientId");
  const records = await getAuditRecords();
  const filtered = records.filter((record) => {
    if (record.userId !== ctx.auth.userId) return false;
    if (clientId && record.clientId !== clientId) return false;
    return true;
  });
  return ok({ records: filtered.slice(-100) });
}

export const GET = withAuthorization(handleGet);