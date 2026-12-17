import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { getTokenPools, setTokenPool, type SetTokenPoolInput } from "@/lib/visitor-pass";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const setTokenPoolSchema = z.object({
  gateId: z.string().uuid("invalid gate id"),
  dailyLimit: z.number().int().min(1, "daily limit must be at least 1"),
});

async function handleGet(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  try {
    const pools = await getTokenPools(auth);
    return NextResponse.json({ success: true, data: pools });
  } catch (error: unknown) {
    return handleApiError(error);
  }
}

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;

  const body = await req.json();
  const parsed = setTokenPoolSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid token pool request",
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
    const pool = await setTokenPool(parsed.data as SetTokenPoolInput, auth);
    return NextResponse.json({ success: true, data: pool }, { status: 200 });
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

export const GET = withAuthorization(handleGet);
export const POST = withAuthorization(handlePost);
