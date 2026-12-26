import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { syncResourceSpaces, listSpaces, getSpace } from "@/lib/resource-library/sync";

export const GET = withApiChain(async (req: NextRequest) => {
  const spaceId = req.nextUrl.searchParams.get("spaceId");
  if (spaceId) {
    const space = await getSpace(spaceId);
    if (!space) return fail("NOT_FOUND", "Space not found", 404);
    return ok(space);
  }
  return ok(await listSpaces());
}, { route: "/api/resources/spaces", auth: "user", requiredRole: ["faculty", "hod", "admin", "sysadmin", "student"], rateLimit: { keyPrefix: "resource-spaces", maxRequests: 60, windowMs: 60_000 } });

export const POST = withApiChain(async () => {
  const result = await syncResourceSpaces();
  return ok(result);
}, { route: "/api/resources/spaces/sync", auth: "user", requiredRole: ["admin", "sysadmin", "hod"], rateLimit: { keyPrefix: "resource-sync", maxRequests: 10, windowMs: 60_000 } });
