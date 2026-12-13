import { NextRequest } from "next/server";
import { z } from "zod";
import { authService } from "@/lib/identity/services";
import { ok, bad, forbidden, validationError } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

const BodySchema = z.object({ email: z.string().email() });

/**
 * Development-only login.
 *
 * This endpoint identifies an account by email alone — there is no password,
 * no MFA, and no session cookie. It exists so the IAM screens can be exercised
 * against the deterministic mock dataset. It must never be treated as
 * authentication.
 *
 * It is closed in a production build unless the deployment explicitly declares
 * AUTH_MODE=mock (a demo instance).
 */
export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === "production" && process.env.AUTH_MODE !== "mock") {
    return forbidden("mock login is disabled in this environment");
  }

  let email: string;
  try {
    const parsed = BodySchema.parse(await req.json());
    email = parsed.email;
  } catch {
    return validationError("email (string) is required");
  }
  try {
    const session = await authService.mockLogin(email);
    return ok({ ...session, mockMode: true, note: "development login — not an authenticated session" });
  } catch (e) {
    const code = e instanceof Error ? e.message : "LOGIN_FAILED";
    if (code === "USER_NOT_FOUND") return bad("NOT_FOUND", "No provisioned account for that email", 404);
    if (code === "ACCOUNT_INACTIVE") return bad("FORBIDDEN", "Account is not active", 403);
    return bad("INTERNAL_ERROR", code, 500);
  }
}
