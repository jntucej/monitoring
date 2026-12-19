// GET /api/movements/csv — CSV export of gate movement logs.
// Access: operator/admin/sysadmin/supervisor (their own gates or all).

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import { csvRow } from "@/lib/csv";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const authRole = auth.role;
  const url = new URL(req.url);
  const gateId = url.searchParams.get("gateId") ?? null;

  let where = "WHERE 1=1";
  const params: any[] = [];
  let paramIdx = 1;

  if (authRole === "operator") {
    where = `WHERE ml.location_id = $${paramIdx++}`;
    params.push(auth.gateId);
  } else if (gateId) {
    where = `WHERE ml.location_id = $${paramIdx++}`;
    params.push(gateId);
  }

  const { rows } = await query<{
    timestamp: string;
    roll_no: string | null;
    person_name: string | null;
    direction: string | null;
    category: string | null;
    location_name: string | null;
    operator_name: string | null;
    outcome: string | null;
    curfew_violation: boolean | null;
  }>(
    `SELECT ml.timestamp::text,
            u.unique_id AS roll_no,
            u.name AS person_name,
            ml.direction,
            ml.category,
            ml.location_name,
            ml.operator_name,
            ml.outcome,
            ml.curfew_violation
       FROM public.movement_logs ml
       LEFT JOIN public.users u ON u.id = ml.user_id
       ${where}
       ORDER BY ml.timestamp DESC
       LIMIT 50000`,
    params,
  );

  await addAudit({
    action: "MOVEMENTS_CSV_EXPORT",
    userId: auth.userId,
    role: auth.role,
    details: { gateId, count: rows.length },
  });

  const headers = [
    "timestamp",
    "roll_no",
    "person_name",
    "direction",
    "category",
    "location_name",
    "operator_name",
    "outcome",
    "curfew_violation",
  ];
  const csv = [headers.join(",")]
    .concat(
      rows.map((r) =>
        csvRow([
          r.timestamp,
          r.roll_no,
          r.person_name,
          r.direction,
          r.category,
          r.location_name,
          r.operator_name,
          r.outcome,
          Boolean(r.curfew_violation) ? "1" : "0",
        ]),
      ),
    )
    .join("\n");

  const suffix = gateId ? `-${gateId}` : "";
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="gate-movements${suffix}.csv"`,
    },
  });
}

export const GET = withAuthorization(handleGet);
