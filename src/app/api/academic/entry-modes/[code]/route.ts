import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

function getCode(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 1]).toUpperCase();
}

export const DELETE = withMutationGuard(async (req, { auth }) => {
  const code = getCode(req);
  const reason = req.nextUrl.searchParams.get("reason") || undefined;

  const { rows } = await query<{
    can_delete: boolean;
    impact_count: number;
    impacts: unknown;
    snapshot_id: string;
    message: string;
  }>(
    `SELECT * FROM public.safe_delete_entry_mode($1, $2, $3)`,
    [code, auth.userId, reason]
  );

  if (!rows[0].can_delete) {
    return fail("PROTECTED_DELETE", rows[0].message, 409, {
      impacts: rows[0].impacts,
      impactCount: rows[0].impact_count,
    });
  }

  return ok({
    canDelete: true,
    impactCount: rows[0].impact_count,
    impacts: rows[0].impacts,
    snapshotId: rows[0].snapshot_id,
    message: rows[0].message,
  });
}, { requiredRole: ["admin", "sysadmin", "hod"] });
