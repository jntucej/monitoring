import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import {
  issueVisitorPass,
  listVisitorPasses,
  type IssueVisitorPassInput,
} from "@/lib/visitor-pass";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const issueVisitorPassSchema = z.object({
  visitorName: z.string().min(1, "visitor name is required"),
  visitorPhone: z.string().optional().nullable(),
  visitorAge: z.number().int().min(0).max(120).optional().nullable(),
  visitorGender: z.string().optional().nullable(),
  visitorEmail: z.string().email().optional().nullable(),
  visitorAddress: z.string().optional().nullable(),
  visitorPhotoUrl: z.string().optional().nullable(),
  purpose: z.string().min(1, "purpose is required"),
  category: z.string().optional().nullable(),
  idProofSource: z.string().optional().nullable(),
  idProofNumber: z.string().optional().nullable(),
  hostName: z.string().min(1, "host name is required"),
  hostDepartment: z.string().optional().nullable(),
  gateId: z.string().uuid("invalid gate id"),
  validUntilHours: z.number().int().min(1).max(168).optional().default(12),
  maxUses: z.number().int().min(1).max(10).optional().default(1),
});

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;

  const body = await req.json();
  const parsed = issueVisitorPassSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid visitor pass request",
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
    const pass = await issueVisitorPass(parsed.data as IssueVisitorPassInput, auth);
    return NextResponse.json({ success: true, data: pass }, { status: 201 });
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

async function handleGet(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  const params = req.nextUrl.searchParams;
  const filters: {
    gateId?: string;
    status?: "active" | "completed" | "expired" | "revoked";
    limit?: number;
  } = {};

  if (params.get("gateId")) filters.gateId = params.get("gateId")!;
  if (params.get("status")) filters.status = params.get("status") as any;
  if (params.get("limit")) filters.limit = parseInt(params.get("limit")!, 10);

  try {
    const passes = await listVisitorPasses(filters, auth);
    return NextResponse.json({ success: true, data: passes });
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
export const GET = withAuthorization(handleGet);
