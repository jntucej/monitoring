// GET /api/persons/[uniqueId]/history/csv — CSV export of a person's gate in/out history.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import { csvRow } from "@/lib/csv";
import type { AuthContext } from "@/lib/authContext";

function getUniqueId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 2] ?? "");
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const uniqueId = getUniqueId(req);
  const authRole = auth.role;
  const isPrivileged = ["admin", "sysadmin", "operator"].includes(authRole);

  if (!isPrivileged) {
    const { getSupabaseServiceClient } = await import("@/lib/dbClient");
    const service = getSupabaseServiceClient();
    const { data: profile } = await service
      .from("users")
      .select("unique_id")
      .eq("id", auth.userId)
      .maybeSingle();

    const isOwn = profile?.unique_id && profile.unique_id === uniqueId;
    let isGuardianOfStudent = false;

    if (!isOwn && (authRole === "parent" || authRole === "guardian")) {
      const { rows } = await query<{ roll: string }>(
        `SELECT c.student_roll AS roll
           FROM student_guardians c
          WHERE c.guardian_id = $1`,
        [auth.userId],
      );
      isGuardianOfStudent = rows.some((c) => c.roll === uniqueId);
    }

    if (!isOwn && !isGuardianOfStudent) {
      return fail("FORBIDDEN", "History access denied", 403);
    }
  }

  const { rows } = await query<{
    timestamp: string;
    roll_no: string | null;
    person_name: string | null;
    direction: string | null;
    reason: string | null;
    gate_name: string | null;
    operator_name: string | null;
  }>(
    `SELECT ml.timestamp::text,
            u.unique_id AS roll_no,
            u.name AS person_name,
            ml.direction,
            ml.reason,
            ml.gate_name,
            ml.operator_name
       FROM public.movement_logs ml
       LEFT JOIN public.users u ON u.id = ml.user_id
      WHERE u.unique_id = $1
      ORDER BY ml.timestamp DESC
      LIMIT 10000`,
    [uniqueId],
  );

  await addAudit({
    action: "PERSON_HISTORY_CSV_EXPORT",
    userId: auth.userId,
    role: auth.role,
    details: { uniqueId, count: rows.length },
  });

  const headers = [
    "timestamp",
    "roll_no",
    "person_name",
    "direction",
    "reason",
    "gate_name",
    "operator_name",
  ];
  const csv = [headers.join(",")]
    .concat(
      rows.map((r) =>
        csvRow([
          r.timestamp,
          r.roll_no,
          r.person_name,
          r.direction,
          r.reason,
          r.gate_name,
          r.operator_name,
        ]),
      ),
    )
    .join("\n");

  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="gate-history-${uniqueId}.csv"`,
    },
  });
}

export const GET = withAuthorization(handleGet);
