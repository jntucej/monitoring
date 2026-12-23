import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { recordMutationAudit } from "@/middleware/entityAuthorization";
import type { AuthContext } from "@/lib/authContext";

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  if (!["hod", "admin", "sysadmin"].includes(auth.role)) {
    return NextResponse.json({ success: false, error: { code: "FORBIDDEN", message: "HOD/admin only" } }, { status: 403 });
  }
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const id = segments[segments.indexOf("resolve") - 1];
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ success: false, error: { code: "VALIDATION", message: "Invalid correction id" } }, { status: 400 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    resolution?: string;
    approve?: boolean;
  };
  const status = body.approve === false ? "DISMISSED" : "RESOLVED";
  const resolution = body.resolution ?? "";

  const isPrivileged = ["admin", "sysadmin"].includes(auth.role);
  const deptId = auth.departmentId ?? "";

  const extraWhere = isPrivileged ? "" : `AND u.department_id = $4`;
  const sqlParams: unknown[] = isPrivileged
    ? [status, resolution, auth.userId, id]
    : [status, resolution, auth.userId, deptId, id];
  const idPlaceholder = `$${sqlParams.length}`;
  const sql = `
    UPDATE public.attendance_disputes ad
    SET status = $1, resolution = $2, resolved_by = $3::uuid, resolved_at = NOW()
    FROM public.users u
    WHERE ad.id = ${idPlaceholder}
      AND u.id = ad.person_id
      ${extraWhere}
    RETURNING ad.id, ad.status, ad.resolved_at
  `;

  try {
    const { rows } = await query(sql, sqlParams);
    if (rows.length === 0) {
      return NextResponse.json({ success: false, error: { code: "NOT_FOUND", message: "Correction not found or not authorized" } }, { status: 404 });
    }
    await recordMutationAudit({
      actorId: auth.userId,
      roleContext: auth.role,
      action: "attendance_dispute_resolve",
      resource: "attendance_disputes",
      resourceId: id,
      afterState: { status, resolution },
    }).catch(() => {});
    return NextResponse.json({ success: true, data: { correction: rows[0] } });
  } catch (e) {
    return NextResponse.json({ success: false, error: { code: "DB_ERROR", message: e instanceof Error ? e.message : "resolve failed" } }, { status: 500 });
  }
}

export const POST = withApiChain(handlePost, {
  route: "/api/hod/attendance/corrections/[id]/resolve",
  auth: "user",
  requiredRole: ["hod", "admin", "sysadmin"],
  csrf: true,
});
