import { NextRequest } from "next/server";
import { LinkIdentitySchema } from "@/lib/identity/schemas";
import { userService } from "@/lib/identity/services";
import { ok, bad, validationError, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

/**
 * Attach an external identity (Google / Keycloak / OIDC subject) to a user.
 *
 * The service rejects the link when the verified email does not match the
 * target account or when the subject already belongs to another account.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body;
  try {
    body = LinkIdentitySchema.parse(await req.json());
  } catch (e) {
    return validationError("invalid link payload", (e as { issues?: unknown }).issues);
  }
  try {
    const identity = await userService.linkIdentity(id, body, "system");
    if (!identity) return notFound("user not found");
    return ok(identity);
  } catch (e) {
    const code = e instanceof Error ? e.message : "LINK_FAILED";
    if (code === "VERIFIED_EMAIL_MISMATCH") {
      return validationError("verified email does not match the account email", [
        { path: ["verifiedEmail"], message: "must match the institutional email" },
      ]);
    }
    if (code === "IDENTITY_ALREADY_LINKED") {
      return bad("CONFLICT", "this external subject is already linked to another account", 409);
    }
    return bad("INTERNAL_ERROR", "link failed", 500);
  }
}
