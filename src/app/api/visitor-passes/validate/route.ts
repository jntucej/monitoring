import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const validateTokenSchema = z.object({
  token: z.string().min(1, "token is required"),
});

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;

  const body = await req.json();
  const parsed = validateTokenSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid request",
          details: parsed.error.issues.map((i) => ({
            field: i.path.join("."),
            message: i.message,
          })),
        },
      },
      { status: 400 },
    );
  }

  try {
    const { rows } = await query(
        `SELECT vp.*, g.name AS location_name
         FROM public.visitor_passes vp
         LEFT JOIN public.locations g ON g.id = vp.location_id
         WHERE vp.token = $1`,
        [parsed.data.token],
      );

    if (!rows[0]) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Visitor pass not found" } },
        { status: 404 },
      );
    }

    const pass = rows[0];
    const now = new Date();

    if (pass.status !== "active") {
      return NextResponse.json(
        { success: false, error: { code: "NOT_ACTIVE", message: `Pass is ${pass.status}` } },
        { status: 409 },
      );
    }

    if (now > new Date(pass.valid_until)) {
      return NextResponse.json(
        { success: false, error: { code: "EXPIRED", message: "Pass has expired" } },
        { status: 409 },
      );
    }

    if (pass.current_uses >= pass.max_uses) {
      return NextResponse.json(
        { success: false, error: { code: "NO_USES", message: "No uses remaining" } },
        { status: 409 },
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        pass: {
          id: pass.id,
          token: pass.token,
          visitorName: pass.visitor_name,
          visitorAge: pass.visitor_age ?? null,
          visitorGender: pass.visitor_gender ?? null,
          visitorEmail: pass.visitor_email ?? null,
          visitorAddress: pass.visitor_address ?? null,
          visitorPhone: pass.visitor_phone,
          visitorPhotoUrl: pass.visitor_photo_url,
          purpose: pass.purpose,
          category: pass.category ?? null,
          idProofSource: pass.id_proof_source ?? null,
          idProofNumber: pass.id_proof_number ?? null,
          hostName: pass.host_name,
          hostDepartment: pass.host_department,
          gateId: pass.location_id,
          locationName: pass.location_name,
          status: pass.status,
          currentUses: pass.current_uses,
          maxUses: pass.max_uses,
          validUntil: pass.valid_until,
        },
      },
    });
  } catch (error: unknown) {
    if (error instanceof Error) {
      const status = (error as any).status ?? 500;
      return NextResponse.json(
        { success: false, error: { code: (error as any).code ?? "INTERNAL_ERROR", message: error.message } },
        { status },
      );
    }
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Unknown error" } },
      { status: 500 },
    );
  }
}

export const POST = withAuthorization(handlePost);
