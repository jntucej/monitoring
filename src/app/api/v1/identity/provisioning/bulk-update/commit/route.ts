import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import type { IamActor, IamRouteContext } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { z } from "zod";
import { userService } from "@/lib/identity/services";
import { ok, validationError } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

const BodySchema = z.object({ userIds: z.array(z.string()).min(1), patch: z.record(z.string(), z.string()) });

async function handlePOST(req: NextRequest, _ctx: IamRouteContext<Record<string, never>>, actor: IamActor) {
  let body;
  try {
    body = BodySchema.parse(await req.json());
  } catch (e) {
    return validationError("userIds + patch required", (e as { issues?: unknown }).issues);
  }
  let updated = 0;
  for (const id of body.userIds) {
    const u = await userService.update(id, body.patch as never, actor.userId);
    if (u) updated++;
  }
  return ok({ affected: body.userIds.length, updated, committed: true });
}

export const POST = withIamMutation("manage_users", handlePOST);
