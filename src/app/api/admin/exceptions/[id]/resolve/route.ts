import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const resolveSchema = z.object({
  resolution: z.enum(["ACKNOWLEDGED", "FALSE_POSITIVE", "REVIEWED", "ESCALATED"]),
  notes: z.string().optional().nullable(),
});

async function ensureResolutionColumns(): Promise<void> {
  await query(
    `ALTER TABLE public.movement_logs 
       ADD COLUMN IF NOT EXISTS resolution TEXT,
       ADD COLUMN IF NOT EXISTS resolution_notes TEXT,
       ADD COLUMN IF NOT EXISTS resolved_by UUID,
       ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ`
  );
}

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const id = segments[segments.indexOf("resolve") - 1];
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json(
      { success: false, error: { code: "VALIDATION", message: "Invalid exception id" } },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = resolveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: { code: "VALIDATION", message: "Invalid resolution" } },
      { status: 400 }
    );
  }

  const { resolution, notes } = parsed.data;

  try {
    await ensureResolutionColumns();

    const { rows } = await query(
      `UPDATE public.movement_logs
         SET resolution = $2,
             resolution_notes = $3,
             resolved_by = $4,
             resolved_at = now()
       WHERE id = $1
       RETURNING id, resolution, resolved_at`,
      [id, resolution, notes, auth.userId]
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
      { success: false, error: { code: "INTERNAL", message: "Failed to resolve exception" } },
      { status: 500 }
    );
  }
}

export const POST = withApiChain(handlePost, {
  route: "/api/admin/exceptions/[id]/resolve",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  csrf: true,
});
