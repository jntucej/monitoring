import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";

const READ_ROLES: Role[] = ["principal", "admin", "sysadmin", "vice_principal"];

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const id = req.nextUrl.searchParams.get("case_id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return fail("BAD_REQUEST", "case_id must be a uuid", 400);
  }
  try {
    const { rows } = await query<Record<string, unknown>>(
      `SELECT evidence_id, kind, reference_id, note, added_by, added_at
         FROM public.case_evidence
        WHERE case_id = $1 AND kind = 'document'
        ORDER BY added_at DESC`,
      [id],
    );
    return ok({ case_id: id, documents: rows });
  } catch (err) {
    return fail("INTERNAL", err instanceof Error ? err.message : "Failed to load case documents", 500);
  }
}

export const GET = withAuthorization(implGet, { requiredRole: READ_ROLES });
