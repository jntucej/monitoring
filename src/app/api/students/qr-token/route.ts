import { NextRequest, NextResponse } from "next/server";
import { generateQrToken } from "@/lib/qr-token";
import { withAuthorization } from "@/middleware/authorization";
import { findUserById } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/students/qr-token[?ttl=60]
 *
 * Mints a short-lived signed identity token (JWT, purpose=qr_verification).
 * The gate scanner resolves it through /api/gate/verify-pass, which rejects
 * expired tokens, replayed jtis, and non-ACTIVE accounts.
 *
 * `ttl` is clamped to 30..300s so a caller cannot mint a long-lived token.
 * The default (900s) is the printable-ID window; the live 60s QR passes
 * ?ttl=60 and refreshes client-side.
 */
async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  try {
    const user = await findUserById(auth.userId);
    const roll =
      user?.studentDetails?.roll ??
      (user?.role === "student" ? user.uniqueId : null);

    if (!user || !roll) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "FORBIDDEN", message: "Only students can generate QR tokens" },
        },
        { status: 403 },
      );
    }

    // Token issuance is gated on the account being live — not just on the
    // caller's access token still being valid.
    if (String(user.status).toUpperCase() !== "ACTIVE") {
      return NextResponse.json(
        {
          success: false,
          error: { code: "ACCOUNT_INACTIVE", message: "Account is not active" },
        },
        { status: 403 },
      );
    }

    const rawTtl = Number(req.nextUrl.searchParams.get("ttl"));
    const ttlSeconds =
      Number.isFinite(rawTtl) && rawTtl > 0
        ? Math.min(300, Math.max(30, Math.floor(rawTtl)))
        : 900;

    const qrToken = await generateQrToken(roll, user.id, ttlSeconds);
    return NextResponse.json({
      success: true,
      data: { qrToken, expiresIn: ttlSeconds },
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: { code: "INTERNAL_ERROR", message: "Failed to generate QR token" },
      },
      { status: 500 },
    );
  }
}

export const GET = withAuthorization(handleGet, { requiredRole: "student" });
