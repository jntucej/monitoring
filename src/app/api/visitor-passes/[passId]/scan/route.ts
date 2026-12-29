import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { scanVisitorPass } from "@/lib/visitor-pass";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const scanVisitorPassSchema = z.object({
  passId: z.string().min(1),
  direction: z.enum(["IN", "OUT"]),
  visitorName: z.string().optional().nullable(),
  visitorAge: z.number().int().min(0).max(120).optional().nullable(),
  visitorGender: z.string().optional().nullable(),
  visitorEmail: z.string().email().optional().nullable(),
  visitorAddress: z.string().optional().nullable(),
  visitorPhotoUrl: z.string().optional().nullable(),
  idProofNumber: z.string().optional().nullable(),
  gateId: z.string().uuid("invalid gate id"),
});

function getPassId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  // .../api/visitor-passes/<passId>/scan
  const scanIdx = segments.indexOf("scan");
  return scanIdx > 0 ? segments[scanIdx - 1] : "";
}

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;

  const body = await req.json();
  const passId = getPassId(req);
  const parsed = scanVisitorPassSchema.safeParse({ ...body, passId });

  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid scan request",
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
    const result = await scanVisitorPass(
      {
        passId: parsed.data.passId,
        direction: parsed.data.direction,
        visitorName: parsed.data.visitorName ?? undefined,
        visitorAge: parsed.data.visitorAge ?? undefined,
        visitorGender: parsed.data.visitorGender ?? undefined,
        visitorEmail: parsed.data.visitorEmail ?? undefined,
        visitorAddress: parsed.data.visitorAddress ?? undefined,
        visitorPhotoUrl: parsed.data.visitorPhotoUrl ?? undefined,
        idProofNumber: parsed.data.idProofNumber ?? undefined,
        gateId: parsed.data.gateId,
      },
      auth,
    );
    return NextResponse.json({
      success: true,
      data: {
        pass: result.pass,
        movementLogId: result.movementLogId,
        direction: result.direction,
      },
    });
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

function handleApiError(error: unknown): Response {
  if (error instanceof Error) {
    const status = (error as any).status ?? 500;
    return NextResponse.json(
      {
        success: false,
        error: {
          code: (error as any).code ?? "INTERNAL_ERROR",
          message: error.message,
        },
      },
      { status },
    );
  }
  return NextResponse.json(
    { success: false, error: { code: "INTERNAL_ERROR", message: "Unknown error" } },
    { status: 500 },
  );
}

export const POST = withAuthorization(handlePost);
