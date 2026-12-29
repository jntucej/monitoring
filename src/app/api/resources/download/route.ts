import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { getResource } from "@/lib/resource-library/items";

export const GET = withApiChain(async (req: NextRequest, { auth }) => {
  const { searchParams } = new URL(req.url);
  const resourceId = searchParams.get("resourceId");
  if (!resourceId) return fail("VALIDATION_ERROR", "resourceId required", 400);
  const result = await getResource(resourceId);
  if (!result) return fail("NOT_FOUND", "Resource not found", 404);
  const { row, bytes } = result;
  if (!bytes) return fail("NOT_FOUND", "File not available", 404);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": row.content_type,
      "Content-Disposition": `attachment; filename="${encodeURIComponent(row.original_name)}"`,
      "Content-Length": String(row.size_bytes),
      "X-Content-Type-Options": "nosniff",
    },
  });
}, { route: "/api/resources/download", auth: "user", requiredRole: ["faculty", "hod", "admin", "sysadmin", "student"], rateLimit: { keyPrefix: "resource-download", maxRequests: 30, windowMs: 60_000 } });
