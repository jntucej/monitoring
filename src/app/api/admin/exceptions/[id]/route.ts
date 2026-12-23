import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(
  req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const id = segments[segments.indexOf("exceptions") + 1];
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json(
      { success: false, error: { code: "VALIDATION", message: "Invalid exception id" } },
      { status: 400 }
    );
  }

  try {
    const { rows } = await query(
      `SELECT ml.id,
              ml.person_type,
              ml.person_name,
              ml.person_roll,
              ml.direction,
              ml.reason,
              ml.scan_type,
              ml.is_correction,
              ml.created_at,
              ml.location_id,
              g.name AS location_name
       FROM public.movement_logs ml
       LEFT JOIN public.locations g ON g.id = ml.location_id
       WHERE ml.id = $1`,
      [id]
    );

    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Exception not found" } },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: rows[0] });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL", message: "Failed to load exception" } },
      { status: 500 }
    );
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/admin/exceptions/[id]",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
