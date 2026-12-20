// GET /api/family/export/csv — CSV export of visitor pass gate in/out history.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import { csvRow } from "@/lib/csv";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const authRole = auth.role;
  if (!["parent", "guardian", "visitor", "admin", "sysadmin", "operator"].includes(authRole)) {
    return fail("FORBIDDEN", "Not allowed", 403);
  }

  const { rows } = await query<{
    id: string;
    purpose: string | null;
    destination_block: string | null;
    status: string | null;
    gate_in_at: string | null;
    gate_out_at: string | null;
    operator_location_id: string | null;
  }>(
    `SELECT id, purpose, destination_block, status, gate_in_at, gate_out_at, operator_location_id
       FROM public.visitor_passes
      WHERE (visitor_phone = (SELECT phone FROM public.users WHERE id = $1)
             OR EXISTS (SELECT 1 FROM public.student_guardians sg WHERE sg.guardian_id = $1))
      ORDER BY gate_in_at DESC NULLS LAST
      LIMIT 10000`,
    [auth.userId],
  );

  await addAudit({
    action: "FAMILY_VISIT_CSV_EXPORT",
    userId: auth.userId,
    role: auth.role,
    details: { count: rows.length },
  });

  const headers = [
    "id",
    "purpose",
    "destination_block",
    "status",
    "gate_in_at",
    "gate_out_at",
    "operator_location_id",
  ];
  const csv = [headers.join(",")]
    .concat(
      rows.map((r) =>
        csvRow([
          r.id,
          r.purpose,
          r.destination_block,
          r.status,
          r.gate_in_at,
          r.gate_out_at,
          r.operator_location_id,
        ]),
      ),
    )
    .join("\n");

  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="family-visits-${Date.now()}.csv"`,
    },
  });
}

export const GET = withAuthorization(handleGet);
