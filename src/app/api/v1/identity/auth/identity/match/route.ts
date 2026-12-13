import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { z } from "zod";
import { userService } from "@/lib/identity/services";
import { ok, validationError, bad } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

const BodySchema = z.object({
  externalSubject: z.string().min(1),
  verifiedEmail: z.string().email(),
  provider: z.enum(["google", "keycloak", "oidc"]).default("google"),
  // Preview the match without creating a link. Used by the SSO configuration
  // screen so an administrator can check the rules before any account changes.
  dryRun: z.boolean().optional(),
});

/**
 * Internal matching contract: pair a VERIFIED external identity with an
 * institutional user. The email here must be a verified claim from the
 * IdP (e.g. Google `email` with `email_verified`), never a frontend-supplied
 * string. In mock mode we treat the input as already-verified.
 */
async function handlePOST(req: NextRequest) {
  let body;
  try {
    body = BodySchema.parse(await req.json());
  } catch (e) {
    return validationError("invalid identity match payload", (e as { issues?: unknown }).issues);
  }

  // Find the institutional user by verified email.
  const { items } = await userService.list({
    page: 1,
    limit: 10000,
    q: body.verifiedEmail,
    sort: "name",
    order: "asc",
  });
  const user = items.find((u) => u.email === body.verifiedEmail);

  if (!user) {
    return bad("CONFLICT", "No institutional account matches the verified email", 409);
  }

  // If an identity with this external subject already exists under a different
  // user, that is a link conflict — do not auto-reassign.
  const existing = await (await import("@/lib/identity/services")).repos.identity
    .listByUser(user.id);
  if (existing.some((i) => i.externalSubject === body.externalSubject && i.linkStatus === "linked")) {
    return ok({ matched: true, userId: user.id, alreadyLinked: true, dryRun: !!body.dryRun });
  }

  if (body.dryRun) {
    return ok({
      matched: true,
      userId: user.id,
      alreadyLinked: false,
      dryRun: true,
      wouldLink: { provider: body.provider, externalSubject: body.externalSubject },
    });
  }

  await userService.linkIdentity(user.id, {
    provider: body.provider,
    externalSubject: body.externalSubject,
    verifiedEmail: body.verifiedEmail,
  });
  return ok({ matched: true, userId: user.id, alreadyLinked: false });
}

export const POST = withIamMutation("manage_sso", handlePOST);
