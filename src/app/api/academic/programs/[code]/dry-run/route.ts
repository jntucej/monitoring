import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { DeleteImpactReport } from "@/contracts/classes";

function getCode(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 2]).toUpperCase();
}

export const POST = withMutationGuard(async (req, { auth }) => {
  const code = getCode(req);
  const reason = req.nextUrl.searchParams.get("reason") || undefined;

  const { rows } = await query<{
    can_delete: boolean;
    impact_count: number;
    impacts: unknown;
    snapshot_id: string | null;
    message: string;
  }>(
    `SELECT can_delete, impact_count, impacts, snapshot_id, message
     FROM public.delete_guard('program', $1, $2, $3)`,
    [code, auth.userId, reason]
  );

  const report: DeleteImpactReport = {
    canDelete: rows[0].can_delete,
    impactCount: rows[0].impact_count,
    impacts: rows[0].impacts as any,
    snapshotId: rows[0].snapshot_id,
    message: rows[0].message,
  };

  return ok(report);
}, { requiredRole: ["admin", "sysadmin", "hod"] });
