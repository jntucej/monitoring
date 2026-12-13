import { NextRequest } from "next/server";
import { z } from "zod";
import { authService } from "@/lib/identity/services";
import { ok, bad, validationError } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

const BodySchema = z.object({ email: z.string().email() });

export async function POST(req: NextRequest) {
  let email: string;
  try {
    const parsed = BodySchema.parse(await req.json());
    email = parsed.email;
  } catch {
    return validationError("email (string) is required");
  }
  try {
    const session = await authService.mockLogin(email);
    return ok(session);
  } catch (e) {
    const code = e instanceof Error ? e.message : "LOGIN_FAILED";
    if (code === "USER_NOT_FOUND") return bad("NOT_FOUND", "No provisioned account for that email", 404);
    if (code === "ACCOUNT_INACTIVE") return bad("FORBIDDEN", "Account is not active", 403);
    return bad("INTERNAL_ERROR", code, 500);
  }
}
