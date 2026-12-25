// src/app/api/circulars/[id]/route.ts
// Single circular detail for the /admin/circulars/[id] drill-down.
// Read-only: the workflow actions live on the sub-routes (decide/noted/
// relay/remind/compliance) and the pipeline page; this returns the record
// plus who requested/approved it, joined to real names.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function circularId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  // /api/circulars/<id> -> <id> (this file is the [id] root; sub-routes
  // like /api/circulars/<id>/decide live in their own directories).
  return segments[segments.length - 1] ?? "";
}

async function implGet(req: NextRequest, _ctx: Ctx) {
  const id = circularId(req);
  if (!UUID_RE.test(id)) return fail("BAD_REQUEST", "Invalid circular id", 400);

  const { rows } = await query<Record<string, unknown>>(
    `SELECT c.*,
            u.name   AS requested_by_name,
            pa.name  AS approved_by_name,
            vp.name  AS vp_reviewed_by_name
       FROM public.circular_requests c
       LEFT JOIN public.users u  ON u.id  = c.requested_by
       LEFT JOIN public.users pa ON pa.id = c.approved_by
       LEFT JOIN public.users vp ON vp.id = c.vp_reviewed_by
      WHERE c.id = $1`,
    [id],
  );
  if (!rows[0]) return fail("NOT_FOUND", "Circular not found", 404);
  return ok({ circular: rows[0] });
}

export const GET = withAuthorization(implGet, { requiredRole: ["admin", "sysadmin", "principal", "vice_principal"] });
