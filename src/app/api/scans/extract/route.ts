import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { extractDocumentFields } from "@/server/services/autonomous/scanner/extractor";

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = await req.json().catch(() => null);
  if (!body || !body.documentTitle || !body.rawText) {
    return fail("VALIDATION", "documentTitle and rawText required", 400);
  }

  const result = await extractDocumentFields(auth.userId, body.documentTitle, body.rawText);
  return ok(result);
}

export const POST = withApiChain(implPost, {
  route: "/api/scans/extract",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "hod", "principal"],
  csrf: true,
});
